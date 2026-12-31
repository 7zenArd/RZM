// Exercises opt-in, conflict handling and account changes with synthetic data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/data/backup.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const saved = new Map();
const listeners = new Set();
let pending = new Map();
let nextTimer = 0;
let sessionId = 'account-a';
let remote = null;
let changes = 0;
let writes = 0;
let imports = 0;
let coverUri = null;
let coverUploads = 0;
let coverDownloads = 0;
const storedCovers = new Set();
class FakeFile {
  constructor(base, name) { this.uri = name ? `file:///backup/${name}` : base; }
  info() { return { exists: true, size: 32, modificationTime: 1 }; }
  async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; }
  static async downloadFileAsync() { coverDownloads++; }
}
class FakeDirectory { constructor() { this.exists = true; } create() {} }
const get = (key) => saved.has(key) ? { value: saved.get(key), at: Date.now() } : null;
const db = {
  cacheGet: get, cacheSet: (key, value) => saved.set(key, value),
  kvGet: (key) => get(key)?.value ?? null,
  kvSet: (key, value) => { saved.set(key, value); listeners.forEach((fn) => fn()); },
  subscribeDb: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  libraryMark: () => `mark-${changes}`,
  exportLibrary: () => ({ v: 1, tracks: [], liked: [], playlists: coverUri ? [['list-a', 'List', 0, 0, 0, coverUri, null]] : [], items: [], saved: [], history: [], test: changes }),
  importLibrary: () => { imports++; return true; },
};
const sb = {
  auth: { getSession: async () => ({ data: { session: { user: { id: sessionId } } } }) },
  storage: { from: (bucket) => {
    assert.equal(bucket, 'library-backup-covers');
    return {
      upload: async (path) => { coverUploads++; storedCovers.add(path); return { error: null }; },
      createSignedUrl: async (path) => ({ data: storedCovers.has(path) ? { signedUrl: 'https://example.invalid/private-cover' } : null, error: null }),
    };
  } },
  from: (name) => {
    if (name === 'library_backups') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: remote, error: null }) }) }) };
    if (name === 'shared_playlists') return { select: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) };
    throw new Error(`Unexpected table ${name}`);
  },
  rpc: async (name, args) => {
    if (name === 'enable_library_backup') {
      assert.equal(args.p_account_id, sessionId);
      return { data: null, error: null };
    }
    assert.equal(name, 'save_library_backup');
    assert.equal(args.p_account_id, sessionId);
    if ((remote?.updated_at ?? null) !== args.p_expected_updated_at) return { data: null, error: { message: 'RZM_BACKUP_CONFLICT' } };
    writes++;
    remote = { data: args.p_data, updated_at: `revision-${writes}` };
    return { data: remote.updated_at, error: null };
  },
};
const context = { exports: {}, require: (name) => {
  if (name === 'react') return { useSyncExternalStore: (_subscribe, snapshot) => snapshot() };
  if (name === 'react-native') return { AppState: { addEventListener: () => {} }, Platform: { OS: 'android' } };
  if (name === './db') return db;
  if (name === './applog') return { log: () => {} };
  if (name === 'expo-file-system') return { File: FakeFile, Directory: FakeDirectory, Paths: { document: 'file:///documents' } };
  if (name === '../backend/supabase') return { supabase: sb };
  if (name === './sharedSync') return { coverUrl: async () => null };
  throw new Error(`Unexpected import ${name}`);
}, setTimeout: (fn) => { const id = ++nextTimer; pending.set(id, fn); return id; },
clearTimeout: (id) => pending.delete(id), Date, JSON, Math, String, Set, console };
vm.runInNewContext(code, context);
const backup = context.exports;
async function runTimers() {
  const tasks = [...pending.values()]; pending = new Map();
  tasks.forEach((fn) => fn());
  await new Promise((resolve) => setImmediate(resolve));
}

(async () => {
  await backup.startBackup('account-a');
  backup.markBackupDirty();
  await runTimers();
  assert.equal(writes, 0, 'backup must remain off without consent');
  assert.equal(coverUploads, 0);
  assert.equal(backup.useBackupStatus(), 'off');

  await backup.setBackupEnabled('account-a', true);
  await runTimers();
  assert.equal(writes, 1);
  assert.equal(backup.useBackupStatus(), 'ready');

  coverUri = 'file:///pictures/cover.png';
  changes++;
  backup.markBackupDirty();
  await runTimers();
  assert.equal(writes, 2);
  assert.equal(coverUploads, 1);
  assert.ok(remote.data.playlists[0][5].startsWith('rzm-private-cover:account-a/'));

  remote = { data: remote.data, updated_at: 'other-device-revision' };
  changes++;
  backup.markBackupDirty();
  await runTimers();
  assert.equal(writes, 2, 'a stale device must not overwrite a newer backup');
  assert.equal(backup.useBackupStatus(), 'conflict');

  await backup.setBackupEnabled('account-a', true);
  await runTimers();
  assert.equal(imports, 1, 'explicit reconnection should merge the remote backup');
  assert.equal(coverDownloads, 1);
  assert.equal(writes, 3);
  assert.equal(backup.useBackupStatus(), 'ready');

  changes++;
  sessionId = 'account-b';
  backup.markBackupDirty();
  await runTimers();
  assert.equal(writes, 3, 'a changed session must not receive the previous account library');
  assert.equal(backup.useBackupStatus(), 'error');

  await backup.setBackupEnabled('account-a', false);
  backup.markBackupDirty();
  await runTimers();
  assert.equal(writes, 3);
  console.log('backup_client: consent, conflict and account isolation passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
