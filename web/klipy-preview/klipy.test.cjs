'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const api=require('./klipy.js');
const {render}=require('./build.cjs');
const {integrated,stableBody}=require('../gif-preview/integrated.cjs');
test('search uses the KLIPY-only HTTPS endpoint, local identifier and strict filter',()=>{
  const customer='bb-cf16d752-2f19-426e-af88-d845a15d456c';
  const u=new URL(api.searchUrl('да & locale=fr','mock-klipy-key',2,customer));
  assert.equal(u.origin,'https://api.klipy.com');
  assert.equal(u.pathname,'/api/v1/mock-klipy-key/gifs/search');
  assert.equal(u.searchParams.get('q'),'да & locale=fr');
  assert.equal(u.searchParams.get('locale'),'ru');
  assert.equal(u.searchParams.get('page'),'2');
  assert.equal(u.searchParams.get('customer_id'),customer);
  assert.equal(u.searchParams.get('content_filter'),'high');
  assert.throws(()=>api.searchUrl('да','../../token',2,customer));
});
test('returns a full GIF for sending, lightweight preview, and refuses arbitrary URLs',()=>{
  const full='https://static.klipy.com/ii/full.gif';
  const preview='https://static1.klipy.com/ii/preview.gif';
  const still='https://static2.klipy.com/ii/still.jpg';
  const item={slug:'cat',title:'Cat',type:'gif',file:{hd:{gif:{url:full}},sm:{gif:{url:preview},jpg:{url:still}}}};
  const r=api.parse({result:true,data:{data:[item,item,{...item,type:'ad'},{file:{hd:{gif:'https://example.com/demo.gif'}}}],has_next:true}});
  assert.deepEqual(r,{gifs:[{full,preview,still,title:'Cat'}],hasMore:true});
  assert.equal(api.parse({result:false}),null);
  for(const url of ['https://static.klipy.com.fake/ii/a.gif','https://static.klipy.com/ii/a.gif?key=leak','https://static.klipy.com/ii/a.jpg','http://static.klipy.com/a.gif']) assert.throws(()=>api.messageUrl(url));
});
test('test artifact retains the previous Bitrix implementation and requests only KLIPY',()=>{
  const built=render();
  const prior=stableBody(integrated()).split('  const GIF_PICKER_CSS')[0];
  assert.ok(stableBody(built).startsWith(prior));
  assert.deepEqual([...built.matchAll(/^\/\/ @connect\s+(\S+)/gm)].map(x=>x[1]),['api.klipy.com']);
  assert.doesNotMatch(built,/api\.giphy\.com|@updateURL|@downloadURL|giphy-viewer-key|mock-klipy-key/);
  assert.doesNotThrow(()=>new Function(built));
});
test('shared build reads only the KLIPY field and retains separate storage and permissions',()=>{
  const built=render({shared:true});
  assert.deepEqual([...built.matchAll(/^\/\/ @connect\s+(\S+)/gm)].map(x=>x[1]),['api.klipy.com','self']);
  assert.match(built,/cleanKey\(json\?\.klipyApiKey\)/);
  assert.match(built,/klipy-viewer-key:/);
  assert.doesNotMatch(built,/giphyApiKey|api\.giphy\.com|@updateURL|@downloadURL/);
  assert.doesNotThrow(()=>new Function(built));
});


test('recent GIFs require a confirmed own message and strict KLIPY media URLs',()=>{
  const full='https://static.klipy.com/media/xyz/full.gif';
  const params={message:{id:123,senderId:40,text:'Caption\n'+full+'\n[img]'+full+'[/img]\nhttps://elsewhere.test/no.gif'}};
  assert.deepEqual(api.receiptUrls(params,'40'),[full]);
  assert.deepEqual(api.receiptUrls(params,'41'),[]);
  assert.deepEqual(api.receiptUrls({message:{...params.message,id:'temporary'}},'40'),[]);
  assert.deepEqual(api.receiptUrls({message:{...params.message,text:full+'?secret=foo'}},'40'),[]);
  const list=api.recentList([{full,still:'https://elsewhere.test/a.jpg'}, {full,title:'duplicate'}, ...Array.from({length:22},(_,i)=>({full:'https://static.klipy.com/'+i+'.gif'}))]);
  assert.equal(list.length,12);
  assert.deepEqual(list[0],{full,preview:full,still:full,title:'GIF'});
});
