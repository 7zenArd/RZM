const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/data/streakFlame.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const box={exports:{}};vm.runInNewContext(code,box);
const {flameTier}=box.exports;
for (const [input,min] of [[-1,0],[0,0],[2,0],[3,3],[6,3],[7,7],[13,7],[14,14],[29,14],[30,30],[99,30],[100,100],[150,100],[NaN,0]]) assert.equal(flameTier(input).min,min);
console.log('Streak flame milestone boundary checks passed');
