// Sao lưu thư viện theo tài khoản (bảng library_backups, xem supabase/008_library_backup.sql).
// Dữ liệu thư viện (playlist, Liked Songs, mục đã lưu, lịch sử nghe) nằm trong máy. Cài lại app = mất sạch,
// nên app tự gửi một bản sao lên tài khoản:
//  - playlist / bài thích / mục đã lưu / Collection đổi → gửi sau ít nhất 90 giây kể từ lần gửi trước, chuyển app xuống nền → gửi ngay
//  - chỉ lịch sử nghe hoặc theme đổi → nhiều nhất 30 phút một lần (QUIET_GAP)
//  - nội dung y như lần gửi trước thì không gửi
// Khôi phục: đăng nhập trên máy có thư viện TRỐNG (vừa cài lại) → tải bản sao về. Chưa có bản sao (bản app cũ chưa sao lưu)
// thì kéo về những playlist từng để Công khai.
// Một máy chỉ sao lưu cho tài khoản đầu tiên dùng nó (đăng nhập tài khoản khác trên cùng máy thì không ghi đè bản của người kia).
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { cacheGet, cacheSet, exportLibrary, importLibrary, isLibraryEmpty, kvGet, kvSet, libraryMark, subscribeDb, type LibraryDump } from './db';
import { log } from './applog';

const sb = () => (require('../backend/supabase') as typeof import('../backend/supabase')).supabase;

const OWNER = 'backup:owner';
const FRESH_DEFAULT = 'backup:fresh-install-default';
// The setting is scoped to this device and account. Existing libraries stay local until explicitly enabled.
const ENABLED = (id: string) => `backup:enabled:${id}`;
const CHECKED = (uid: string) => `backup:checked2:${uid}`;
const REVISION = (uid: string) => `backup:revision:${uid}`;
const HASH = (uid: string) => `backup:hash:${uid}`;
const MIN_GAP = 90_000;
// 23/12: playing songs or changing the theme used to send the whole library (up to ~800 KB) again every 90 s, on every
// launch and every time the app was left. That was most of what the server wrote, and the phone had to read and turn
// the whole library into text each time. Now: a change to playlists, Liked, saved items or My Collection is sent as
// before; when only the play history or the theme changed, at most once every 30 minutes, across launches too
const QUIET_GAP = 30 * 60_000;
const MARK = (uid: string) => `backup:mark:${uid}`; // what the important parts looked like at the last save (its time = `at`)
const COVER_MAP = (uid: string) => `backup:private-covers:${uid}`;
const COVER_PREFIX = 'rzm-private-cover:';
const COVER_BUCKET = 'library-backup-covers';

// Theme cũng được sao lưu: ThemeProvider đăng ký cách đọc / đặt theme ở đây
export const themeBridge: { get?: () => unknown; set?: (raw: any) => void } = {};
// My Collection rides along too (12/12): data/collection.ts registers how to read it and how to put it back.
// It stays private: the backup row is only readable by its owner.
export const collectionBridge: { get?: () => unknown; set?: (raw: any) => void } = {};

let uid: string | null = null;
let ready = false; // đã xong bước khôi phục → mới được gửi (không thì bản trống đè mất bản sao trên server)
let dirty = false;
let busy = false;
let lastAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let quiet = false; // the timer above is a long wait (only history / theme changed so far)
let noTable = false; // server chưa có bảng library_backups (chưa chạy file SQL 008): thôi thử lại tới lần mở app sau
type BackupStatus = 'off' | 'starting' | 'ready' | 'saving' | 'error' | 'conflict';
let status: BackupStatus = 'off';
let serverRevision: string | null = null;
const statusListeners = new Set<() => void>();
function setStatus(next: BackupStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((listener) => listener());
}
export function useBackupStatus() {
  return useSyncExternalStore(
    (listener) => { statusListeners.add(listener); return () => statusListeners.delete(listener); },
    () => status,
    () => 'off' as BackupStatus
  );
}
export function backupEnabled(id: string | undefined) {
  return !!id && kvGet<boolean>(ENABLED(id)) === true;
}
// Mark only a first-run installation whose library has no existing data. Never change an existing choice.
export function prepareFreshInstallBackup() {
  if (Platform.OS === 'web' || kvGet<boolean>('zyx.introSeen') === true || kvGet<boolean>(FRESH_DEFAULT) !== null) return;
  if (isLibraryEmpty()) cacheSet(FRESH_DEFAULT, true);
}
export async function setBackupEnabled(id: string, enabled: boolean) {
  kvSet(ENABLED(id), enabled);
  if (!enabled) {
    ready = false;
    if (timer) clearTimeout(timer);
    timer = null;
    // The next explicit activation rechecks and merges the remote snapshot.
    cacheSet(CHECKED(id), false);
    setStatus('off');
    return;
  }
  cacheSet(CHECKED(id), false);
  cacheSet(HASH(id), null);
  // The confirmation explicitly covers the entire library on this device.
  cacheSet(OWNER, id);
  await startBackup(id);
}

