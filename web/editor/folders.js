
(() => {
  'use strict';
  const { composer } = editorModules;
  const sidebar = '.bx-im-messenger__list_container';
  const recent = '.bx-im-list-recent__container';
  const item = '.bx-im-list-recent-item__container';
  const wrap = '.bx-im-list-recent-item__wrap';
  const search = '.bx-im-chat-search__container';
  const hidden = 'data-bb-folder-excluded';
  const unreadID='@unread';
  const keyFor = id => 'betterbitrix:chat-folders:v1:' + id;
  const dialogId = input => {
    const value = typeof input === 'string' || typeof input === 'number' ? String(input) : '';
    return /^(?:(?:chat|sg|imol\|)?[1-9]\d{0,14}|imol\|[a-z0-9_][a-z0-9_|-]{0,80})$/i.test(value) ? value : '';
  };
  const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40);

  // Static, local icons only. Stored values are keys, never markup or URLs.
  const paths=Object.freeze({
    chats:'<path d="M20 11a7 7 0 0 1-7 7H8l-4 3v-6a7 7 0 0 1 5-11h4a7 7 0 0 1 7 7Z"/><path d="M8 11h8"/>',
    unread:'<path d="M19 11a7 7 0 0 1-7 7H8l-4 3v-6a7 7 0 1 1 15-4Z"/><circle cx="19" cy="5" r="3" fill="currentColor" stroke="var(--bb-chat-bg,#f1f5f9)"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
    work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0m-9 0v4"/>',
    news:'<path d="M4 10v4h4l9 4V6l-9 4H4Zm4 4 2 6m10-11 2-1m-2 7 2 1"/>',
    person:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    team:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
    star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.3-5.6-3-5.6 3 1-6.3-4.5-4.4 6.3-.9Z"/>',
    art:'<path d="m14 5 5-3 3 3-3 5-8 7-4-4Z"/><path d="M8 14c-4-.6-4 3.8-6 6 4 1 8 0 8-4"/>',
    game:'<path d="M7 8h10a4 4 0 0 1 4 3l1 5c.4 3-2.7 4-4.3 2L15 15H9l-2.7 3c-1.6 2-4.7 1-4.3-2l1-5a4 4 0 0 1 4-3Z"/><path d="M5 12h5m-2.5-2.5v5m8.5-2.5h.02m2-.01h.02"/>',
    idea:'<path d="M9 18v-2a6 6 0 1 1 6 0v2m-6 1h6m-5 3h4"/>',
    book:'<path d="M12 6C9 3 5 4 3 5v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-2-9 1Zm0 0v15"/>',
    heart:'<path d="M20.5 5.5a5 5 0 0 1 0 7.1L12 21l-8.5-8.4a5 5 0 0 1 7.1-7.1L12 7l1.4-1.5a5 5 0 0 1 7.1 0Z"/>',
    home:'<path d="m3 11 9-8 9 8M5 10v11h14V10m-9 11v-6h4v6"/>',
    bell:'<path d="M18 9a6 6 0 1 0-12 0c0 5-1 6-3 8h18c-2-2-3-3-3-8Zm-8 11a2 2 0 0 0 4 0"/>',
    task:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2m-6 7 2 2 4-4m-6 8h6"/>',
    video:'<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3"/>',
    chart:'<path d="M4 3v17h17M8 16v-4m4 4V8m4 8v-6m4 6V5"/>',
    music:'<path d="M9 18V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
    bot:'<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V3M2 12v4m20-4v4M8 13h.01m8 0h.01m-6 3h4"/>',
    add:'<path d="M12 5v14M5 12h14"/>',
    settings:'<path d="M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="12" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'
  });
  const iconLabels=Object.freeze({folder:'Папка',work:'Работа',news:'Новости',person:'Личное',team:'Команда',star:'Избранное',
    art:'Арт',game:'Игры',idea:'Идеи',book:'Обучение',heart:'Сердце',home:'Дом',bell:'Уведомления',task:'Задачи',
    video:'Видео',chart:'Статистика',music:'Музыка',bot:'Боты'});
  const iconKey=value=>typeof value==='string' && Object.hasOwn(iconLabels,value)?value:'folder';
  function paintIcon(node,icon) {
    node.dataset.icon=icon;
    node.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[icon]+'</svg>';
  }
  function normalize(saved) {
    const folders = [];
    for (const raw of Array.isArray(saved?.folders) ? saved.folders.slice(0,40) : []) {
      const name = cleanName(raw?.name);
      if (!name || !/^[a-z0-9-]{1,60}$/i.test(raw?.id ?? '') || folders.some(f => f.id === raw.id)) continue;
      folders.push({ id:raw.id, name, icon:iconKey(raw.icon), chats:[...new Set((Array.isArray(raw.chats) ? raw.chats.slice(0,1500) : []).map(dialogId).filter(Boolean))] });
    }
    return { folders, active:saved?.active===unreadID || folders.some(f => f.id === saved?.active) ? saved.active : '' };
  }
  function load(uid) {
    try { return normalize(JSON.parse(localStorage.getItem(keyFor(uid)))); } catch { return normalize(null); }
  }
  const domNames = ['data-dialog-id','data-im-dialog-id','data-dialogid'];
  function domID(node, boundary) {
    for (; node && node !== boundary; node=node.parentElement) {
      for (const name of domNames) {
        const id=dialogId(node.getAttribute(name));
        if (id) return id;
      }
      const chat=node.getAttribute('data-chat-id') ?? node.getAttribute('data-im-chat-id');
      if (/^[1-9]\d{0,14}$/.test(chat ?? '')) return 'chat'+chat;
    }
    return '';
  }
  function propsID(props) {
    return dialogId(props?.dialogId ?? props?.item?.dialogId ?? props?.recentItem?.dialogId ??
      props?.recent?.dialogId ?? props?.chat?.dialogId ?? props?.dialog?.dialogId);
  }
  function fromVnode(vnode, list, out, inherited='', depth=0) {
    if (!vnode || typeof vnode !== 'object' || depth>100) return;
    const element = vnode.el;
    if (element?.nodeType===1 && !list.contains(element) && !element.contains(list)) return;
    const component=vnode.component;
    const id=propsID(component?.props) || propsID(vnode.props) || inherited;
    if (id && element?.nodeType===1 && element.matches(item) && list.contains(element)) out.set(element,id);
    if (component?.subTree) fromVnode(component.subTree,list,out,id,depth+1);
    else if (Array.isArray(vnode.children)) for (const child of vnode.children) fromVnode(child,list,out,id,depth+1);
  }
  function readRows(list) {
    const identity=new Map();
    for(let n=list;n;n=n.parentElement) {
      const vnode=n._vnode ?? n.__vue_app__?._container?._vnode;
      if (vnode) { fromVnode(vnode,list,identity); if(identity.size) break; }
    }
    return Array.from(list.querySelectorAll(item), row => {
      const surface=row.closest(wrap) ?? row;
      const direct=row.__vueParentComponent ?? row.__vue__;
      const owner=surface.__vueParentComponent ?? surface.__vue__;
      const id=domID(row,list) || identity.get(row) || propsID(direct?.props ?? direct?.$props) ||
        propsID(owner?.props ?? owner?.$props) || propsID(direct?.parent?.props);
      const heading=row.querySelector('.bx-im-list-recent-item__name,.bx-im-list-recent-item__title,.bx-im-list-recent-item__content_header');
      const name=heading?.getAttribute('title') || heading?.textContent?.trim() || '';
      return {row,surface,id,name};
    });
  }

  function chatGetters(uid) {
    try {
      const core=window.BX?.Messenger?.v2?.Application?.Core;
      return String(core?.getUserId())===uid ? core.getStore()?.getters : null;
    } catch { return null; }
  }
  function modelRows(uid) {
    const result=new Map();
    try {
      const getters=chatGetters(uid);
      const rows=getters?.['recent/getRecentCollection'];
      const chatFor=getters?.['chats/get'];
      if(!Array.isArray(rows) || typeof chatFor!=='function') return result;
      for(const row of rows) {
        const id=dialogId(row?.dialogId);
        if(!id || result.has(id)) continue;
        const chat=chatFor(id,true);
        const title=chat?.name || chat?.title;
        if(typeof title==='string' && title.trim()) result.set(id,title.trim().slice(0,160));
      }
    } catch { /* Older Bitrix can still expose native visible rows. */ }
    return result;
  }



  function unreadSnapshot(uid, folders, rows) {
    const getters=chatGetters(uid);
    const chatFor=getters?.['chats/get'];
    const domCounts=new Map(), mutedInDom=new Set(), totals=new Map(), titles=new Map();
    const knownIds=new Set(rows.map(entry=>entry.id).filter(Boolean));
    const nativeRecent=getters?.['recent/getRecentCollection'];
    if(Array.isArray(nativeRecent)) for(const row of nativeRecent) {
      const id=dialogId(row?.dialogId);if(id) knownIds.add(id);
    }
    for(const folder of folders) for(const id of folder.chats) knownIds.add(id);
    for(const entry of rows) {
      if(!entry.id) continue;
      const badge=entry.row.querySelector('.bx-im-list-recent-item__counter_number');
      if(!badge) continue;
      if(badge.closest('.--muted') || entry.row.classList.contains('--muted')) mutedInDom.add(entry.id);
      const text=badge.textContent.trim().replace(/\s/g,'');
      if(/^\d{1,9}\+?$/.test(text)) {
        const value=Math.min(100,Number.parseInt(text,10)+(text.endsWith('+')?1:0));
        domCounts.set(entry.id,Math.max(value,domCounts.get(entry.id)||0));
      }
    }
    const ids=[], notMuted=new Map();
    let total=0;
    for(const id of knownIds) {
      let chat;
      try { if(typeof chatFor==='function') chat=chatFor(id,true); } catch { /* No matching native model. */ }
      const mute=chat?.muteList;
      const known=Array.isArray(mute) && mute.every(member=>/^[1-9]\d{0,14}$/.test(String(member)));
      const muted=mutedInDom.has(id) || (known && mute.some(member=>String(member)===uid));
      const counter=chat?.counter;
      const value=Number.isSafeInteger(counter) && counter>=0 ? Math.min(100,counter) : domCounts.get(id)||0;
      if(value>0) {
        ids.push(id);
        const title=chat?.name || chat?.title;
        if(typeof title==='string' && title.trim()) titles.set(id,title.trim().slice(0,160));
      }
      // When mute status is unavailable, the native visible badge is the only
      // fallback for the audible count. The smart view itself includes muted.
      const audible=muted ? 0 : known ? value : domCounts.get(id)||0;
      notMuted.set(id,audible);total=Math.min(100,total+audible);
    }
    totals.set(unreadID,total);
    for(const folder of folders) totals.set(folder.id,Math.min(100,folder.chats.reduce((sum,id)=>sum+(notMuted.get(id)||0),0)));
    return {totals,ids,titles};
  }

  const create=(tag,cls='',text='')=>{
    const node=document.createElement(tag); if(cls) node.className=cls; if(text) node.textContent=text; return node;
  };
  const btn=(text,action,cls='')=>{
    const node=create('button',cls,text); node.type='button'; node.addEventListener('click',action); return node;
  };
  const style=create('style');
  style.textContent=[
    '['+hidden+']{display:none!important}',
    '.bb-folderbar,.bb-folderbox,.bb-folderextras{color:var(--bb-chat-text,#172f43);font:13px/1.35 Arial,sans-serif}',

    '.bb-folderbar{box-sizing:border-box;position:relative;align-self:stretch;flex:0 0 70px;width:70px;min-width:70px;min-height:0;border-inline-end:1px solid var(--bb-chat-border,#dce5ed);background:var(--bb-chat-bg,#f1f5f9);color:var(--bb-chat-muted,#4b6176)}',
    '.bb-folderrailinner{position:absolute;inset:0;display:flex;flex-direction:column;align-items:stretch;min-height:0}',
    '.bb-foldertabs{display:flex;flex:1 1 auto;min-height:0;flex-direction:column;align-items:stretch;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-block:4px}',
    '.bb-foldercontrols{flex:none;padding:3px 0;border-top:1px solid var(--bb-chat-border,#dce5ed)}',
    '.bb-folderbar button,.bb-folderbox button,.bb-folderextras button{font:inherit;color:inherit;background:transparent;border:0;border-radius:6px;cursor:pointer;padding:7px;white-space:nowrap}',
    '.bb-folderbar button:hover,.bb-folderbox button:hover,.bb-folderextras button:hover{background:var(--bb-chat-hover,#e2eaf2)}',
    '.bb-folderbar button{display:flex;position:relative;flex:0 0 auto;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;min-height:57px;box-sizing:border-box;padding:4px 3px;border-radius:0;font:600 10.5px/1.15 Arial,sans-serif}',
    '.bb-foldercontrols button{min-height:38px;gap:1px}',
    '.bb-folderbar button[aria-pressed=true]{color:var(--bb-chat-link,#165e85);background:var(--bb-chat-raised,#dfeaf4)}',
    '.bb-folderbar button[aria-pressed=true]::before{content:"";position:absolute;inset-block:4px;inset-inline-start:0;width:2px;background:currentColor;border-radius:0 3px 3px 0}',
    '.bb-foldericon{position:relative;display:grid;place-items:center;width:25px;height:24px}',
    '.bb-foldericon svg{width:24px;height:24px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',
    '.bb-foldercontrols svg{width:17px;height:17px}',

    '.bb-folderlabel{max-width:100%;overflow:hidden;text-overflow:ellipsis}',
    '.bb-foldertabs [draggable=true]{cursor:grab}',
    '.bb-foldertabs .bb-folderdrag{opacity:.55;cursor:grabbing}',
    '.bb-foldertabs .bb-folderdrop-before{box-shadow:inset 0 2px var(--bb-chat-link,#2380ac)}',
    '.bb-foldertabs .bb-folderdrop-after{box-shadow:inset 0 -2px var(--bb-chat-link,#2380ac)}',
    '.bb-foldericons{margin:8px 0;padding:0;border:0;min-inline-size:0}',
    '.bb-foldericons legend{padding:0 0 4px;color:var(--bb-chat-muted,#485e70);font-size:12px}',
    '.bb-foldericon-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}',
    '.bb-folderbox .bb-foldericon-grid button{display:grid;justify-items:center;place-content:center;height:32px;min-width:0;padding:2px;border-color:transparent}',
    '.bb-folderbox .bb-foldericon-grid button[aria-pressed=true]{color:var(--bb-chat-link,#126393);background:var(--bb-chat-raised,#e9f4fc);border-color:currentColor}',
    '.bb-folderbox .bb-foldericon-grid svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',

    '.bb-foldercount{position:absolute;inset-block-start:-4px;inset-inline-start:17px;display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:20px;background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 10px/1 Arial,sans-serif;box-shadow:0 0 0 1px var(--bb-chat-bg,#f1f5f9)}',
    '.bb-foldercount[hidden],.bb-foldercontrols button[hidden]{display:none!important}',
    '.bb-folderbar button:focus-visible,.bb-folderbox button:focus-visible,.bb-folderextras button:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
    '.page__workarea-content > div:has(> .bx-im-messenger__container .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__container:has(.bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_container:has(> .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){display:flex!important}',
    '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list{flex:1 1 0%!important;inline-size:auto!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list :is(.bx-im-content-default-chat__container,.bx-im-content-chat__container,.bx-im-embedded-chat-start__container){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bb-folderextras{padding:9px 10px;color:var(--bb-chat-muted,#485e70);display:grid;gap:3px}',
    '.bb-folderextras button{text-align:start;overflow:hidden;text-overflow:ellipsis}',
    '.bb-folderbox{box-sizing:border-box;width:min(460px,calc(100vw - 28px));max-height:85vh;padding:14px;border:1px solid var(--bb-chat-border,#ccd9e4);border-radius:14px;background:var(--bb-chat-panel,#fff);box-shadow:0 16px 70px #0005}',
    '.bb-folderbox::backdrop{background:#15212b70}',
    '.bb-folderbox h2{margin:0;font:700 17px/1.25 Arial,sans-serif}',
    '.bb-folderbox p{margin:4px 0;color:var(--bb-chat-muted,#485e70)}',
    '.bb-folderbox .bb-folderline{display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-wrap:wrap}',
    '.bb-folderbox button{border:1px solid var(--bb-chat-border,#ccd9e4)}',
    '.bb-folderbox [hidden]{display:none!important}.bb-folderbox button:disabled{opacity:.45;cursor:default}',
    '.bb-folderbox input:not([type=checkbox]),.bb-folderbox select{box-sizing:border-box;padding:8px;border:1px solid var(--bb-chat-border,#ccd9e4);border-radius:6px;background:var(--bb-chat-raised,#f4f8fc);color:inherit;font:inherit;min-width:0;width:100%}',
    '.bb-folderbox label{display:block;margin-bottom:5px}',
    '.bb-folderpick{overflow:auto;max-height:min(34vh,300px);margin:7px 0;padding:4px}',
    '.bb-folderpick label{display:flex;align-items:center;gap:8px;padding:5px 2px;overflow-wrap:anywhere}',
    '.bb-folderpick input{flex:none}',
    '.bb-folderbox button.bb-folderapply{background:var(--bb-alt-action,#2177a4);color:var(--bb-alt-ink,#fff);border-color:transparent}',
    '.bb-folderbar[hidden],.bb-folderextras[hidden]{display:none!important}'
  ].join('\n');
  (document.head ?? document.documentElement).append(style);

  let enabled=read(chatFoldersEnabledKey)!==false;
  let list=null, root=null, controller=null, uid=null, state=normalize(null);
  let rows=[], available=new Map(), renderStamp='', extrasStamp='', pending=0;
  let editor=null, opener=null, tabFocus=null;
  const tabs=create('div','bb-foldertabs'); tabs.setAttribute('aria-label','Папки чатов');
  const bar=create('nav','bb-folderbar'); bar.setAttribute('aria-label','Папки BetterBitrix');
  const more=tile('Править','settings',()=>openEditor(state.folders.find(f=>f.id===state.active)?.id || state.folders[0]?.id || null),'bb-folderset');
  more.title='Управление папками';more.setAttribute('aria-label',more.title);
  const add=tile('Создать','add',()=>openEditor(null),'bb-folderadd');
  add.title='Создать папку';add.setAttribute('aria-label',add.title);
  const rail=create('div','bb-folderrailinner');
  const controls=create('div','bb-foldercontrols');controls.append(add,more);
  rail.append(tabs,controls);bar.append(rail);
  const extras=create('div','bb-folderextras');

  function save(next) {
    if(!uid || composer.account(window)!==uid) return false;
    const value=normalize(next);
    try { localStorage.setItem(keyFor(uid),JSON.stringify(value)); } catch { return false; }
    state=value; renderStamp=''; refresh(); return true;
  }
  function select(id) {
    tabFocus=id;
    if(!save({...state,active:id})) refresh();
  }


  function tile(label,icon,activate,cls='') {
    const button=btn('',activate,cls);
    const graphic=create('span','bb-foldericon');graphic.setAttribute('aria-hidden','true');
    paintIcon(graphic,icon);
    button.append(graphic,create('span','bb-folderlabel',label));
    return button;
  }

  let dragging=null;
  function clearDropMark() {
    for(const node of tabs.querySelectorAll('.bb-folderdrop-before,.bb-folderdrop-after'))
      node.classList.remove('bb-folderdrop-before','bb-folderdrop-after');
  }
  function clearDrag() {
    dragging?.node.classList.remove('bb-folderdrag');
    dragging=null;clearDropMark();
  }
  function bindDrag(button,id) {
    button.draggable=true;
    button.addEventListener('dragstart',event=>{
      if(!enabled || !uid || composer.account(window)!==uid || !event.dataTransfer){event.preventDefault();return;}
      clearDrag();dragging={id,owner:uid,node:button};
      event.dataTransfer.effectAllowed='move';
      event.dataTransfer.setData('text/plain','BetterBitrix');
      button.classList.add('bb-folderdrag');
    });
    button.addEventListener('dragend',clearDrag);
  }
  function dropTarget(event) {
    const node=event.target instanceof Element ? event.target.closest('button[data-folder-id]') : null;
    const id=node?.dataset.folderId;
    if(!enabled || !dragging || dragging.owner!==uid || !id || id===unreadID || id===dragging.id || !tabs.contains(node)) return null;
    const box=node.getBoundingClientRect();
    return {node,id,after:event.clientY>=box.top+box.height/2};
  }
  tabs.addEventListener('dragover',event=>{
    if(!dragging) return;
    const target=dropTarget(event);
    clearDropMark();
    if(!target) return;
    event.preventDefault();
    if(event.dataTransfer) event.dataTransfer.dropEffect='move';
    target.node.classList.add(target.after?'bb-folderdrop-after':'bb-folderdrop-before');
    const box=tabs.getBoundingClientRect();
    if(event.clientY>box.bottom-18) tabs.scrollTop+=8;
    if(event.clientY<box.top+18) tabs.scrollTop-=8;
  });
  tabs.addEventListener('dragleave',event=>{if(!tabs.contains(event.relatedTarget))clearDropMark();});
  tabs.addEventListener('drop',event=>{
    if(!dragging) return;
    event.preventDefault();
    const target=dropTarget(event);
    const from=dragging.id;
    clearDrag();
    if(!target) return;
    const folder=state.folders.find(f=>f.id===from);
    const folders=state.folders.filter(f=>f.id!==from);
    const index=folders.findIndex(f=>f.id===target.id);
    if(!folder||index<0) return;
    folders.splice(index+(target.after?1:0),0,folder);
    if(folders.some((f,i)=>f!==state.folders[i])) save({...state,folders});
  });

  function renderBar() {
    const stamp=JSON.stringify([state.active,state.folders.map(f=>[f.id,f.name,f.icon])]);
    if(stamp===renderStamp) return;
    const focused=tabs.contains(document.activeElement);
    clearDrag();renderStamp=stamp;tabs.replaceChildren();
    for(const f of [{id:'',name:'Все чаты'},{id:unreadID,name:'Непрочитанное',icon:'unread'},...state.folders]) {
      const button=tile(f.name,f.id?f.icon:'chats',()=>select(f.id));button.title=f.name;
      if(f.id){const badge=create('span','bb-foldercount');badge.hidden=true;badge.setAttribute('aria-hidden','true');button.querySelector('.bb-foldericon').append(badge);}
      button.dataset.folderId=f.id;
      button.setAttribute('aria-pressed',String(f.id===state.active));
      if(f.id && f.id!==unreadID) {bindDrag(button,f.id);button.addEventListener('contextmenu',event=>{event.preventDefault();openEditor(f.id);});}
      tabs.append(button);
      if((focused || tabFocus===f.id) && f.id===state.active) {if(focused) button.focus({preventScroll:true});button.scrollIntoView({block:'nearest',inline:'nearest'});}
    }
    more.hidden=!state.folders.length;
  }


  function syncUnread() {
    if(!uid || composer.account(window)!==uid) return null;
    const snapshot=unreadSnapshot(uid,state.folders,rows);
    const counts=snapshot.totals;
    [...tabs.children].forEach(button=>{
      const badge=button.querySelector('.bb-foldercount');
      if(!badge) return;
      const name=button.title;
      const count=counts.get(button.dataset.folderId)||0;
      const value=count>99?'99+':count?String(count):'';
      if(badge.textContent!==value) badge.textContent=value;
      badge.hidden=!count;
      const label=value ? name+', непрочитанных: '+value : name;
      if(button.getAttribute('aria-label')!==label) button.setAttribute('aria-label',label);
    });
    return snapshot;
  }

  function model() {
    const map=modelRows(uid);
    for(const row of rows) if(row.id && row.name) map.set(row.id,row.name.slice(0,160));
    // A chat just opened from native search may not be in the recent rows yet.
    const chatPane=root?.parentElement?.querySelector('.bx-im-messenger__content_container');
    const inputs=chatPane ? composer.composers(document).filter(node=>chatPane.contains(node)) : [];
    if(inputs.length===1) {
      const current=composer.context(window,inputs[0],false);
      const raw=current?.startsWith(uid+':') ? current.slice(uid.length+1) : '';
      const id=dialogId(raw.replace(/^room:/,'chat'));
      const heading=chatPane.querySelector('.bx-im-chat-header__title .bx-im-chat-title__text, .bx-im-chat-header__container .bx-im-chat-title__text');
      if(id && !map.has(id)) map.set(id,heading?.textContent?.trim().slice(0,160) || 'Открытый чат');
    }
    for(const [id,title] of map) available.set(id,title);
    return map;
  }

  async function openChat(id, owner, control) {
    if(composer.account(window)!==owner) return;
    const native=rows.find(entry=>entry.id===id);
    if(native) { native.row.click();return; }
    try {
      const BX=window.BX;
      const loaded=await BX?.Runtime?.loadExtension?.('im.public');
      if(composer.account(window)!==owner) return;
      const api=loaded?.Messenger;
      if(typeof api?.openChat==='function') { await api.openChat(id);return; }
      if(typeof BX?.IM?.openMessenger==='function'){BX.IM.openMessenger(id);return;}
    } catch { /* Do not navigate to a guessed URL. */ }
    if(control.isConnected) control.textContent='Открой этот чат через поиск Битрикса';
  }

  function applyRows(snapshot) {
    const smart=state.active===unreadID;
    if(smart && snapshot) for(const [id,title] of snapshot.titles) available.set(id,title);
    const folder=smart?{id:unreadID,chats:snapshot?.ids ?? []}:state.folders.find(f=>f.id===state.active);
    const members=folder ? new Set(folder.chats) : null;
    const searchPanel=root?.querySelector(search);
    const searching=searchPanel?.getClientRects().length>0;
    for(const row of rows) {
      const excluded=Boolean(uid && members && !searching && !members.has(row.id));
      row.surface.toggleAttribute(hidden,excluded);
    }
    bar.hidden=!uid || searching;
    const rendered=new Set(rows.map(r=>r.id).filter(Boolean));
    const missing=members && !searching ? folder.chats.filter(id=>!rendered.has(id)) : [];
    const stamp=JSON.stringify([uid,folder?.id,searching,folder?.chats.length,missing.map(id=>[id,available.get(id)])]);
    if(stamp!==extrasStamp) {
      extrasStamp=stamp;extras.replaceChildren();
      if(folder && !searching && !folder.chats.length) extras.append(create('p','',smart?'Нет непрочитанных сообщений.':'В папке пока нет чатов.'));
      if(folder && !searching && missing.length) {
        if(!rows.some(row=>members.has(row.id))) extras.append(create('p','','Чаты из папки'));
        for(const id of missing) {
          const owner=uid;
          const link=btn(available.get(id) || 'Чат '+id,()=>void openChat(id,owner,link));
          extras.append(link);
        }
      }
    }
    extras.hidden=!uid || searching || !extras.childElementCount;
  }

  function refresh() {
    pending=0;
    if(!enabled) {
      clearDrag();editor?.close();controller?.disconnect();controller=null;
      for(const row of rows) row.surface.removeAttribute(hidden);
      rows=[];list=null;root=null;bar.remove();extras.remove();
      return;
    }
    const activeList=document.querySelector(sidebar+' '+recent);
    const activeRoot=activeList?.closest(sidebar);
    const nextUser=composer.account(window);
    if(nextUser!==uid) {
      editor?.close();uid=nextUser;state=uid?load(uid):normalize(null);
      available.clear();renderStamp='';extrasStamp='';
    }
    if(activeList!==list || activeRoot!==root || (activeList && !bar.isConnected)) {
      controller?.disconnect();
      for(const row of rows) row.surface.removeAttribute(hidden);
      rows=[];bar.remove();extras.remove();list=activeList;root=activeRoot;
      if(!list || !root) return;
      root.before(bar);
      const target=list.querySelector('.bx-im-list-recent__scroll-container') ?? list;
      target.prepend(extras);
      controller=new MutationObserver(records=>{
        if(records.some(r=>!bar.contains(r.target)&&!extras.contains(r.target)&&!editor?.contains(r.target))) queue();
      });
      controller.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:[...domNames,'data-chat-id','data-im-chat-id','style','class','hidden']});
    }
    if(!list) return;
    rows=readRows(list);
    if(uid && (state.active || editor?.open)) model();
    renderBar();applyRows(syncUnread());
  }
  function queue(){if(!pending) pending=requestAnimationFrame(refresh);}
  function openEditor(id) {
    if(!uid || !list || editor?.open) return;
    const owner=uid;
    rows=readRows(list);
    const known=model();
    opener=document.activeElement;
    const modal=create('dialog','bb-folderbox');editor=modal;
    const title=create('h2','','Папки чатов');
    title.id='bb-folder-editor-heading';modal.setAttribute('aria-labelledby',title.id);
    const chooser=create('select');chooser.setAttribute('aria-label','Папка для редактирования');
    const folderName=create('input');folderName.maxLength=40;folderName.placeholder='Например, Работа';folderName.setAttribute('aria-label','Название папки');
    const filter=create('input');filter.type='search';filter.placeholder='Найти чат';filter.setAttribute('aria-label','Найти чат для папки');
    const pick=create('div','bb-folderpick');
    const count=create('p');count.setAttribute('aria-live','polite');
    const help=create('p','','Здесь видны недавние чаты. Если нужного нет, открой его через обычный поиск Битрикса и вернись сюда.');
    const feedback=create('p');feedback.setAttribute('role','status');
    let draft=new Set(), confirming=false,draftIcon='folder';

    const iconPicker=create('fieldset','bb-foldericons');
    iconPicker.append(create('legend','','Иконка папки'));
    const iconGrid=create('div','bb-foldericon-grid');iconPicker.append(iconGrid);
    function chooseIcon(value) {
      draftIcon=iconKey(value);
      for(const control of iconGrid.children) control.setAttribute('aria-pressed',String(control.dataset.iconChoice===draftIcon));
    }
    for(const [key,label] of Object.entries(iconLabels)) {
      const control=btn('',()=>chooseIcon(key));
      control.title=label;control.setAttribute('aria-label',label);control.dataset.iconChoice=key;
      paintIcon(control,key);iconGrid.append(control);
    }
    const actions=create('div','bb-folderline');
    const order=create('div','bb-folderline');
    function refreshOrder() {
      const index=state.folders.findIndex(f=>f.id===chooser.value);
      order.hidden=index<0;
      left.disabled=index<=0; right.disabled=index<0||index>=state.folders.length-1;
    }
    function move(step) {
      const index=state.folders.findIndex(f=>f.id===chooser.value);
      const target=index+step;
      if(index<0||target<0||target>=state.folders.length) return;
      const folders=state.folders.slice();
      [folders[index],folders[target]]=[folders[target],folders[index]];
      if(save({...state,folders})){
        chooser.replaceChildren(new Option('Новая папка',''),...state.folders.map(f=>new Option(f.name,f.id,false,f.id===folders[target].id)));
        refreshOrder();
      } else feedback.textContent='Не удалось сохранить порядок папок.';
    }
    const left=btn('↑ Выше',()=>move(-1)),right=btn('↓ Ниже',()=>move(1));
    order.append(left,right);
    const cancel=btn('Закрыть',()=>modal.close());
    const apply=btn('Сохранить',()=>{
      if(owner!==uid || composer.account(window)!==owner) return;
      const name=cleanName(folderName.value);
      if(!name){feedback.textContent='Введи название папки.';folderName.focus();return;}
      if(!chooser.value && state.folders.length>=40){feedback.textContent='Можно создать не больше 40 папок.';return;}
      if(state.folders.some(f=>f.id!==chooser.value && cleanName(f.name).toLocaleLowerCase()===name.toLocaleLowerCase())){
        feedback.textContent='Папка с таким названием уже есть.';folderName.focus();return;
      }
      const folder={id:chooser.value || crypto.randomUUID(),name,icon:draftIcon,chats:[...draft]};
      const folders=chooser.value ? state.folders.map(f=>f.id===folder.id?folder:f) : [...state.folders,folder];
      if(save({folders,active:folder.id})) modal.close();else feedback.textContent='Не удалось сохранить папку в браузере.';
    },'bb-folderapply');
    const remove=btn('Удалить папку',()=>{
      if(!chooser.value || owner!==uid || composer.account(window)!==owner) return;
      if(!confirming){confirming=true;remove.textContent='Подтвердить удаление';feedback.textContent='Удалится только папка. Чаты останутся.';return;}
      const folders=state.folders.filter(f=>f.id!==chooser.value);
      if(save({folders,active:state.active===chooser.value?'':state.active})) modal.close();
    });
    function updateCount(){count.textContent='Выбрано чатов: '+draft.size;}
    function showItems() {
      const q=filter.value.trim().toLocaleLowerCase();
      const names=new Map(known);
      for(const value of draft) if(!names.has(value)) names.set(value,available.get(value)||'Чат '+value);
      const frag=document.createDocumentFragment();
      for(const [value,name] of names) {
        if(q && !name.toLocaleLowerCase().includes(q)) continue;
        const label=create('label');const box=create('input');box.type='checkbox';box.checked=draft.has(value);
        box.addEventListener('change',()=>{if(box.checked) draft.add(value);else draft.delete(value);updateCount();});
        label.append(box,document.createTextNode(name));frag.append(label);
      }
      if(!frag.childNodes.length) frag.append(create('p','',q?'Ничего не найдено':'Нет доступных чатов.'));
      pick.replaceChildren(frag);updateCount();
    }
    function edit(current) {
      const folder=state.folders.find(f=>f.id===current);
      draft=new Set(folder?.chats ?? []);chooseIcon(folder?.icon);
      folderName.value=folder?.name ?? '';chooser.value=folder?.id ?? '';
      filter.value='';feedback.textContent='';confirming=false;remove.textContent='Удалить папку';remove.hidden=!folder;
      showItems();refreshOrder();
    }
    chooser.add(new Option('Новая папка',''));
    for(const f of state.folders) chooser.add(new Option(f.name,f.id));
    chooser.onchange=()=>edit(chooser.value);filter.oninput=showItems;
    actions.append(apply,remove,cancel);
    modal.append(title,chooser,folderName,iconPicker,filter,count,pick,help,feedback,order,actions);
    modal.addEventListener('close',()=>{modal.remove();editor=null;if(opener?.isConnected) opener.focus();});
    modal.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===folderName){event.preventDefault();apply.click();}});
    (root ?? document.body).append(modal);edit(id);modal.showModal();folderName.focus();
  }

  window.addEventListener(chatFoldersSettingEvent,event=>{
    enabled=event.detail!==false;refresh();
  });
  window.addEventListener('storage',event=>{
    if(event.key===PREFIX+chatFoldersEnabledKey || event.key===null) {
      enabled=read(chatFoldersEnabledKey)!==false;refresh();
    }
    if(uid && (event.key===keyFor(uid) || event.key===null)){
      const incoming=load(uid);state=normalize({...incoming,active:state.active});renderStamp='';queue();
    }
  });
  const shell=new MutationObserver(()=>{if(enabled&&!list?.isConnected) queue();});
  shell.observe(document.body,{childList:true,subtree:true});
  setInterval(()=>{
    if(!enabled||document.hidden) return;
    if(composer.account(window)!==uid) queue();
    else if(root?.isConnected) {
      const snapshot=syncUnread();
      if(state.active===unreadID) applyRows(snapshot);
    }
  },1200);
  refresh();
})();

