// Verifies that old public flags do not publish to a newly signed-in account.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/data/sharedSync.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const kv = new Map();
const remote = new Map();
let uid = 'account-a';
let playlists = [{ id: 'old', title: 'Old playlist', isPublic: true }];
let writes = 0;
let deletes = 0;
let selectHold = null;
const db = {
  kvGet: (key) => kv.get(key) ?? null, kvSet: (key, value) => kv.set(key, value),
  getPlaylists: () => playlists, getPlaylistTracks: () => [],
};
const sb = { from: (table) => {
  assert.equal(table, 'shared_playlists');
  return {
    select: () => ({ eq: (_field, account) => ({ limit: async () => { if (selectHold) await selectHold; return { data: [...(remote.get(account) ?? new Set())].map((local_id) => ({ local_id })), error: null }; } }) }),
    upsert: async (row) => { writes++; const set = remote.get(uid) ?? new Set(); set.add(row.local_id); remote.set(uid, set); return { error: null }; },
    delete: () => ({ eq: (_field, account) => ({ in: async (_column, ids) => { deletes++; ids.forEach((id) => remote.get(account)?.delete(id)); return { error: null }; } }) }),
  };
} };
const context = { exports: {}, require: (name) => {
  if (name === 'react-native') return { Platform: { OS: 'android' } };
  if (name === './auth') return { currentAccount: () => ({ id: uid }) };
  if (name === './db') return db;
  if (name === '../backend/supabase') return { supabase: sb };
  throw new Error(`Unexpected import ${name}`);
}, setTimeout: (fn) => { fn(); return 1; }, Set, JSON, Object, String, console };
vm.runInNewContext(code, context);
const sync = context.exports;

(async () => {
  await sync.syncSharedPlaylists();
  assert.equal(writes, 0, 'old public flags must not publish to a new account');
  sync.notePlaylistVisibility('old', true);
  await sync.syncSharedPlaylists();
  assert.equal(writes, 1, 'explicit sharing must publish');
  uid = 'account-b';
  await sync.syncSharedPlaylists();
  assert.equal(writes, 1, 'switching accounts must not re-publish the old playlist');
  remote.set(uid, new Set(['existing-other-device']));
  playlists = [];
  await sync.syncSharedPlaylists();
  assert.equal(deletes, 0, 'an empty device must not remove server playlists');
  playlists = [{ id: 'existing-other-device', title: 'Restored', isPublic: true }];
  await sync.syncSharedPlaylists();
  assert.equal(writes, 2, 'an already-shared playlist can sync on another device');
  playlists[0].isPublic = false;
  sync.notePlaylistVisibility('existing-other-device', false);
  await sync.syncSharedPlaylists();
  assert.equal(remote.get(uid).has('existing-other-device'), false, 'explicit unshare removes the server copy');
  uid = 'account-c';
  playlists = [{ id: 'new-share', title: 'New', isPublic: true }];
  let resume;
  selectHold = new Promise((resolve) => { resume = resolve; });
  const running = sync.syncSharedPlaylists();
  sync.notePlaylistVisibility('new-share', true);
  const followup = sync.syncSharedPlaylists();
  selectHold = null;
  resume();
  await Promise.all([running, followup]);
  assert.equal(remote.get(uid).has('new-share'), true, 'callers must await a queued share');
  console.log('shared_sync: account-scoped sharing and unsharing passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
