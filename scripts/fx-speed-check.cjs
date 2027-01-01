// Regression check for tempo changes while the effects decoder is unavailable.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

let now = 1000;
let nextId = 0;
const timers = new Map();
function schedule(fn, delay, repeat = false) {
  const id = ++nextId;
  timers.set(id, { fn, at: now + delay, delay, repeat });
  return id;
}
function advance(ms) {
  const end = now + ms;
  while (true) {
    const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    const [id, timer] = due;
    now = timer.at;
    if (timer.repeat) timer.at += timer.delay;
    else timers.delete(id);
    timer.fn();
  }
  now = end;
}
const rates = [];
const mixes = [];
const storage = { getItem: async () => null, multiGet: async () => [], setItem: async () => {} };
const modules = {
  react: { useSyncExternalStore: () => {} },
  'react-native': { Platform: { OS: 'android' }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
  '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
  'react-native-audio-api': {}, // Present, but context construction fails: the plain player must still respond.
  '../data/applog': { bgStats() {}, flushLog() {}, log() {} },
  '../music/lazy': { audio: () => ({ setRate: (rate) => rates.push(rate), setFxMix: (mix) => mixes.push(mix), setDuck() {}, getUserVolume: () => 1, getSleepFade: () => 1 }) },
  '../components/toastBridge': { showToast() {} },
};
const code = ts.transpileModule(fs.readFileSync('src/player/fxEngine.ts', 'utf8') + `
export function __testStableSource() {
  let starts = 0;
  const s: any = { id: 'test-tone', rate: 1, playing: true, pos: () => 10, ended: () => false, play: () => { starts++; }, pause: () => {}, close: () => {} };
  source = s; curId = s.id; mode = '8d'; liveRate = 1;
  ctx = { state: 'running', currentTime: 1 } as any;
  chain = { key: chainKey(), stop: () => {}, exit: {} as any };
  last = { playing: true, time: 10, at: Date.now() };
  prog = { src: s, p: 9.9, ok: true }; stuck = { p: 10, at: Date.now() };
  lastLog = Date.now(); lastSeekAt = 0; wantMix = 1; mix = 1;
  applyMode();
  return starts;
}
export function __testSetMix(target: number, seconds: number) { setMix(target, seconds); }
export function __testResetMix() { if (mixTimer) clearInterval(mixTimer); mixTimer = null; mix = 0; mixActual = 0; ctx = null; }
`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
const exportsObject = {};
const fakeDate = class extends Date { static now() { return now; } };
vm.runInNewContext(code, { exports: exportsObject, require: (name) => { if (!(name in modules)) throw Error(name); return modules[name]; }, console: { ...console, warn() {} }, Date: fakeDate, setTimeout: (fn, ms) => schedule(fn, ms), clearTimeout: (id) => timers.delete(id), setInterval: (fn, ms) => schedule(fn, ms, true), clearInterval: (id) => timers.delete(id), Math, Promise });

exportsObject.fxTick('test-tone', true, 10, 60);
exportsObject.setFxSpeed(1.5);
advance(79);
assert.deepEqual(rates, []);
advance(1);
assert.equal(rates.at(-1), 1.5, 'tempo must update without waiting for a decoder');
assert.equal(exportsObject.engineOn(), false, 'speed alone on Android must not open a second effects decoder');
exportsObject.setFxSpeed(0.85);
advance(30);
exportsObject.setFxSpeed(1.25);
advance(80);
assert.equal(rates.at(-1), 1.25, 'the latest of rapid selections must win');
assert.ok(!rates.includes(0.85), 'superseded selections must not be applied');
exportsObject.setFxSpeed(1);
advance(80);
assert.equal(rates.at(-1), 1, 'original speed must be restored');
assert.equal(exportsObject.__testStableSource(), 0, 'a healthy playing source must not be re-seeked on an effect update');
exportsObject.__testResetMix();
mixes.length = 0;
exportsObject.__testSetMix(1, 0.32);
advance(80);
const levelBeforeReverse = mixes.at(-1);
exportsObject.__testSetMix(0, 0.32);
advance(16);
assert.ok(mixes.at(-1) <= levelBeforeReverse, 'reversing a fade must continue from its audible level');
advance(320);
assert.equal(mixes.at(-1), 0, 'the reversed fade must finish at the requested level');
console.log('Audio speed regression checks passed');