const hashOf = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
};

async function uploadBackupCover(me: string, playlistId: string, uri: string): Promise<string> {
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(uri);
  const info = file.info();
  if (!info.exists || (info.size ?? 0) > 5242880) throw new Error('RZM_BACKUP_COVER_FAILED');
  const cacheKey = `${uri}|${info.size ?? ''}|${info.modificationTime ?? ''}`;
  const cached = cacheGet<Record<string, string>>(COVER_MAP(me))?.value ?? {};
  if (cached[cacheKey]) return cached[cacheKey];
  const match = uri.split('?')[0].match(/\.(png|webp|heic|jpe?g)$/i);
  const ext = (match?.[1] ?? 'jpg').toLowerCase().replace('jpeg', 'jpg');
  const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  const path = `${me}/${encodeURIComponent(playlistId)}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from(COVER_BUCKET).upload(path, await file.arrayBuffer(), { contentType: mime, upsert: false });
  if (error) throw error;
  const marker = `${COVER_PREFIX}${path}`;
  cacheSet(COVER_MAP(me), { ...cached, [cacheKey]: marker });
  return marker;
}

async function restoreBackupCovers(me: string, dump: LibraryDump) {
  if (!(dump.playlists ?? []).some((playlist) => playlist[5]?.startsWith(COVER_PREFIX))) return;
  const { File, Directory, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  for (const playlist of dump.playlists ?? []) {
    const cover = playlist[5];
    if (!cover?.startsWith(COVER_PREFIX)) continue;
    const path = cover.slice(COVER_PREFIX.length);
    if (!path.startsWith(`${me}/`)) throw new Error('RZM_BACKUP_COVER_FAILED');
    const { data, error } = await sb().storage.from(COVER_BUCKET).createSignedUrl(path, 60);
    if (error || !data?.signedUrl) throw error ?? new Error('RZM_BACKUP_COVER_FAILED');
    const dir = new Directory(Paths.document, 'backup-covers');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const name = path.split('/').pop() ?? 'cover.jpg';
    const file = new File(dir, name);
    await File.downloadFileAsync(data.signedUrl, file, { idempotent: true });
    if (uid !== me || !backupEnabled(me)) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
    playlist[5] = file.uri;
  }
}

export function markBackupDirty() {
  dirty = true;
  schedule();
}

const markNow = () => `${libraryMark() ?? '?'}|${hashOf(JSON.stringify(collectionBridge.get?.() ?? null))}`;

// How long a change that only touches the play history or the theme still has to wait (0 = send it)
function quietFor(me: string): number {
  const last = cacheGet<string>(MARK(me));
  if (!last || last.value !== markNow()) return 0;
  return Math.max(0, Math.min(QUIET_GAP, last.at + QUIET_GAP - Date.now()));
}

function schedule(now = false) {
  if (!uid || !ready || !dirty || noTable) return;
  if (timer) {
    // a long quiet wait must not hold back an important change that comes after it
    if (!now && (!quiet || quietFor(uid) > 0)) return;
    clearTimeout(timer);
    timer = null;
  }
  const wait = Math.max(now ? 0 : Math.max(8000, MIN_GAP - (Date.now() - lastAt)), quietFor(uid));
  quiet = wait > MIN_GAP;
  timer = setTimeout(() => {
    timer = null;
    upload().catch(() => {});
  }, wait);
}

async function upload() {
  const me = uid;
  if (!me || busy || !ready || !backupEnabled(me)) return;
  busy = true;
  dirty = false;
  setStatus('saving');
  try {
    const { data: session } = await sb().auth.getSession();
    if (uid !== me || !backupEnabled(me)) return;
    if (session.session?.user.id !== me) {
      ready = false;
      setStatus('error');
      return;
    }
    const t0 = Date.now();
    const mark = markNow();
    const dump = exportLibrary();
    if (!dump) return;
    // Custom backup covers are stored in a private, account-scoped bucket.
    for (const p of dump.playlists) {
      if (p[5] && !p[5].startsWith('http')) {
        p[5] = await uploadBackupCover(me, p[0], p[5]);
      }
    }
    if (uid !== me || !ready || !backupEnabled(me)) return;
    const data = { ...dump, theme: themeBridge.get?.() ?? null, collection: collectionBridge.get?.() ?? null };
    const json = JSON.stringify(data);
    const h = hashOf(json);
    const prep = Date.now() - t0;
    if (cacheGet<string>(HASH(me))?.value === h) {
      cacheSet(MARK(me), mark);
      setStatus('ready');
      return;
    }
    const { data: revision, error } = await sb().rpc('save_library_backup', {
      p_account_id: me, p_data: data, p_expected_updated_at: serverRevision,
    });
    if (error) throw error;
    if (typeof revision !== 'string') throw new Error('RZM_BACKUP_INVALID_REVISION');
    serverRevision = revision;
    cacheSet(REVISION(me), revision);
    cacheSet(HASH(me), h);
    cacheSet(MARK(me), mark);
    if (uid === me && backupEnabled(me)) setStatus('ready');
    log('ui', `sao lưu thư viện: ${dump.playlists.length} playlist, ${dump.liked.length} bài thích, ${dump.history.length} lượt nghe (${Math.round(json.length / 1024)}KB, prep ${prep}ms)`);
  } catch (e: any) {
    dirty = true;
    const m = String(e?.message ?? e);
    if (m.includes('RZM_BACKUP_CONFLICT')) {
      ready = false;
      setStatus('conflict');
    } else if (uid === me && backupEnabled(me)) setStatus('error');
    if (m.includes('library_backups')) noTable = true;
    log('error', `sao lưu thư viện lỗi: ${noTable ? 'server chưa có bảng library_backups (chạy file supabase/008_library_backup.sql)' : m}`);
  } finally {
    lastAt = Date.now();
    busy = false;
    if (dirty) schedule();
  }
}

async function restore(me: string) {
  const { data, error } = await sb().from('library_backups').select('data, updated_at').eq('user_id', me).maybeSingle();
  if (error) {
    throw error;
  }
  if (uid !== me || !backupEnabled(me)) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
  const revision = data?.updated_at ? String(data.updated_at) : null;
  const checked = cacheGet<boolean>(CHECKED(me))?.value === true;
  const previous = cacheGet<string | null>(REVISION(me))?.value ?? null;
  if (checked && previous !== revision) throw new Error('RZM_BACKUP_CONFLICT');
  serverRevision = revision;
  cacheSet(REVISION(me), revision);
  if (checked) return;
  if (data?.data) {
    const dump = data.data as LibraryDump & { theme?: unknown; collection?: unknown };
    await restoreBackupCovers(me, dump);
    if (uid !== me || !backupEnabled(me)) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
    if (!importLibrary(dump)) throw new Error('RZM_BACKUP_RESTORE_FAILED');
    if (dump.theme) themeBridge.set?.(dump.theme);
    if (dump.collection) collectionBridge.set?.(dump.collection);
    log('ui', `khôi phục thư viện từ bản sao ${String(data.updated_at).slice(0, 16)}: ${dump.playlists?.length ?? 0} playlist, ${dump.liked?.length ?? 0} bài thích`);
    return;
  }
  await restoreShared(me);
}

// Lấy lại các playlist từng để Công khai (bản trên server). Gộp vào máy, cái nào đã có thì giữ nguyên
async function restoreShared(me: string) {
  const { data: rows, error: e2 } = await sb()
    .from('shared_playlists')
    .select('local_id, title, description, cover_url, tracks, updated_at')
    .eq('user_id', me)
    .limit(200);
  if (e2) throw e2;
  if (uid !== me || !backupEnabled(me)) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
  if (!rows?.length) {
    log('ui', 'khôi phục thư viện: chưa có bản sao nào trên tài khoản');
    return;
  }
  const dump: LibraryDump = { v: 1, tracks: [], liked: [], playlists: [], items: [], saved: [], history: [] };
  const seen = new Set<string>();
  for (const r of rows as any[]) {
    const at = Date.parse(r.updated_at) || Date.now();
    dump.playlists.push([r.local_id, r.title, 1, at, at, r.cover_url ?? null, r.description ?? null]);
    (Array.isArray(r.tracks) ? r.tracks : []).forEach((t: any, i: number) => {
      if (!t?.id) return;
      if (!seen.has(t.id)) {
        seen.add(t.id);
        dump.tracks.push([t.id, t.title ?? '', t.artist ?? '', t.album ?? null, t.duration ?? 0, t.thumb ?? null]);
      }
      dump.items.push([r.local_id, t.id, i, at]);
    });
  }
  importLibrary(dump);
  log('ui', `khôi phục thư viện: lấy lại ${rows.length} playlist Công khai`);
}

// App gọi khi biết tài khoản đang đăng nhập (null = khách / đăng xuất)
export async function startBackup(id: string | null, guest = false) {
  if (Platform.OS === 'web') return;
  uid = id;
  ready = false;
  // Entering as a guest ends the fresh-install path: later account sign-in must not upload guest data silently.
  if (!id && guest && kvGet<boolean>(FRESH_DEFAULT) === true) cacheSet(FRESH_DEFAULT, false);
  if (id && kvGet<boolean>(FRESH_DEFAULT) === true) {
    // A guest might have added data since onboarding, or an account might already have made a choice.
    // In either case, keep it local until the user explicitly enables backup.
    if (kvGet<boolean>(ENABLED(id)) !== null || !isLibraryEmpty() || cacheGet<string>(OWNER)?.value) {
      cacheSet(FRESH_DEFAULT, false);
    } else {
      try {
        const { data: session } = await sb().auth.getSession();
        if (uid !== id) return;
        if (session.session?.user.id !== id) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
        // Recheck after the async session lookup: the user may have made a choice or added data meanwhile.
        if (kvGet<boolean>(ENABLED(id)) === null && isLibraryEmpty() && !cacheGet<string>(OWNER)?.value) {
          kvSet(ENABLED(id), true);
          cacheSet(OWNER, id);
        }
        cacheSet(FRESH_DEFAULT, false);
      } catch {
        if (uid === id) setStatus('error');
        return;
      }
    }
  }
  if (!id || !backupEnabled(id)) {
    if (timer) clearTimeout(timer);
    timer = null;
    setStatus('off');
    return;
  }
  const owner = cacheGet<string>(OWNER)?.value;
  if (owner && owner !== id) {
    setStatus('conflict');
    return;
  }
  setStatus('starting');
  try {
    const { data: session } = await sb().auth.getSession();
    if (session.session?.user.id !== id || uid !== id || !backupEnabled(id)) throw new Error('RZM_BACKUP_ACCOUNT_CHANGED');
    const { error: consentError } = await sb().rpc('enable_library_backup', { p_account_id: id });
    if (consentError) throw consentError;
    if (uid !== id || !backupEnabled(id)) return;
    // Always compare the server revision before scheduling any write.
    await restore(id);
    if (uid !== id || !backupEnabled(id)) return;
    cacheSet(CHECKED(id), true);
    cacheSet(OWNER, id);
    if (uid !== id) return;
    ready = true;
    dirty = true;
    setStatus('ready');
    schedule();
  } catch (e: any) {
    if (uid === id && backupEnabled(id)) setStatus(String(e?.message ?? e).includes('RZM_BACKUP_CONFLICT') ? 'conflict' : 'error');
    // Chưa chạy file SQL 008, mất mạng...: lần mở app sau thử lại, và chưa gửi gì lên
    log('error', `khôi phục thư viện lỗi: ${e?.message ?? e}`);
  }
}

subscribeDb(markBackupDirty);
AppState.addEventListener('change', (s) => {
  if (s !== 'active') schedule(true);
});
