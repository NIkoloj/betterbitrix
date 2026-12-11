'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {integrated,stableBody}=require('./integrated.cjs');
test('2.6.1 test can be installed once and the stable implementation is byte-preserved',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../BetterBitrix.core.js'),'utf8').replace(/\r\n/g,'\n');
  const built=integrated(source);
  assert.ok(built.includes(stableBody(source)));
  assert.equal((built.match(/\/\/ ==UserScript==/g)||[]).length,1);
  assert.match(built,/@version\s+2\.6\.1\b/);
  assert.match(built,/@namespace\s+local\.bitrix-eight-hours\.integrated-261-preview/);
  assert.doesNotMatch(built,/@downloadURL|@updateURL|mock-browser-disk-key/);
  assert.match(built,/window=pageWindow/);
  assert.doesNotThrow(()=>new Function(built));
});

test('the released userscript changes only the tested metadata',()=>{
  const read=name=>fs.readFileSync(path.join(__dirname,'../../',name),'utf8').replace(/\r\n/g,'\n');
  const actual=read('BetterBitrix.user.js');
  assert.equal(actual,integrated(read('web/BetterBitrix.core.js'),read('BetterBitrix.meta.js')));
  assert.equal(stableBody(actual),stableBody(integrated()));
});
