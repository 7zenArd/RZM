// Verify the dock recovery against interrupted closes and a player reopened before the timeout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/components/playerStage.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const timers = new Map();
let nextId = 0;
const mod = { exports: {} };
vm.runInNewContext(code, {
  module: mod, exports: mod.exports,
  require: (name) => name === 'react' ? { useSyncExternalStore: (_subscribe, get) => get() } : require(name),
  setTimeout: (fn, ms) => { assert.equal(ms, 1500); const id = ++nextId; timers.set(id, fn); return id; },
  clearTimeout: (id) => timers.delete(id),
});
const stage = mod.exports;
let open = false;
stage.setPlayerStage({ up: true, ambientOff: true });
const interrupted = stage.schedulePlayerStageRecovery(() => open);
assert.equal(stage.usePlayerUp(), true, 'dock remains hidden while close is still in progress');
timers.get(interrupted)(); timers.delete(interrupted);
assert.equal(stage.usePlayerUp(), false, 'interrupted close must release dock touches');
assert.equal(stage.useAmbientOff(), false, 'ambient state must recover with dock');
stage.setPlayerStage({ up: true, ambientOff: true });
const stale = stage.schedulePlayerStageRecovery(() => open);
open = true;
timers.get(stale)(); timers.delete(stale);
assert.equal(stage.usePlayerUp(), true, 'a stale timer must not hide a reopened player');
assert.equal(stage.useAmbientOff(), true, 'a reopened player must keep ambient effects paused');
console.log('Player stage recovery checks passed');
