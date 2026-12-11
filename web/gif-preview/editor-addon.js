(() => {
  'use strict';
  const picker=editorModules.gifPicker;
  if (!picker) return;
  function insertUrl(canvas,url) {
    const sameUrlCount=()=>[...canvas.querySelectorAll('[data-images]')].filter(row=>row.dataset.images===url).length +
      (canvas.textContent.split(url).length-1);
    const before=sameUrlCount();
    const page=typeof unsafeWindow==='object' && unsafeWindow?.location?.origin===location.origin ? unsafeWindow : canvas.ownerDocument.defaultView;
    try {
      const data=new page.DataTransfer();data.setData('text/plain',url);
      const event=new page.ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true,composed:false});
      canvas.dispatchEvent(event);
    } catch { /* The editor may not accept a ClipboardEvent from another realm. */ }
    if(sameUrlCount()>before)return true;
    // In browsers that reject a synthetic paste, use an ordinary, undoable text edit.
    return canvas.ownerDocument.execCommand('insertText',false,(canvas.textContent ? '\n' : '')+url+'\n') && sameUrlCount()>before;
  }
  const seen=new WeakSet();
  const findRange=(root,canvas) => {
    const selection=root.getSelection?.() ?? document.getSelection();
    if (!selection?.rangeCount) return null;
    const range=selection.getRangeAt(0);
    if (!canvas.contains(range.commonAncestorContainer)) return null;
    const result=range.cloneRange();
    result.collapse(false);
    return result;
  };
  function bind(host) {
    if (seen.has(host)) return;
    const root=host.shadowRoot;
    const dialog=root?.querySelector('dialog'), canvas=root?.querySelector('.canvas[contenteditable="true"]');
    const before=root?.querySelector('[data-quick="work-emoji"]');
    if (!dialog || !canvas || !before || root.querySelector('[data-bb-gif-addon]')) return;
    seen.add(host);
    const launch=document.createElement('button');
    launch.type='button';
    launch.className='quick-button';
    launch.textContent='GIF';
    launch.title='Найти GIF';
    launch.tabIndex=-1;
    launch.dataset.bbGifAddon='';
    launch.setAttribute('aria-label','Найти GIF');
    launch.setAttribute('aria-haspopup','dialog');
    launch.setAttribute('aria-expanded','false');
    before.after(launch);
    let anchor, generation=0, opened=0;
    const menu=picker.attach(launch,url=>{
      if (!host.isConnected || !dialog.open || canvas.hidden || opened!==generation || !editorModules.giphy.mediaUrl(url)) return;
      canvas.focus();
      const selection=root.getSelection?.() ?? document.getSelection();
      if (!selection) return;
      const range=anchor?.commonAncestorContainer.isConnected && canvas.contains(anchor.commonAncestorContainer)
        ? anchor : document.createRange();
      if (range!==anchor) {range.selectNodeContents(canvas);range.collapse(false);}
      selection.removeAllRanges();
      selection.addRange(range);
      if(!insertUrl(canvas,url)) {
        const status=root.querySelector('.status[role="status"]');
        if(status)status.textContent='Не удалось добавить GIF в черновик.';
        launch.title='Не удалось добавить GIF в черновик';
      }
    });
    launch.addEventListener('pointerdown',()=>{anchor=findRange(root,canvas);});
    launch.addEventListener('click',event=>{
      event.stopPropagation();
      if (!dialog.open || canvas.hidden) return;
      anchor=findRange(root,canvas) ?? anchor;
      opened=generation;
      menu.toggle();
    });
    new MutationObserver(()=>{
      if (!dialog.open || canvas.hidden) {generation++;anchor=null;menu.close();}
    }).observe(dialog,{attributes:true,attributeFilter:['open']});
    new MutationObserver(()=>{
      if (canvas.hidden) {generation++;anchor=null;menu.close();}
    }).observe(canvas,{attributes:true,attributeFilter:['hidden']});
    dialog.addEventListener('close',()=>{generation++;anchor=null;menu.close();});
  }
  let pending=0;
  function scan() {
    pending=0;
    for(const host of document.querySelectorAll('[data-betterbitrix-editor="dialog"]')) bind(host);
  }
  const schedule=()=>{if(!pending)pending=setTimeout(scan,30);};
  if(document.body) {
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
    scan();
  } else document.addEventListener('DOMContentLoaded',()=>{
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
    scan();
  },{once:true});
})();
