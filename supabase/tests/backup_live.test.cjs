// Run only with a disposable, confirmed account. The caller must delete that account afterward.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
const text = fs.readFileSync('src/backend/supabase.ts', 'utf8');
const url = text.match(/const SUPABASE_URL = '([^']+)'/)[1];
const key = text.match(/const SUPABASE_KEY = '([^']+)'/)[1];
const email = process.env.RZM_TEST_EMAIL;
const password = process.env.RZM_TEST_PASSWORD;
if (!email?.endsWith('@example.invalid') || !password) throw new Error('Disposable test credentials required');
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=', 'base64');

(async () => {
  const login = await db.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const id = login.data.user.id;
  const path = `${id}/test-cover.png`;
  const bucket = db.storage.from('library-backup-covers');
  let uploaded = false;
  try {
    let result = await db.from('library_backups').upsert({ data: { test: true } }, { onConflict: 'user_id' });
    assert.ok(result.error, 'legacy direct backup write must be denied');
    result = await db.rpc('save_library_backup', { p_account_id: id, p_data: { test: true }, p_expected_updated_at: null });
    assert.ok(result.error, 'backup without consent must be denied');
    result = await bucket.upload(path, png, { contentType: 'image/png' });
    assert.ok(result.error, 'private cover upload without consent must be denied');
    result = await db.rpc('enable_library_backup', { p_account_id: id });
    if (result.error) throw result.error;
    result = await bucket.upload(path, png, { contentType: 'image/png' });
    if (result.error) throw result.error;
    uploaded = true;
    const publicResponse = await fetch(bucket.getPublicUrl(path).data.publicUrl);
    assert.ok(!publicResponse.ok, 'private cover must not be publicly accessible');
    const signed = await bucket.createSignedUrl(path, 60);
    if (signed.error) throw signed.error;
    const signedResponse = await fetch(signed.data.signedUrl);
    assert.equal(signedResponse.status, 200);
    assert.deepEqual(Buffer.from(await signedResponse.arrayBuffer()), png);
    const payload = { v: 1, tracks: [], liked: [], playlists: [['test', 'Test', 0, 0, 0, `rzm-private-cover:${path}`, null]], items: [], saved: [], history: [] };
    const first = await db.rpc('save_library_backup', { p_account_id: id, p_data: payload, p_expected_updated_at: null });
    if (first.error) throw first.error;
    const second = await db.rpc('save_library_backup', { p_account_id: id, p_data: { ...payload, test: 'newer' }, p_expected_updated_at: first.data });
    if (second.error) throw second.error;
    const stale = await db.rpc('save_library_backup', { p_account_id: id, p_data: { ...payload, test: 'stale' }, p_expected_updated_at: first.data });
    assert.match(stale.error?.message ?? '', /RZM_BACKUP_CONFLICT/);
    const saved = await db.from('library_backups').select('data,updated_at').eq('user_id', id).single();
    if (saved.error) throw saved.error;
    assert.equal(saved.data.data.test, 'newer');
    console.log('backup_live: consent, private cover, restore and conflict checks passed');
  } finally {
    if (uploaded) {
      const cleanup = await bucket.remove([path]);
      if (cleanup.error) throw cleanup.error;
    }
    await db.auth.signOut();
  }
})().catch((error) => { console.error(error.message ?? error); process.exitCode = 1; });
