const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const source = fs.readFileSync('src/data/logText.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const box = { exports: {} };
vm.runInNewContext(code, box);
const { formatLogMessage, isSessionStart, isBackgroundSummary, backgroundMusicEvents } = box.exports;
assert.equal(formatLogMessage('tải bài: Một Bài Hát — Nghệ sĩ'), 'Loading track: Một Bài Hát — Nghệ sĩ');
assert.equal(formatLogMessage('có link sau 42ms (bài đã tải)'), 'Link ready after 42ms (downloaded track)');
assert.equal(formatLogMessage('stream lỗi: unchanged detail'), 'Stream error: unchanged detail');
assert.equal(formatLogMessage('An unknown message: bài hát'), 'An unknown message: bài hát');
for (const text of ['— mở app 1.0 —', '— App opened 1.1 —']) assert.ok(isSessionStart(text));
for (const text of ['nền 20s: trạng thái nhạc 7', 'Background 20s: music status 7']) {
  assert.ok(isBackgroundSummary(text));
  assert.equal(backgroundMusicEvents(text), 7);
}
assert.equal(backgroundMusicEvents('Background 20s: music status 0'), 0);
const errorsSource = fs.readFileSync('src/player/playbackErrors.ts', 'utf8');
const errorsCode = ts.transpileModule(errorsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const errorsBox = { exports: {} };
vm.runInNewContext(errorsCode, errorsBox);
assert.ok(errorsBox.exports.isMissingPlaybackClient('No client could obtain a playback link.'));
assert.ok(errorsBox.exports.isMissingPlaybackClient('Không client nào lấy được link phát.'));
assert.equal(errorsBox.exports.isMissingPlaybackClient('Network unavailable'), false);
console.log('Log language and legacy session compatibility checks passed');
