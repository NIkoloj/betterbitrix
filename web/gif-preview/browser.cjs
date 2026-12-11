'use strict';
const fs=require('node:fs/promises');
const {spawn}=require('node:child_process');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {render}=require('./build.cjs');

const before=() => {
  window.unsafeWindow={BX:{message:()=> '40'}};
  window.BX=window.unsafeWindow.BX;
  // Use the editor's existing in-memory draft fallback in this virtual-time file fixture.
  window.indexedDB.open=()=>{throw Error('fixture storage disabled');};
  const root=Element.prototype.attachShadow;
  window.roots=new WeakMap();
  Element.prototype.attachShadow=function(options){const item=root.call(this,options);roots.set(this,item);return item;};
  window.state=new Map();
  window.GM_getValue=(key,value)=>state.get(key)??value;
  window.GM_setValue=(key,value)=>state.set(key,value);
  window.GM_deleteValue=key=>state.delete(key);
  window.calls=[];
  window.diskCalls=[];
  window.GM_xmlhttpRequest=args=>{
    if(args.url.startsWith('https://portal.example/disk/downloadFile/')){
      diskCalls.push(args);
      const timer=setTimeout(()=>args.onload({status:200,finalUrl:args.url,responseText:JSON.stringify({giphyApiKey:'mock-browser-disk-key-1234567'})}),10);
      return {abort:()=>clearTimeout(timer)};
    }
    calls.push(args);
    const timer=setTimeout(()=>args.onload({status:200,response:{pagination:{total_count:1},data:[{id:'one',
      title:'Demo GIF & test', images:{fixed_width:{url:'https://media3.giphy.com/media/xyz/200.gif?cid=mock'},
        fixed_width_still:{url:'https://media3.giphy.com/media/xyz/200_s.gif?cid=mock'}, downsized:{url:'https://media3.giphy.com/media/xyz/full.gif?cid=mock'}}}]}}),10);
    return {abort:()=>clearTimeout(timer)};
  };
};
const run=async () => {
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(cond,message)=>{if(!cond)throw Error(message);};
  const source=document.querySelector('textarea');
  const nativeSend=document.querySelector('#send');
  source.addEventListener('input',()=>{ nativeSend.disabled=true; setTimeout(()=>nativeSend.disabled=false, 90); });
  const row=source.closest('main');
  const original=document.querySelector('.--o-apps');
  const host=document.querySelector('[data-betterbitrix-gif]');
  const ui=roots.get(host);
  const select=s=>ui.querySelector(s);
  const button=select('.launch');
  const panel=select('.panel');
  let sent=[];
  nativeSend.addEventListener('click',()=>{sent.push(source.value);source.value='';});
  assert(getComputedStyle(original).display==='none'&&getComputedStyle(document.querySelector('.--o-smile')).display!=='none','original apps alone replaced');
  assert(host.shadowRoot===null,'key field not exposed in an open shadow root');
  button.click();
  const secret=select('input[type=password]');
  assert(panel.matches(':popover-open') && calls.length===0,'popup appears without networking');
  assert(select('.panel').classList.contains('dark'),'dark theme follows portal');
  await wait(35);
  assert(diskCalls.length===1 && diskCalls[0].anonymous===false && diskCalls[0].url.endsWith('ts=bxviewerText'),'exact viewer URL requested with native access');
  assert(state.get('giphy-viewer-key:40')==='mock-browser-disk-key-1234567'&&!secret.value&&!Object.values(localStorage).some(x=>x.includes('mock-browser-disk-key')),'key in GM storage only');
  async function search(){
    button.click();
    if(!panel.matches(':popover-open'))button.click();
    const q=select('input[type=search]');
    q.value='кот';
    q.form.requestSubmit();
    await wait(35);
    const tile=select('.tile');
    assert(tile?.querySelector('img')?.src.includes('200_s.gif'),'result thumbnail');
    const req=calls.at(-1), url=new URL(req.url);
    assert(url.searchParams.get('api_key')==='mock-browser-disk-key-1234567' && diskCalls.length===1,'subsequent opens use cached key');
    assert(req.anonymous && url.origin==='https://api.giphy.com' && url.searchParams.get('q')==='кот','only GIPHY receives search');
    return tile;
  }
  (await search()).click();
  await wait(170);
  assert(sent.length===1 && sent[0]==='https://media3.giphy.com/media/xyz/full.gif?cid=mock','click sends one full-size GIF URL without icon markup');
  source.value='Не стирать';
  (await search()).click();
  await wait(20);
  assert(sent.length===1 && source.value.startsWith('Не стирать\nhttps://media3.giphy.com/'),'draft preserved and never autosent');
  const stale=await search();
  row.dataset.dialogId='chat13';
  stale.click();
  await wait(20);
  assert(sent.length===1 && panel.matches(':popover-open') && /изменился/.test(select('.status').textContent),'chat switch rejected');
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  assert(!panel.matches(':popover-open'),'Escape dismisses popup');
  const box=original.parentElement;
  original.remove();
  const replacement=document.createElement('div');
  replacement.className='ui-icon-set --o-apps bx-im-textarea__icon';
  box.append(replacement);
  await wait(60);
  assert(document.querySelectorAll('[data-betterbitrix-gif]').length===1 && getComputedStyle(replacement).display==='none','redraw has one replacement');

  const editorHost=document.querySelector('[data-betterbitrix-editor="dialog"]');
  if (editorHost) {
    source.value='Черновик';
    const editorRoot=editorHost.shadowRoot;
    const nativeLauncher=document.querySelector('[data-betterbitrix-editor="launch"]');
    nativeLauncher.shadowRoot.querySelector('button').click();
    await wait(140);
    const editorDialog=editorRoot.querySelector('dialog');
    const gifButton=editorRoot.querySelector('[data-quick="gif"]');
    assert(editorDialog.open && gifButton?.getClientRects().length,'GIF button beside editor insert tools: '+[editorDialog.open,Boolean(gifButton),gifButton?.getClientRects().length,nativeLauncher.shadowRoot.querySelector('button').title]);
    const editorCanvas=editorRoot.querySelector('.canvas');
    const range=document.createRange();range.selectNodeContents(editorCanvas);range.collapse(false);
    const sel=editorRoot.getSelection?.()??document.getSelection();
    sel.removeAllRanges();sel.addRange(range);
    gifButton.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
    gifButton.click();
    const editorPickHost=editorRoot.querySelector('[data-betterbitrix-editor-gif]');
    const editorPick=roots.get(editorPickHost);
    const editorPanel=editorPick.querySelector('.panel');
    const p=editorPanel.getBoundingClientRect(), a=gifButton.getBoundingClientRect();
    assert(editorPanel.matches(':popover-open') && p.top>=a.bottom && p.top-a.bottom<10 && p.left<=a.right && p.right>=a.left,'editor GIF search opens directly under its own button: '+[editorPanel.matches(':popover-open'),p.top,a.bottom,p.left,p.right,a.left,a.right]);
    assert(!roots.get(document.querySelector('[data-betterbitrix-gif]')).querySelector('.panel').matches(':popover-open'),'chat picker remains closed');
    const search=editorPick.querySelector('input[type=search]');
    search.value='кот';search.form.requestSubmit();
    await wait(40);
    editorPick.querySelector('.tile').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
    editorPick.querySelector('.tile').click();
    await wait(40);
    assert(!editorPanel.matches(':popover-open') && editorDialog.open && sent.length===1 && source.value==='Черновик','editor GIF selection never sends a message or writes into native field');
    assert(editorCanvas.querySelector('[data-images]')?.dataset.images==='https://media3.giphy.com/media/xyz/full.gif?cid=mock' && editorCanvas.textContent.includes('Черновик'),'GIF inserted as an animated media row and keeps the original draft');
    gifButton.click();
    assert(editorPanel.matches(':popover-open'),'editor GIF popup can reopen');
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    assert(!editorPanel.matches(':popover-open') && editorDialog.open,'Escape closes GIF popup but not the editor');
    editorRoot.querySelector('[data-action="source"]').click();
    assert(editorRoot.querySelector('.source').value.split('\n').includes('https://media3.giphy.com/media/xyz/full.gif?cid=mock') && !editorRoot.querySelector('.source').value.includes('[icon='),'editor keeps the plain URL on its own line in outgoing markup');
    editorRoot.querySelector('[data-action="close"]').click();
    assert(!editorDialog.open,'editor closes normally after using GIF');
    source.value='';
  }
  const rich = document.createElement('div'); rich.className = 'bx-im-textarea__input'; rich.contentEditable = 'true';
  rich.innerHTML = '<strong>Существующий черновик</strong>'; source.replaceWith(rich);
  const mounted = roots.get(document.querySelector('[data-betterbitrix-gif]'));
  mounted.querySelector('.launch').click();
  const field = mounted.querySelector('input[type=search]'); field.value='кот'; field.form.requestSubmit();
  await wait(35); mounted.querySelector('.tile').click(); await wait(20);
  assert(rich.querySelector('strong')?.textContent==='Существующий черновик' && rich.textContent.includes('https://media3.giphy.com/') && sent.length===1,'rich draft formatting survives without auto-send');
};
async function main(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bb-giphy-browser-'));
  const file=path.join(dir,'fixture.html');
  const integrated=process.argv.includes('--integrated');
  const source=integrated ? (await fs.readFile(path.join(__dirname,'../../BetterBitrix.user.js'),'utf8')).replace(/const ORIGIN = '[^']+';/,'const ORIGIN = location.origin;') : render();
  await fs.writeFile(file,'<!doctype html><meta charset="utf-8"><style>main{padding-top:310px}textarea{display:block}.bx-im-textarea__bottom{display:flex}</style><main data-dialog-id="chat12" data-betterbitrix-chat-theme="dark" class="bx-im-textarea__container"><textarea class="bx-im-textarea__input"></textarea><div class="bx-im-textarea__bottom"><div class="ui-icon-set --o-apps bx-im-textarea__icon">Apps</div><div class="--o-smile">Smile</div><button id="send" title="Отправить сообщение (Enter)">Send</button></div></main><pre id="result">running</pre><script>('+before.toString()+')()</script><script>'+source.replace('origin:location.origin', "origin:'https://portal.example'")+'</script><script>('+run.toString()+')().then(()=>result.textContent="PASS GIPHY browser flow",error=>result.textContent="FAIL "+error.message)</script>');
  const browser=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
  const {execFile}=require('node:child_process');
  const {promisify}=require('node:util');
  const {stdout}=await promisify(execFile)(browser,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--disable-component-update','--host-resolver-rules=MAP *.giphy.com ~NOTFOUND','--allow-file-access-from-files','--disable-sync','--user-data-dir='+path.join(dir,'profile'),'--virtual-time-budget=4000','--dump-dom',pathToFileURL(file).href],{windowsHide:true,timeout:14000,maxBuffer:1200000});
  const result=/<pre id="result">([^<]+)<\/pre>/.exec(stdout)?.[1];
  assert.equal(result,'PASS GIPHY browser flow');
  console.log(result+(integrated ? ' (main BetterBitrix)' : ' (standalone)'));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
