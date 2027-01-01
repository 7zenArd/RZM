const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const src = fs.readFileSync('src/data/streak.ts', 'utf8');
const compiled = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const values = new Map();
let version = 0;
let account = null;
const today = new Date();
const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate()-1);
const days = [key(today), key(yesterday)];
const database = {
  dbVersion: () => version,
  getPlayDays: () => days.slice(),
  kvGet: k => values.has(k) ? values.get(k) : null,
  kvSet: (k,v) => { values.set(k,v); version++; },
  subscribeDb: () => () => {},
};
const ownerCode = ts.transpileModule(fs.readFileSync('src/data/ownerAccess.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const ownerModule = { exports: {} }; vm.runInNewContext(ownerCode, ownerModule);
const sandbox = { exports: {}, Date, Set, JSON, Math, queueMicrotask, require: id => {
  if (id === 'react') return { useSyncExternalStore: (_s, get) => get() };
  if (id === './db') return database;
  if (id === './auth') return { currentAccount: () => account };
  if (id === './ownerAccess') return ownerModule.exports;
  throw Error(id);
}};
vm.runInNewContext(compiled, sandbox);
const streak = sandbox.exports;
account = { id: 'bca86153-506e-4b2d-94c4-d4e41515d0a8' }; version++;
let result = streak.getStreak();
assert.equal(result.current,100); assert.equal(result.best,100);
assert.deepEqual(Array.from(result.unlocked), ['ice','neon','rainbow','gold','diamond']);
assert.equal(result.newUnlock,null); assert.equal(values.has('streak.borders'),false);
assert.equal(days.length,2,'real listening history remains unchanged');
values.set('streak.border','diamond'); version++;
assert.equal(streak.getStreak().border,'diamond');
account = { id: 'other', email: 'other@example.com' }; version++;
result=streak.getStreak(); assert.equal(result.current,2); assert.equal(result.best,2);
assert.equal(result.unlocked.length,0); assert.equal(result.border,null);
account=null; version++; assert.equal(streak.getStreak().current,2);
console.log('Account-specific streak and reward checks passed');
