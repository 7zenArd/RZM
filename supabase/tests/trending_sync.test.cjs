// Tests the function with synthetic chart metadata and no network requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync('supabase/functions/trending-sync/index.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
let handler;
let fetches = 0;
let writes = [];
let authError = false;
const token = 'a'.repeat(64);
const column = (text) => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } });
const db = {
  rpc: async (name, args) => {
    if (name === 'consume_rzm_trending_token') return { data: args.p_token === token, error: authError ? { message: 'unavailable' } : null };
    if (name === 'replace_trending_week') { writes.push(args); return { data: args.p_rows.length, error: null }; }
    throw new Error(`Unexpected RPC ${name}`);
  },
  from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }) }),
};
const syntheticFetch = async (url) => {
  fetches++;
  if (url.includes('/search?')) return { ok: true, json: async () => ({
    musicResponsiveListItemRenderer: { navigationEndpoint: { browseEndpoint: { browseId: 'VLfakechart' } },
      title: { runs: [{ text: 'Top 100 Songs Indonesia' }] }, subtitle: { runs: [{ text: 'YouTube Charts' }] } },
  }) };
  if (url.includes('/browse?')) return { ok: true, json: async () => ({ items: Array.from({ length: 20 }, (_, i) => ({
    musicResponsiveListItemRenderer: { playlistItemData: { videoId: `fake${i}` }, flexColumns: [column(`Track ${i}`), column('Artist')] },
  })) }) };
  throw new Error('Unexpected network request');
};
const context = { exports: {}, require: (name) => {
  if (name === 'npm:@supabase/supabase-js@2') return { createClient: () => db };
  throw new Error(`Unexpected import ${name}`);
}, Deno: { env: { get: () => 'test' }, serve: (fn) => { handler = fn; } }, fetch: syntheticFetch,
  Request, Response, URL, AbortSignal, Date, Set, Object, JSON, String, Number, console };
vm.runInNewContext(code, context);

(async () => {
  let response = await handler(new Request('https://example.invalid/'));
  assert.equal(response.status, 405);
  response = await handler(new Request('https://example.invalid/', { method: 'POST' }));
  assert.equal(response.status, 401);
  response = await handler(new Request('https://example.invalid/', { method: 'POST', headers: { 'x-rzm-cron-token': 'b'.repeat(64) } }));
  assert.equal(response.status, 401);
  assert.equal(fetches, 0);
  assert.equal(writes.length, 0);
  authError = true;
  response = await handler(new Request('https://example.invalid/', { method: 'POST', headers: { 'x-rzm-cron-token': token } }));
  assert.equal(response.status, 503);
  authError = false;
  response = await handler(new Request('https://example.invalid/?only=ID', { method: 'POST', headers: { 'x-rzm-cron-token': token } }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).stored, 1);
  assert.equal(fetches, 2);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_region, 'ID');
  assert.equal(writes[0].p_rows.length, 20);
  console.log('trending_sync: authorization and atomic-write routing passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
