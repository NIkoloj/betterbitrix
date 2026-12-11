'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {render}=require('./build.cjs');
const pattern=/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==\r?\n/m;
const stablePath=path.join(__dirname,'../BetterBitrix.core.js');
const stable=()=>fs.readFileSync(stablePath,'utf8').replace(/\r\n/g,'\n');
const stableBody=source=>source.replace(pattern,'').trim();
function integrated(source=stable(),releaseHeader){
  if(!pattern.test(source)||!/^\/\/ @grant\s+none$/m.test(source)) throw Error('Expected standalone BetterBitrix core');
  const addon=render();
  const header=addon.match(pattern)[0]
    .replace(/^\/\/ @name.+$/m,'// @name         BetterBitrix 2.6.1 · тест')
    .replace(/^\/\/ @namespace.+$/m,'// @namespace    local.bitrix-eight-hours.integrated-261-preview')
    .replace(/^\/\/ @version.+$/m,'// @version      2.6.1')
    .replace(/^\/\/ @description.+$/m,'// @description  Тест стабильной базы BetterBitrix с отдельным GIF-модулем.')
    .replace(/^\/\/ @run-at.+$/m,'// @run-at       document-start')
    .replace(/^\/\/ @sandbox.+$/m,'// @sandbox      raw');
  return (releaseHeader ? releaseHeader.trimEnd()+'\n' : header)+'\n'+
    '((pageWindow) => {\n'+
    '  const {document,location,navigator,XMLHttpRequest,MutationObserver,Event,CustomEvent,InputEvent,KeyboardEvent,MouseEvent,PointerEvent,ClipboardEvent,ClipboardItem,DataTransfer,DOMParser,HTMLElement,HTMLDialogElement,HTMLTextAreaElement,CSSStyleSheet,Element,Node,Image,File,FileReader,Blob,AbortController,URL,URLSearchParams,FormData,crypto,indexedDB,IDBKeyRange,localStorage,sessionStorage}=pageWindow;\n'+
    '  const window=pageWindow;\n'+
    '  const fetch=(...args)=>window.fetch(...args);\n'+
    '  const getComputedStyle=window.getComputedStyle.bind(window), requestAnimationFrame=window.requestAnimationFrame.bind(window), cancelAnimationFrame=window.cancelAnimationFrame.bind(window);\n'+
    '\n'+stableBody(source)+'\n'+
    '})(typeof unsafeWindow==="object" && unsafeWindow?.document?.nodeType===9 && unsafeWindow.location.origin===globalThis.location.origin ? unsafeWindow : globalThis.window);\n\n'+
    addon.replace(pattern,'').trim()+'\n';
}
if(require.main===module){
  if(!process.argv[2])throw Error('Usage: node web/gif-preview/integrated.cjs OUTPUT.user.js');
  fs.writeFileSync(process.argv[2],integrated());
}
module.exports={integrated,stableBody};
