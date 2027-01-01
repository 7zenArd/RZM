// Exercise the real transport code with a deterministic clock and fake audio player.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

let now = 1000;
let nextTimer = 1;
const timers = new Map();
const listeners = {};
const appState = { currentState: 'active', addEventListener: (_, cb) => { listeners.appState = cb; } };
const player = {
  playing: true, volume: 1, currentIndex: 0, trackCount: 0,
  play() { this.playing = true; }, pause() { this.playing = false; },
  add() { this.trackCount++; }, clear() { this.trackCount = 0; },
  seekTo() { return Promise.resolve(); }, skipTo() {},
  addListener(name, cb) { listeners[name] = cb; },
};
const expo = { createAudioPlaylist: () => player, setAudioModeAsync: async () => {}, requestNotificationPermissionsAsync: async () => ({ granted: true }) };
const out = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('src/music/audioPlayer.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const context = { module: out, exports: out.exports, require: (name) => name === 'expo-audio' ? expo : name === 'react-native' ? { AppState: appState, Platform: { OS: 'android' } } : require(name), Date: class extends Date { static now() { return now; } }, setInterval: (fn) => { const id = nextTimer++; timers.set(id, fn); return id; }, clearInterval: (id) => timers.delete(id), setTimeout, clearTimeout, console, Math };
vm.runInNewContext(code, context);
const audio = out.exports;
const step = (ms) => { now += ms; for (const fn of [...timers.values()]) fn(); };
const volume = () => Number(player.volume.toFixed(3));
audio.getPlayer();
audio.setUserVolume(0.8);
let effectVolume = 1;
audio.onTransportFade((v) => { effectVolume = v; });
assert.equal(audio.toggleTransport(), false, 'pause must report the requested state immediately');
step(400);
assert(player.playing && volume() > 0 && volume() < 0.8, 'pause must fade before pausing');
assert(effectVolume > 0 && effectVolume < 1, 'effect engine must receive fade');
assert.equal(audio.toggleTransport(), true, 'a quick second tap must report play immediately');
step(800);
assert(player.playing && volume() === 0.8, 'rapid play must cancel pending pause');
audio.toggleTransport();
step(800);
assert(!player.playing && volume() === 0, 'pause must end silently');
audio.toggleTransport();
assert(player.playing && volume() === 0, 'resume must start silently');
step(800);
assert(volume() === 0.8 && effectVolume === 1, 'resume must restore user volume and effect gain');
audio.toggleTransport();
step(100);
appState.currentState = 'background';
listeners.appState('background');
assert(!player.playing && timers.size === 0, 'background must finish pending pause');
appState.currentState = 'active';
audio.startTrack('new', 'file:///test.wav');
assert(player.playing && volume() === 0.8, 'new track must cancel an old fade');
console.log('Transport fade checks passed');
