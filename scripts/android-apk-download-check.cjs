const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { sha256 } = require('@noble/hashes/sha256');
const { bytesToHex } = require('@noble/hashes/utils');

let disk = null;
let status = 200;
let onStart = null;
let intent = null;
let calls = 0;
const payload = Buffer.from('verified-apk-content');
const legacy = {
  cacheDirectory: 'file:///cache/',
  deleteAsync: async () => { disk = null; },
  getContentUriAsync: async () => 'content://rzm/update.apk',
  createDownloadResumable: (_url, _uri, _opts, progress) => ({
    cancelAsync: async () => { if (onStart) onStart(undefined); },
    downloadAsync: async () => {
      calls++;
      if (status === 'pending') return new Promise((resolve) => { onStart = resolve; });
      disk = Buffer.from(payload);
      progress({ totalBytesWritten: disk.length });
      return { status };
    },
  }),
};
class File {
  get exists() { return disk !== null; }
  get size() { return disk?.length; }
}
const deps = {
  'expo-file-system': { File },
  'expo-file-system/legacy': legacy,
  'expo-modules-core': { requireNativeModule: () => ({ sha256Async: async () => bytesToHex(sha256(disk)) }) },
  'expo-intent-launcher': { startActivityAsync: async (action, params) => { intent = { action, params }; } },
};
const source = ts.transpileModule(fs.readFileSync('src/data/androidApkDownload.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const box = { exports: {}, require: (name) => { if (!(name in deps)) throw new Error(`Unexpected import ${name}`); return deps[name]; }, Number, Error, Promise };
vm.runInNewContext(source, box);
const mod = box.exports;
const release = { version: '1.2.1', size: payload.length, sha256: bytesToHex(sha256(payload)), apkUrl: 'https://github.com/7zenArd/RZM/releases/download/v1.2.1/RZM-v1.2.1-arm64.apk' };

(async () => {
  assert.equal(mod.canVerifyRelease(release), true);
  assert.equal(mod.canVerifyRelease({ ...release, sha256: null }), false);
  assert.equal(mod.canVerifyRelease({ ...release, size: 1024 * 1024 * 1024 + 1 }), false);
  let finalProgress = 0;
  let verified = false;
  const task = mod.createApkDownload(release, (n) => { finalProgress = n; }, () => { verified = true; });
  const uri = await task.run();
  assert.equal(uri, 'file:///cache/rzm-update-1.2.1.apk');
  assert.equal(finalProgress, payload.length);
  assert.equal(verified, true);
  await mod.openApkInstaller(uri);
  assert.equal(intent.action, 'android.intent.action.VIEW');
  assert.equal(intent.params.data, 'content://rzm/update.apk');
  assert.equal(intent.params.type, 'application/vnd.android.package-archive');
  assert.equal(intent.params.flags, 1);
  await assert.rejects(mod.createApkDownload({ ...release, sha256: '0'.repeat(64) }, () => {}, () => {}).run());
  assert.equal(disk, null, 'bad checksum removes the partial file');
  await assert.rejects(mod.createApkDownload({ ...release, size: payload.length + 1 }, () => {}, () => {}).run());
  assert.equal(disk, null, 'wrong size removes the partial file');
  status = 404;
  await assert.rejects(mod.createApkDownload(release, () => {}, () => {}).run());
  assert.equal(disk, null, 'HTTP failure removes the partial file');
  status = 'pending';
  const pending = mod.createApkDownload(release, () => {}, () => {});
  const result = pending.run();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await pending.cancel();
  await assert.rejects(result, (e) => e instanceof mod.UpdateCancelled);
  assert.equal(disk, null, 'cancellation removes the partial file');
  assert.equal(calls, 5);
  console.log('APK download, checksum, cancellation, installer intent and failure checks passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
