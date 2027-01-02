const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('node:assert/strict');

function compile(file, deps = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.React } }).outputText;
  const box = { exports: {}, require: (name) => {
    if (!(name in deps)) throw new Error(`Unexpected import: ${name}`);
    return deps[name];
  }, Date, JSON, Number, Promise, AbortController, setTimeout, clearTimeout, fetch: (...args) => global.fetch(...args) };
  vm.runInNewContext(code, box, { filename: file });
  return box.exports;
}

const release = compile('src/data/androidRelease.ts');
const make = (tag, extra = {}) => ({ tag_name: tag, draft: false, prerelease: false, assets: [{ name: `RZM-v${tag.replace(/^v/, '')}-arm64.apk`, state: 'uploaded', size: 123 }], ...extra });
assert.equal(release.compareReleaseVersions('1.1.10', '1.1.9'), 1);
assert.equal(release.compareReleaseVersions('1.2.0', '1.10.0'), -1);
assert.equal(release.compareReleaseVersions('1.1.7', '1.1.7'), 0);
assert.equal(release.compareReleaseVersions('1.1.7-beta', '1.1.7'), null);
assert.equal(release.androidReleaseFromResponse(make('v1.1.8'), '1.1.7').version, '1.1.8');
assert.equal(release.androidReleaseFromResponse(make('v1.2.1'), '1.1.9').version, '1.2.1', 'latest release may skip intermediate versions');
assert.equal(release.androidReleaseFromResponse(make('v1.1.7'), '1.1.7'), null);
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { draft: true })), null);
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { prerelease: true })), null);
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { assets: [] })), null);
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { assets: [{ name: 'RZM-v1.1.8-arm64.apk', state: 'uploaded', size: 0 }] })), null);
assert.equal(release.parsePublishedAndroidRelease(make('../v1.1.8')), null);
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { html_url: 'https://evil.example/' })).url, 'https://github.com/7zenArd/RZM/releases/tag/v1.1.8');
assert.equal(release.parsePublishedAndroidRelease(make('v1.1.8', { assets: [{ name: 'RZM-v1.1.8-arm64.apk', state: 'uploaded', size: 123, browser_download_url: 'https://evil.example/app.apk' }] })).apkUrl, 'https://github.com/7zenArd/RZM/releases/download/v1.1.8/RZM-v1.1.8-arm64.apk');

const values = new Map();
const storage = { getItem: async (k) => values.get(k) ?? null, setItem: async (k, v) => { values.set(k, v); }, removeItem: async (k) => { values.delete(k); } };
const app = { applicationId: 'com.nataa.zyx', nativeApplicationVersion: '1.1.7' };
const platform = { OS: 'android' };
const update = compile('src/data/androidUpdate.ts', { '@react-native-async-storage/async-storage': { __esModule: true, default: storage }, 'expo-application': app, 'react-native': { Platform: platform }, './androidRelease': release });
const appState = { currentState: 'active' };
let openedUrl = '';
let downloadedVersion = '';
const notice = compile('src/components/AndroidUpdateNotice.tsx', {
  react: { createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.length === 1 ? children[0] : children } }), useEffect: () => {}, useState: (value) => [value, () => {}], useRef: (value) => ({ current: value }), useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot() },
  'react-native': { AppState: appState },
  '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
  '@expo/vector-icons': {},
  './kit/Popup': { PopupSheet: 'sheet', PopButtons: 'buttons', PopTitle: 'title', usePopLook: () => ({}) },
  './T': {},
  '../i18n': { useT: () => (key) => key },
  '../data/appGate': { useAppGate: () => ({ locked: false }) },
  '../data/androidUpdate': update,
  '../data/androidApkDownload': {
    canVerifyRelease: () => true,
    createApkDownload: (item) => ({ cancel: async () => {}, run: async () => { downloadedVersion = item.version; return 'file://verified.apk'; } }),
    openApkInstaller: async (uri) => { openedUrl = uri; },
    UpdateCancelled: class UpdateCancelled extends Error {},
  },
});

(async () => {
  let calls = 0;
  global.fetch = async () => { calls++; return { ok: true, json: async () => make('v1.1.8') }; };
  assert.equal((await update.checkAndroidUpdate()).status, 'available');
  assert.equal((await update.checkAndroidUpdate()).status, 'available');
  assert.equal(calls, 1, 'successful checks should be cached');
  let unblock;
  const originalGet = storage.getItem;
  storage.getItem = (key) => key === 'rzm:android-release-cache:v1' ? new Promise((resolve) => { unblock = () => resolve(values.get(key) ?? null); }) : originalGet(key);
  const automatic = update.checkAndroidUpdate();
  const manual = update.checkAndroidUpdate(true);
  unblock();
  assert.equal((await automatic).status, 'available');
  assert.equal((await manual).status, 'available');
  assert.equal(calls, 2, 'manual checks must bypass an in-flight cached automatic check');
  storage.getItem = originalGet;
  app.nativeApplicationVersion = '1.1.8';
  assert.equal((await update.checkAndroidUpdate()).status, 'current', 'cached releases must be compared against the installed version');
  global.fetch = async () => { calls++; return { ok: false }; };
  assert.equal((await update.checkAndroidUpdate(true)).status, 'unavailable');
  values.delete('rzm:android-release-cache:v1');
  assert.equal((await update.checkAndroidUpdate()).status, 'unavailable');
  assert.equal(calls, 3, 'automatic retries should be throttled after a failure');
  platform.OS = 'ios';
  assert.equal((await update.checkAndroidUpdate(true)).status, 'unsupported');
  platform.OS = 'android';
  app.applicationId = 'other.package';
  assert.equal((await update.checkAndroidUpdate(true)).status, 'unsupported');
  app.applicationId = 'com.nataa.zyx';
  app.nativeApplicationVersion = '1.1.9';
  const available = release.androidReleaseFromResponse(make('v1.1.8'), '1.1.7');
  assert.equal(notice.showAndroidRelease(available, (key) => key), true);
  assert.equal(downloadedVersion, '', 'the download must not start without an explicit tap');
  assert.equal(notice.showAndroidRelease(available, (key) => key), false, 'duplicate notices must not open');
  const wrapper = notice.AndroidUpdateNotice();
  const sheet = wrapper.type(wrapper.props);
  const buttons = sheet.props.children((afterClose) => { sheet.props.onClose(); if (afterClose) afterClose(); });
  global.fetch = async () => ({ ok: true, json: async () => make('v1.2.1') });
  buttons.props.main.onPress();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(downloadedVersion, '1.2.1', 'a stale notice must download the latest published release');
  assert.equal(openedUrl, 'file://verified.apk', 'installer opens only after download returns a verified file');
  sheet.props.onClose();
  appState.currentState = 'background';
  assert.equal(notice.showAndroidRelease(available, (key) => key), false, 'no update dialog in the background');
  console.log('Android update comparison, safety, cache and offline checks passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
