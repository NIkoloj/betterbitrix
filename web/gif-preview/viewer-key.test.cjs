'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {load,suffix}=require('./viewer-key.js');
const {cleanKey}=require('./giphy.js');
const origin='https://portal.example', value='test-key-0123456789';

test('request is exact, authenticated, and stays on portal',async()=>{
  const key=await load({origin,cleanKey,request(options){
    assert.equal(options.url,origin+suffix);
    assert.equal(options.anonymous,false);
    assert.equal(options.redirect,'error');
    options.onload({status:200,finalUrl:options.url,responseText:JSON.stringify({giphyApiKey:value})});
  }});
  assert.equal(key,value);
});
test('HTTP and parse errors omit response and key',async()=>{
  for(const [response,error] of [
    [{status:403,responseText:value},/HTTP 403/],
    [{status:200,responseText:'<html>'+value},/HTML/],
    [{status:200,responseText:value},/распознано как JSON/],
    [{status:200,finalUrl:'https://elsewhere.example/x',responseText:value},/вне портала/],
  ]){
    await assert.rejects(load({origin,cleanKey,request:options=>options.onload(response)}),e=>error.test(e.message)&&!e.message.includes(value));
  }
});
