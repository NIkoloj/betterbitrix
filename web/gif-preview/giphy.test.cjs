'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('./giphy.js');
const {render}=require('./build.cjs');
const gif='https://media3.giphy.com/media/test/200.gif?cid=example';

test('queries only the GIPHY endpoint with a safe rating and separate URL parameters',()=>{
  const url=new URL(api.searchUrl('  кот & rating=r ', 'mock-test-key-1234567', 9999));
  assert.equal(url.origin,'https://api.giphy.com');
  assert.equal(url.pathname,'/v1/gifs/search');
  assert.equal(url.searchParams.get('rating'),'g');
  assert.equal(url.searchParams.get('q'),'кот & rating=r');
  assert.equal(url.searchParams.get('offset'),'499');
  assert.throws(()=>api.searchUrl('кот','invalid',0));
});
test('only HTTPS GIPHY GIFs are sent as a plain URL',()=>{
  assert.equal(api.messageUrl(gif),gif);
  for(const url of ['https://giphy.com/x.gif','https://media.giphy.com.evil.example/a.gif','https://media.giphy.com/a.gif]','http://media.giphy.com/a.gif','https://someone@media.giphy.com/a.gif','https://media.giphy.com/a.webp','https://media.giphy.com/x.gif?q=[t]','javascript:alert(1)']) assert.throws(()=>api.messageUrl(url));
});
test('preview parser keeps rendition order and carries a separate thumbnail',()=>{
  const fixed='https://media.giphy.com/a.gif';
  const still='https://i.giphy.com/s.gif';
  const high='https://media.giphy.com/a-full.gif?cid=example';
  const image={id:'a',title:'Cat',images:{fixed_width:{url:fixed},fixed_width_still:{url:still},downsized:{url:high}}};
  assert.deepEqual(api.parse({data:[image,image,{images:{original:{url:gif}}}]}),[{full:high,still,preview:fixed,title:'Cat'},{full:gif,still:gif,preview:gif,title:'GIF'}]);
});
test('preview bundle only requests GIPHY access and has no built-in key or update URL',()=>{
  const source=render();
  assert.match(source,/@sandbox\s+DOM/);
  assert.match(source,/@grant\s+GM_getValue/);
  assert.deepEqual([...source.matchAll(/@connect\s+(\S+)/g)].map(m=>m[1]),['api.giphy.com', 'self']);
  assert.doesNotMatch(source,/@updateURL|@downloadURL|mock-test-key/);
  assert.doesNotThrow(()=>new Function(source));
});
