const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
let account = null;
let appId = 'com.nataa.zyx';
const kv = new Map();
const modules = {};
function load(path, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(path,'utf8'), { compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020} }).outputText;
  const box = {exports:{}, require:(id) => {
    if (id in mocks) return mocks[id];
    if (/\.(webp|png)$/.test(id)) return id;
    throw Error(`unexpected import ${id} in ${path}`);
  }};
  vm.runInNewContext(code,box); return box.exports;
}
const owner = load('src/data/ownerAccess.ts');
const auth = { currentAccount:()=>account, useSession:()=>account ? {mode:'account',...account} : {mode:'guest'} };
const variant = load('src/data/variant.ts', {'./auth':auth,'./ownerAccess':owner,'expo-application':{get applicationId(){return appId;}}});
const looks = load('src/player/looks.ts', {'../data/variant':variant});
const frames = load('src/data/frames.ts', {'./variant':variant,'./db':{kvGet:k=>kv.get(k)??null,kvSet:(k,v)=>kv.set(k,v)},'react':{useSyncExternalStore:(_s,get)=>get()},'./frameLayers':{WHITE_ROSE_CARD:[],WHITE_ROSE_LAYERS:[]}});
assert.equal(variant.hasLabAccess(),false); assert.equal(variant.useLabAccess(),false);
assert.equal(looks.getPlayerLooks().includes('beach'),true); assert.equal(looks.lookOf('halo'),'classic');
assert.equal(frames.ownedFrames().length,0); frames.wearFrame('christmas'); assert.equal(frames.useFrame(),null);
account={id:'bca86153-506e-4b2d-94c4-d4e41515d0a8'};
assert.equal(variant.hasLabAccess(),true); assert.equal(variant.useLabAccess(),true);
assert.equal(looks.getPlayerLooks().includes('beach'),true); assert.equal(looks.lookOf('halo'),'classic');
assert.equal(frames.ownedFrames().length,6); frames.wearFrame('christmas'); assert.equal(frames.useFrame(),'christmas');
account={id:'other-id',email:'owner@example.test'};
assert.equal(variant.hasLabAccess(),false); assert.equal(variant.useLabAccess(),false);
assert.equal(looks.lookOf('beach'),'beach'); assert.equal(frames.useFrame(),null); assert.equal(frames.ownedFrames().length,0);
account={email:'owner@example.test'}; assert.equal(variant.hasLabAccess(),false);
appId='com.nataa.zyx.lab';
const labVariant=load('src/data/variant.ts', {'./auth':auth,'./ownerAccess':owner,'expo-application':{applicationId:appId}});
assert.equal(labVariant.hasLabAccess(),true,'original Lab build stays enabled');
console.log('Lab access, account switching and player/frame checks passed');
