const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const helper=fs.readFileSync(path.join(__dirname,'../companion/chat-unread.js'),'utf8');
const sandbox={};vm.runInNewContext(helper,sandbox);
const {readPortableChatModel,createPortableUnreadTracker,validPortableChatSignal}=sandbox;
const uid=53, start=1700000000000;
const source='8cfe0930-41f0-4d81-9124-e11ee971323d';
function fixture() {
  const keys=['chat1','chat2','chat3'];
  const chats=new Map(keys.map((key,i)=>[key,{chatId:i+1,counter:0,muteList:[]}]));
  const recent=new Map(keys.map(key=>[key,{dialogId:key,messageId:0}]));
  const messages=new Map();
  const getters={'chats/get':id=>chats.get(id),'messages/getById':id=>messages.get(id),
    get ['recent/getRecentCollection'](){return [...recent.values()];}};
  const store = { getters };
  const page={location:{origin:'https://synthetic.invalid'},document:{querySelectorAll:()=>[]},
    BX:{Messenger:{v2:{Application:{Core:{getStore:()=>store,getUserId:()=>uid,isOnline:()=>true}}}}}};
  function msg(dialog,id,date,counter,author=91) {
    const chat=chats.get(dialog);chat.counter=counter;
    recent.set(dialog,{dialogId:dialog,messageId:id});
    messages.set(id,{id,date,chatId:chat.chatId,authorId:author,get text(){throw Error('Must never read text');}});
  }
  return {page,chats,recent,msg};
}
test('real model shape observes unread counts only for known unmuted chats, without reading message bodies',()=>{
  const f=fixture();
  f.chats.get('chat2').muteList=[uid];
  f.chats.get('chat3').muteList=null;
  f.msg('chat1',101,start,2);f.msg('chat2',102,start,5);f.msg('chat3',103,start,9);
  const tracker=createPortableUnreadTracker(source);
  const result=tracker(readPortableChatModel(f.page,uid),false,start);
  assert.equal(result.count,2);assert.equal(result.change,0);
  assert.deepEqual(Object.keys(result).sort(),['change','changedAt','count','observedAt','source']);
  assert.equal(readPortableChatModel(f.page,uid+1),null);
  const parent={location:f.page.location,document:{querySelectorAll:()=>[{contentWindow:f.page}]}};
  assert.ok(readPortableChatModel(parent,uid)?.items.has('chat1'));
});
test('new incoming message is detected even if a different chat was read and total stays flat',()=>{
  const f=fixture(), tracker=createPortableUnreadTracker(source);
  f.msg('chat1',100,start-2000,1);f.msg('chat2',101,start-2000,1);
  assert.equal(tracker(readPortableChatModel(f.page,uid),false,start).change,0);
  f.chats.get('chat1').counter=0;f.msg('chat2',102,start+1000,2);
  const a=tracker(readPortableChatModel(f.page,uid),false,start+2000);
  assert.equal(a.count,2);assert.equal(a.change,1);
  assert.equal(tracker(readPortableChatModel(f.page,uid),false,start+4000).change,1);
  assert.ok(validPortableChatSignal(a,start+4000));assert.ok(!validPortableChatSignal(a,start+18000));
});
test('mute, unmute, reading in foreground, self messages and first snapshot do not replay',()=>{
  const f=fixture(), tracker=createPortableUnreadTracker(source);
  f.chats.get('chat2').muteList=[uid];
  const read=(focused,t)=>tracker(readPortableChatModel(f.page,uid),focused,start+t);
  f.msg('chat1',11,start-1000,1);
  assert.equal(read(false,0).change,0);
  f.msg('chat2',12,start+1000,2);
  assert.equal(read(false,2000).count,1);
  f.chats.get('chat2').muteList=[];
  const unmuted=read(false,4000);
  assert.equal(unmuted.count,3);assert.equal(unmuted.change,0);
  f.msg('chat1',13,start+5000,2);
  assert.equal(read(true,6000).change,0);
  assert.equal(read(false,7000).change,0);
  f.msg('chat1',14,start+7000,2,uid);
  assert.equal(read(false,8000).change,0);
  tracker(null,false,start+8500);
  f.msg('chat1',15,start+9000,3);
  assert.equal(read(false,10000).change,0);
});
