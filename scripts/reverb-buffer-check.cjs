const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');

// Exercise the real impulse builder with a lightweight AudioContext and cancellable requests.
const source = fs.readFileSync('src/player/fxEngine.ts', 'utf8');
const start = source.indexOf('const roomBufs = new Map<number, Buf>();');
const end = source.indexOf('\nfunction buildChain(', start);
assert.ok(start >= 0 && end > start, 'room builder not found');
const isolated = source.slice(start, end) + '\nexport { roomImpulse };';
const js = ts.transpileModule(isolated, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const context = { exports: {}, setTimeout, Float32Array, Math, flog() {} };
vm.runInNewContext(js, context);
const { roomImpulse } = context.exports;
const makeContext = () => ({
  sampleRate: 48000,
  createBuffer(_channels, len) { return { length: len, copyToChannel() {} }; },
});
(async () => {
  const audio = makeContext();
  assert.equal(await roomImpulse(audio, 1, () => false), null, 'cancelled request must not produce a buffer');
  let checks = 0;
  assert.equal(await roomImpulse(audio, 1, () => ++checks < 3), null, 'superseded work must stop while generating');
  const current = await roomImpulse(audio, 1, () => true);
  assert.ok(current, 'latest request must finish');
  assert.equal(await roomImpulse(audio, 1, () => true), current, 'completed buffers should be reused');
  const other = makeContext();
  assert.notEqual(await roomImpulse(other, 1, () => true), current, 'buffers must not cross audio contexts');
  console.log('Reverb buffer cancellation and caching checks passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
