const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const source = fs.readFileSync('src/player/fxEngine.ts', 'utf8');
const start = source.indexOf('let updateCheck: ReturnType<typeof setTimeout>');
const end = source.indexOf('// Đặt lại toàn bộ theo chế độ hiện tại', start);
assert.ok(start >= 0 && end > start, 'effect update monitor not found');
const setup = `
let now = 0, nextId = 0; const timers = new Map<number, {at:number, fn:()=>void}>();
const Date = { now: () => now };
function setTimeout(fn:()=>void, ms:number) { const id = ++nextId; timers.set(id, {at: now + ms, fn}); return id; }
function clearTimeout(id:number) { timers.delete(id); }
let fxUpdating = false; const modeListeners = new Set<()=>void>();
let settleTimer:any = null, eqTimer:any = null, morphTimer:any = null, gliding = false;
let uiMode = 'off', mode = 'off', uiSpeed = 1, speed = 1, room = {on:false}, reverb = false;
let mixTimer:any = null, morphUntil = 0, curId:string|null = 'song', last = {playing:true};
let failedId:string|null = null, loadingId:string|null = null, source:any = {id:'song'};
let prog = {ok:true}, wantMix = 1, chain:any = {key:'off|'}, engineEnabled = true, ctx:any = {};
function showToast(_key:string) {}
function engineOn() { return engineEnabled; } function chainKey() { return mode + '|'; }
function tick(ms:number) { const until=now+ms; while(true) { const item = [...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0]; if(!item || item[1].at>until) break; now=item[1].at; timers.delete(item[0]); item[1].fn(); } now=until; }
`;
const expose = `
export { watchEffectUpdate, tick };
export const state = () => fxUpdating;
export const queued = (v:boolean) => { settleTimer = v ? 1 : null; };
export const ready = (v:boolean) => { prog.ok = v; };
export const playing = (v:boolean) => { last.playing = v; };
export const contextAvailable = (v:boolean) => { ctx = v ? {} : null; };
export const failed = (v:boolean) => { failedId = v ? 'song' : null; };
`;
const js = ts.transpileModule(setup + source.slice(start, end) + expose, { compilerOptions:{ module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const env = { exports: {} }; vm.runInNewContext(js, env);
const x = env.exports;
x.queued(true); x.watchEffectUpdate(); x.tick(500); assert.equal(x.state(), true, 'queued update stays visible');
x.queued(false); x.ready(false); x.tick(500); assert.equal(x.state(), true, 'source startup stays visible');
x.ready(true); x.tick(100); assert.equal(x.state(), false, 'indicator clears when playback is ready');
x.ready(false); x.watchEffectUpdate(); x.tick(500); x.playing(false); x.tick(100); assert.equal(x.state(), false, 'pausing does not leave an endless indicator');
x.playing(true); x.contextAvailable(false); x.watchEffectUpdate(); x.tick(500); assert.equal(x.state(), false, 'missing audio context reports failure instead of spinning forever');
x.contextAvailable(true); x.failed(true); x.watchEffectUpdate(); x.tick(500); assert.equal(x.state(), false, 'failed source does not leave an endless indicator');
console.log('Effect update status checks passed');
