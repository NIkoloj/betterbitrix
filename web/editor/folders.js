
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
      // Native RecentItem's root carries :data-id="recentItem.dialogId".
      if(node.matches(wrap)) {
        const id=dialogId(node.getAttribute('data-id'));
        if(id)return id;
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
    return Array.from(list.querySelectorAll(item)).filter(row=>!row.closest('.bb-folderextras')).map(row => {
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
  function nativeStore(uid) {
    try {const core=window.BX?.Messenger?.v2?.Application?.Core;
      return String(core?.getUserId())===uid ? core.getStore() : null;
    } catch {return null;}
  }
  function modelRows(uid) {
    const result=new Map();
    try {
      const getters=chatGetters(uid);
      const rows=getters?.['recent/getRecentCollection'];
      const chatFor=getters?.['chats/get'];
      if(!Array.isArray(rows) || typeof chatFor!=='function') return result;
      const collection=nativeStore(uid)?.state?.chats?.collection;
      const all=[...rows];
      if(collection && typeof collection==='object') for(const [key,chat] of Object.entries(collection)) {
        const id=dialogId(chat?.dialogId ?? chat?.dialog_id ?? (/^chat\d+$/.test(key)?key:''));
        if(id)all.push({dialogId:id});
      }
      for(const row of all) {
        const id=dialogId(row?.dialogId);
        if(!id || result.has(id)) continue;
        const chat=chatFor(id,true);
        const title=chat?.name || chat?.title;
        if(typeof title==='string' && title.trim()) result.set(id,title.trim().slice(0,160));
      }
    } catch { /* Older Bitrix can still expose native visible rows. */ }
    return result;
  }



  // Read only via the portal's existing session. No storage of chat previews.
  function portalRead(owner,method,params) {
    return new Promise((resolve,reject)=>{
      if(!owner || composer.account(window)!==owner) {reject(Error('Account changed'));return;}
      const BX=window.BX, core=BX?.Messenger?.v2?.Application?.Core;
      const timer=setTimeout(()=>reject(Error('Timeout')),8000);
      const fail=()=>{clearTimeout(timer);reject(Error('Unavailable'));};
      const accept=response=>{
        clearTimeout(timer);
        try {
          if(composer.account(window)!==owner || !response || (typeof response.error==='function'?response.error():response.error)) throw Error();
          const data=typeof response.data==='function'?response.data():response;
          resolve(data?.result ?? data);
        } catch {fail();}
      };
      try {
        const client=String(core?.getUserId?.())===owner?core?.getRestClient?.():null;
        if(typeof client?.callMethod==='function') Promise.resolve(client.callMethod(method,params)).then(accept,fail);
        else if(typeof BX?.rest?.callMethod==='function') BX.rest.callMethod(method,params,accept);
        else fail();
      } catch {fail();}
    });
  }
  const shortText=(value,max=160)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
  function avatarURL(value) {
    if(typeof value==='object') value=value?.url;
    if(typeof value!=='string' || !value) return '';
    try {const url=new URL(value,location.origin);return url.origin===location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password?url.href:'';} catch{return '';}
  }
  function messagePreview(message) {
    if(!message || typeof message!=='object') return '';
    return shortText(message.text ?? message.message,200) || (message.file || message.files?.length || message.attach || message.params?.FILE_ID || message.params?.ATTACH?'Вложение':'');
  }
  const positiveId=(...values)=>values.map(Number).find(n=>Number.isSafeInteger(n)&&n>0&&n<Number.MAX_SAFE_INTEGER)||0;
  function nativeDetails(id) {
    const getters=chatGetters(uid);
    let chat=null,entry=null,user=null,message=null,last=0;
    try {
      chat=getters?.['chats/get']?.(id);
      if(/^\d+$/.test(id))user=getters?.['users/get']?.(Number(id));
      entry=getters?.['recent/get']?.(id) ?? (Array.isArray(getters?.['recent/getRecentCollection'])?getters['recent/getRecentCollection'].find(r=>dialogId(r?.dialogId)===id):null);
      last=positiveId(chat?.lastMessageId,chat?.last_message_id,entry?.messageId,entry?.message?.id);
      message=getters?.['recent/getMessage']?.(id) ?? entry?.message ?? (last?getters?.['messages/getById']?.(last):null);
      if(last && positiveId(message?.id)!==last)message=getters?.['messages/getById']?.(last)??message;
    } catch { /* Optional data varies by native version. */ }
    return {chat,entry,user,message,last};
  }
  function previewMessage(message) {
    if(!message || typeof message!=='object')return null;
    const date=new Date(message.date??message.dateCreate??'');
    return {id:positiveId(message.id),text:messagePreview(message),
      date:Number.isFinite(date.getTime())?date.toISOString():'',
      authorId:positiveId(message.authorId,message.author_id),
      isDeleted:message.isDeleted===true||message.params?.IS_DELETED==='Y',
      sending:message.sending===true,viewedByOthers:message.viewedByOthers===true};
  }
  function cachedDetails(id) {
    const {chat,entry,user,message,last}=nativeDetails(id);
    const remote=details.get(id) ?? {};
    const title=shortText(chat?.name || chat?.title || user?.name || entry?.title || remote.title || available.get(id));
    const avatar=avatarURL(chat?.avatar || user?.avatar || entry?.avatar || remote.avatar);
    const color=chat?.color || user?.color || entry?.avatar?.color || remote.color;
    const local=previewMessage(message);
    const p=local?.text||local?.isDeleted?local:remote.message??local;
    return {title,avatar,color:/^#[0-9a-f]{6}$/i.test(color??'')?color:'#557b98',
      preview:p?.text||'',message:p??null,
      last:positiveId(last,remote.last),native:Boolean(chat?.name||chat?.title),nativeRecent:Boolean(entry?.draft&&entry?.invitation&&message&&(local?.text||local?.isDeleted||!remote.message)&&(!last||positiveId(message.id)===last))};
  }
  async function hydrateMissing(id,owner) {
    if(!enabled || owner!==uid || composer.account(window)!==owner || hydrated.has(id)) return;
    hydrated.add(id);
    const existing=cachedDetails(id);
    let last=existing.last, expectedChatId=positiveId(nativeDetails(id).chat?.chatId);
    try {
      const chat=await portalRead(owner,'im.dialog.get',{DIALOG_ID:id});
      if(owner!==uid || composer.account(window)!==owner || !enabled)return;
      if(chat&&typeof chat==='object') {
        if(chat.dialog_id && dialogId(chat.dialog_id)!==id)return;
        const title=shortText(chat.name || chat.title);
        last=positiveId(chat.last_message_id,chat.lastMessageId,last);
        expectedChatId=positiveId(chat.id,chat.chat_id,expectedChatId);
        details.set(id,{...details.get(id),title:title||existing.title,avatar:avatarURL(chat.avatar)||existing.avatar,color:chat.color||existing.color,last});
        if(title)available.set(id,title);queue();
      }
    } catch { /* A missing metadata field must not prevent a permitted preview read. */ }
    if(!enabled||owner!==uid||composer.account(window)!==owner||existing.preview)return;
    try {
      // The portal may omit/zero last_message_id for a search-only chat.
      // Request the last page with a bounded limit even in that case.
      const params={DIALOG_ID:id,LIMIT:1};
      if(last)params.LAST_ID=last+1;
      const result=await portalRead(owner,'im.dialog.messages.get',params);
      if(owner!==uid || composer.account(window)!==owner || !enabled)return;
      if(expectedChatId && positiveId(result?.chat_id,result?.chatId) && positiveId(result?.chat_id,result?.chatId)!==expectedChatId)return;
      const source=result?.messages;
      const messages=(Array.isArray(source)?source:source&&typeof source==='object'?Object.values(source):[]).filter(m=>positiveId(m?.id)&&(!expectedChatId||!positiveId(m.chat_id,m.chatId)||positiveId(m.chat_id,m.chatId)===expectedChatId));
      const message=last?messages.find(m=>Number(m.id)===last):messages.reduce((a,m)=>!a||Number(m.id)>Number(a.id)?m:a,null);
      const preview=previewMessage(message);
      if(preview) {details.set(id,{...details.get(id),last:preview.id,message:preview});queue();}
    } catch { /* Portal permissions/version remain authoritative. */ }
  }
  function scheduleHydration(ids) {
    if(hydrationBusy || !uid || document.hidden)return;
    const id=ids.find(id=>!hydrated.has(id) && (!cachedDetails(id).title || !cachedDetails(id).preview));
    if(!id)return;
    hydrationBusy=true;const owner=uid;
    void hydrateMissing(id,owner).finally(()=>setTimeout(()=>{hydrationBusy=false;if(uid===owner && enabled)queue();},1000));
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
      // Use the same rule for the smart folder and its badge. If model mute
      // status is unavailable, only a native visible unmuted badge qualifies.
      const audible=muted ? 0 : known ? value : domCounts.get(id)||0;
      if(audible>0) {
        ids.push(id);
        const title=chat?.name || chat?.title;
        if(typeof title==='string' && title.trim()) titles.set(id,title.trim().slice(0,160));
      }
      notMuted.set(id,audible);total=Math.min(100,total+audible);
    }
    totals.set(unreadID,total);
    for(const folder of folders) totals.set(folder.id,Math.min(100,folder.chats.reduce((sum,id)=>sum+(notMuted.get(id)||0),0)));
    return {totals,ids,titles,notMuted};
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
    '.bb-foldericons{margin:0;padding:0;border:0;min-inline-size:0}',
    '.bb-foldericons legend{padding:0 0 7px;color:var(--bb-chat-muted,#485e70);font-size:12px;font-weight:600}',
    '.bb-foldericon-grid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:5px}',
    '.bb-folderbox .bb-foldericon-grid button{display:grid;place-items:center;height:35px;min-width:0;padding:0;border-radius:7px;border-color:transparent;background:var(--bb-chat-raised,#f1f5f9)}',
    '.bb-folderbox .bb-foldericon-grid button:hover{background:var(--bb-chat-hover,#e2eaf2)}',
    '.bb-folderbox .bb-foldericon-grid button[aria-pressed=true]{color:var(--bb-chat-link,#126393);background:var(--bb-chat-raised,#e9f4fc);border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor}',
    '.bb-folderbox .bb-foldericon-grid svg,.bb-foldernav-icon svg,.bb-folderpicker-avatar svg,.bb-folder-preview-icon svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',

    '.bb-foldercount{position:absolute;inset-block-start:-4px;inset-inline-start:17px;display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:20px;background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 10px/1 Arial,sans-serif;box-shadow:0 0 0 1px var(--bb-chat-bg,#f1f5f9)}',
    '.bb-foldercount[hidden],.bb-foldercontrols button[hidden]{display:none!important}',
    '.bb-folderbar button:focus-visible,.bb-folderbox button:focus-visible,.bb-folderextras button:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
    '.page__workarea-content > div:has(> .bx-im-messenger__container .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__container:has(.bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_container:has(> .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){display:flex!important}',
    '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list{flex:1 1 0%!important;inline-size:auto!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list :is(.bx-im-content-default-chat__container,.bx-im-content-chat__container,.bx-im-embedded-chat-start__container){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
    '.bb-folderextras{padding:9px 10px;color:var(--bb-chat-muted,#485e70);display:grid;gap:3px}',
    '.bb-folderextras button{text-align:start;overflow:hidden;text-overflow:ellipsis}',
    '.bb-folderextras .bb-folder-native-card{min-width:0;cursor:pointer}',
    '.bb-folderextras:has(.bb-folder-native-card){padding:0;gap:0}',
    '.bb-folder-native-card:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
    '.bb-folderextras .bb-folderchat{display:flex;align-items:center;width:100%;min-height:60px;gap:10px;padding:8px;box-sizing:border-box}',
    '.bb-folderchat-avatar{width:42px;height:42px;flex:0 0 42px;border-radius:50%;display:grid;place-items:center;overflow:hidden;color:#fff;font-weight:700;font-size:15px;position:relative}',
    '.bb-folderchat-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    '.bb-folderchat-copy{display:grid;gap:4px;flex:1;min-width:0}',
    '.bb-folderchat-title,.bb-folderchat-preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}',
    '.bb-folderchat-title{color:var(--bb-chat-text,#172f43);font-weight:600}',
    '.bb-folderchat-preview,.bb-folderchat-date{color:var(--bb-chat-muted,#485e70);font-size:12px}',
    '[data-betterbitrix-compact-chat-list] .bb-folderchat-date{display:none}',
    '.bb-folderchat-badge{background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 11px/1 Arial,sans-serif;border-radius:16px;padding:4px 6px}',
    '[data-betterbitrix-compact-chat-list] .bb-folderextras .bb-folderchat{padding:6px;justify-content:center;position:relative}',
    '[data-betterbitrix-compact-chat-list] .bb-folderchat-copy{display:none}',
    '[data-betterbitrix-compact-chat-list] .bb-folderchat-badge{position:absolute;inset:1px 2px auto auto}',
    '.bb-folderbox{--bb-fm-accent:var(--bb-chat-link,#165e85);--bb-fm-line:var(--bb-chat-border,#dce5ed);--bb-fm-surface:var(--bb-chat-panel,#fff);--bb-fm-muted:var(--bb-chat-muted,#485e70);box-sizing:border-box;width:min(890px,calc(100vw - 32px));height:min(740px,calc(100vh - 40px));max-width:none;max-height:none;padding:0;border:1px solid var(--bb-fm-line);border-radius:16px;background:var(--bb-fm-surface);box-shadow:0 24px 80px #0006;overflow:hidden;font:14px/1.35 Arial,sans-serif}',
    '.bb-folderbox[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}',
    '[data-betterbitrix-chat-theme="dark"] .bb-folderbox{color-scheme:dark}',
    '.bb-folderbox::backdrop{background:#10182085}',
    '.bb-folderbox *{box-sizing:border-box}',
    '.bb-folderbox h2,.bb-folderbox h3,.bb-folderbox p{margin:0}',
    '.bb-folderbox h2{font:700 20px/1.2 Arial,sans-serif;letter-spacing:-.3px}',
    '.bb-folderbox h3{font:700 15px/1.25 Arial,sans-serif}',
    '.bb-folderbox p{color:var(--bb-fm-muted)}',
    '.bb-folderbox button{border:1px solid var(--bb-fm-line);font-weight:600;border-radius:8px;min-height:34px;padding:7px 12px}',
    '.bb-folderbox [hidden]{display:none!important}.bb-folderbox button:disabled{opacity:.42;cursor:default}',
    '.bb-folderbox input:not([type=checkbox]){padding:10px 12px;border:1px solid var(--bb-fm-line);border-radius:8px;background:var(--bb-fm-surface);color:inherit;font:inherit;min-width:0;width:100%;height:40px}',
    '.bb-folderbox input::placeholder{color:var(--bb-fm-muted);opacity:.85}',
    '.bb-folderbox input:focus-visible{outline:2px solid var(--bb-fm-accent);outline-offset:1px}',
    '.bb-folderbox .bb-folderheader{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:17px 22px;border-bottom:1px solid var(--bb-fm-line)}',
    '.bb-folderheader p{font-size:12px;margin-top:3px}',
    '.bb-folderbox .bb-folderclose{width:36px;height:36px;font:400 25px/1 Arial,sans-serif;padding:0;border:0;color:var(--bb-fm-muted)}',
    '.bb-folderbody{display:grid;grid-template-columns:minmax(180px,235px) minmax(0,1fr);min-height:0;overflow:hidden}',
    '.bb-foldernav{display:flex;flex-direction:column;min-height:0;gap:10px;padding:15px 12px;background:var(--bb-chat-bg,#f3f6fa);border-right:1px solid var(--bb-fm-line)}',
    '.bb-foldernav h3{padding:2px 6px;font-size:12px;color:var(--bb-fm-muted)}',
    '.bb-foldernavlist{display:flex;flex:1;min-height:0;flex-direction:column;gap:4px;overflow:auto;scrollbar-width:thin;padding:2px}',
    '.bb-folderbox .bb-foldernavitem{width:100%;display:flex;align-items:center;gap:10px;text-align:left;border:1px solid transparent;padding:8px;min-height:48px;white-space:normal}',
    '.bb-folderbox .bb-foldernavitem[aria-pressed=true]{background:var(--bb-chat-raised,#e2edf7);color:var(--bb-chat-text,#172f43);border-color:var(--bb-fm-accent)}',
    '.bb-folderbox .bb-foldernavitem[aria-pressed=true] .bb-foldernav-icon{color:var(--bb-fm-accent)}',
    '.bb-foldernav-icon{width:28px;height:28px;display:grid;place-items:center;flex:none;color:var(--bb-fm-muted)}',
    '.bb-foldernav-copy{display:grid;min-width:0;gap:2px;flex:1}',
    '.bb-foldernav-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600}',
    '.bb-foldernav-copy small{color:var(--bb-fm-muted);font-size:11px;font-weight:400}',
    '.bb-folderbox .bb-foldernew{display:flex;align-items:center;justify-content:center;gap:8px;color:var(--bb-fm-accent);border:1px dashed var(--bb-fm-line);min-height:38px;flex:none;background:var(--bb-fm-surface)}',
    '.bb-foldernew[aria-pressed=true]{border-style:solid!important;box-shadow:inset 0 0 0 1px var(--bb-fm-accent)}',
    '.bb-foldernav .bb-folderorder{display:flex;gap:6px;flex:none}',
    '.bb-folderorder button{flex:1;padding:6px 5px}',
    '.bb-foldersystem{border-top:1px solid var(--bb-fm-line);padding:10px 6px 0;font-size:11px;color:var(--bb-fm-muted);line-height:1.45}',
    '.bb-foldersystem strong{display:block;color:var(--bb-chat-text,#172f43);font-size:12px;margin-bottom:3px}',
    '.bb-folderdetail{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden;padding:18px 22px 12px;gap:13px}',
    '.bb-folderdetail-header{display:flex;align-items:center;gap:12px}',
    '.bb-folderbox .bb-folder-preview-icon{display:flex;align-items:center;justify-content:center;gap:7px;min-width:66px;height:40px;padding:5px 10px;background:var(--bb-chat-raised,#e8f1f8);color:var(--bb-fm-accent);border-radius:8px;flex:none}',
    '.bb-folder-preview-icon::after{content:"";width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin-top:-3px}',
    '.bb-folder-preview-icon[aria-expanded=true]{border-color:var(--bb-fm-accent)!important}',
    '.bb-folder-preview-icon svg{width:25px;height:25px}',
    '.bb-folderdetail-header p{margin-top:3px;font-size:12px}',
    '.bb-folderidentity{display:grid;grid-template-columns:74px minmax(0,1fr);gap:10px;align-items:end}',
    '.bb-folderidentity > div{display:grid;gap:6px;min-width:0}',
    '.bb-folderidentity label{font-size:12px;color:var(--bb-fm-muted);font-weight:600}',
    '.bb-folderchat-section{display:flex;flex-direction:column;flex:1;min-height:0;gap:7px}',
    '.bb-folderchat-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}',
    '.bb-folderchat-heading > span.bb-folderchosen{margin-left:auto}',
    '.bb-folderchat-heading .bb-folderchosen{font-size:12px;color:var(--bb-fm-accent);font-weight:600;white-space:nowrap}',
    '.bb-folderbox .bb-folderchosen[aria-pressed=true]{background:var(--bb-chat-raised,#e8f1f8);border-color:var(--bb-fm-accent)}',
    '.bb-foldersearch{position:relative;display:flex;align-items:center}',
    '.bb-foldersearch svg{position:absolute;left:11px;width:18px;height:18px;stroke:var(--bb-fm-muted);fill:none;stroke-width:1.8;pointer-events:none}',
    '.bb-folderbox .bb-foldersearch input{padding-left:36px}',
    '.bb-folderresults{flex:1;min-height:0;border:1px solid var(--bb-fm-line);border-radius:10px;overflow:hidden;background:var(--bb-fm-surface)}',
    '.bb-folderpick{overflow:auto;height:100%;padding:4px;scrollbar-width:thin}',
    '.bb-folderpick label{display:flex;align-items:center;gap:10px;padding:7px 9px;min-height:43px;border-radius:7px;cursor:pointer;margin:1px 0;overflow-wrap:anywhere}',
    '.bb-folderpick label:hover{background:var(--bb-chat-hover,#edf2f7)}',
    '.bb-folderpick label:has(input:checked){background:var(--bb-chat-raised,#e9f2f9)}',
    '.bb-folderpick label:has(input:checked)+label:not(:has(input:checked)){border-top:1px solid var(--bb-fm-line);margin-top:6px}',
    '.bb-folderpick label:focus-within{outline:2px solid var(--bb-fm-accent);outline-offset:-2px}',
    '.bb-folderpick input{flex:none;width:17px;height:17px;margin:0;accent-color:var(--bb-alt-action,#2177a4);cursor:pointer}',
    '.bb-folderpicker-avatar{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:50%;width:30px;height:30px;flex:none;color:var(--bb-fm-accent);background:var(--bb-chat-raised,#dceaf5)}',
    '.bb-folderpicker-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    '.bb-folderpick p{padding:15px 10px;text-align:center}',
    '.bb-folderhelp{min-height:16px;font-size:11px;color:var(--bb-fm-muted)}',
    '.bb-folderbox .bb-folderfooter{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid var(--bb-fm-line);background:var(--bb-fm-surface)}',
    '.bb-folderfooter .bb-folderfeedback{flex:1 0 100%;font-size:12px;color:var(--bb-fm-muted)}',
    '.bb-folderfooter .bb-folderfeedback:empty{display:none}',
    '.bb-folderfooter .bb-folderguard{display:flex;flex:1 0 100%;gap:8px;align-items:center;flex-wrap:wrap}',
    '.bb-folderguard p{flex:1;font-size:12px}',
    '.bb-folderfooter .bb-folder-spacer{flex:1}',
    '.bb-folderbox button.bb-folderapply{background:var(--bb-alt-action,#2177a4);color:var(--bb-alt-ink,#fff);border-color:transparent;min-width:112px}',
    '.bb-folderbox button.bb-folderapply:hover{background:var(--bb-alt-action-hover,#17648d)}',
    '.bb-folderbox .bb-folderremove{color:#b43e42;border-color:transparent}',
    '[data-betterbitrix-chat-theme="dark"] .bb-folderbox .bb-folderremove{color:#ffaaa8}',
    '.bb-folder-native-results{height:100%;min-height:0;overflow:hidden}',
    '.bb-folder-native-results[hidden],.bb-folderpick[hidden]{display:none!important}',
    '.bb-folder-native-results > .bx-im-scroll-with-gradient__container{height:100%;max-height:100%}',
    '.bb-folder-native-results .bx-im-chat-search__container{height:auto;min-height:0}',
    '.bb-folder-native-results .bx-im-search-item__container{min-height:48px}',
    '@media(max-height:650px){.bb-folderbox{height:calc(100vh - 20px)}.bb-folderdetail{padding:12px 16px;gap:8px}.bb-folderheader{padding:12px 18px!important}.bb-foldericon-grid{gap:3px}.bb-folderbox .bb-foldericon-grid button{height:30px}.bb-folderfooter{padding:9px 16px!important}}',
    '@media(max-width:720px){.bb-folderbody{grid-template-columns:165px minmax(0,1fr)}.bb-folderdetail{padding-inline:12px}.bb-foldernav{padding-inline:7px}.bb-foldericon-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}',
    '.bb-folderbar[hidden],.bb-folderextras[hidden]{display:none!important}'
  ].join('\n');
  (document.head ?? document.documentElement).append(style);

  let enabled=read(chatFoldersEnabledKey)!==false;
  let list=null, root=null, controller=null, uid=null, state=normalize(null);
  let rows=[], available=new Map(), details=new Map(), hydrated=new Set(), hydrationBusy=false, renderStamp='', extrasStamp='', pending=0;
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
  const extraApps=new Map();
  function clearExtras(){for(const app of extraApps.values()){try{app.unmount();}catch{}}extraApps.clear();extras.replaceChildren();extrasStamp='';}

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

  function currentChat() {
    const sidebarRoot=root ?? document.querySelector(sidebar);
    const chatPane=sidebarRoot?.parentElement?.querySelector('.bx-im-messenger__content_container');
    const inputs=chatPane ? composer.composers(document).filter(node=>chatPane.contains(node)) : [];
    const header=chatPane?.querySelector('.bx-im-chat-header__container,.bx-im-chat-header__title');
    const contextNode=inputs.length===1?inputs[0]:header;
    if(!contextNode || !uid)return null;
    const current=composer.context(window,contextNode,false);
    const raw=current?.startsWith(uid+':')?current.slice(uid.length+1):'';
    let id=dialogId(raw.replace(/^room:/,'chat'));
    if(!id)return null;
    if(raw.startsWith('room:')) {
      // Prefer the model's canonical dialog ID (a private chat can have a room ID too).
      try {
        const chat=chatGetters(uid)?.['chats/get']?.(id,true);
        const canonical=dialogId(chat?.dialogId ?? chat?.dialog_id);
        if(canonical)id=canonical;
        else if(!chat || !['chat','channel','openChannel','group','open','sonetGroup','crm'].includes(chat.type))return null;
      }catch{return null;}
    }
    const heading=chatPane.querySelector('.bx-im-chat-header__title .bx-im-chat-title__text, .bx-im-chat-header__container .bx-im-chat-title__text');
    const title=shortText(heading?.getAttribute('title')||heading?.textContent||cachedDetails(id).title);
    return {id,title:title||'Чат '+id};
  }
  function model() {
    const map=modelRows(uid);
    for(const row of rows) if(row.id && row.name) map.set(row.id,row.name.slice(0,160));
    const current=currentChat();
    if(current && !map.has(current.id))map.set(current.id,current.title);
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

  // RecentItem is the exact native component used by RecentList. Keep its
  // template and all child components; supply local data only for dialogs
  // not in the native recent model, without inserting fake store records.
  function mountNativeCard(id,card,owner,host,fallback) {
    const BX=window.BX,native=BX?.Messenger?.v2?.Component?.List?.RecentItem;
    const Vue=BX?.Vue3?.BitrixVue,store=nativeStore(owner);
    if(!card.native || !native?.components?.MessageText || !native.components.MessageStatus || typeof Vue?.createApp!=='function'||!store)return false;
    const {entry,message,last}=nativeDetails(id);
    const actual=card.nativeRecent && entry && message;
    const itemData=actual?entry:{dialogId:id,messageId:card.message?.id||last||0,draft:{text:'',date:null},invitation:{isActive:false},pinned:false,unread:false,liked:false};
    const msg=card.message;
    const localMessage={id:msg?.id||0,text:msg?.text||'',authorId:msg?.authorId||0,isDeleted:Boolean(msg?.isDeleted),sending:Boolean(msg?.sending),viewedByOthers:Boolean(msg?.viewedByOthers)};
    const localDate=msg?.date?new Date(msg.date):null;
    const adaptChild=(component,computed)=>({...component,computed:{...component.computed,...computed}});
    const recentComponent=actual?native:{
      ...native,name:'BetterBitrixFolderRecentItem',
      components:{...native.components,
        MessageStatus:adaptChild(native.components.MessageStatus,{message:()=>localMessage}),
        MessageText:adaptChild(native.components.MessageText,{
          message:()=>localMessage,
          messageText(){
            if(!this.showLastMessage)return this.hiddenMessageText;
            if(localMessage.isDeleted)return this.loc('IM_LIST_RECENT_DELETED_MESSAGE');
            if(!localMessage.text)return this.hiddenMessageText;
            try{return BX.Messenger.v2.Lib.Parser.purifyText(localMessage.text)||this.hiddenMessageText;}catch{return localMessage.text;}
          }
        })
      },
      computed:{...native.computed,message:()=>localMessage,itemDate:()=>localDate,
        formattedDate(){return localDate?this.formatDate(localDate):'';}}
    };
    let app;
    const recover=()=>queueMicrotask(()=>{
      if(extraApps.get(host)!==app)return;
      extraApps.delete(host);try{app.unmount();}catch{}
      if(host.isConnected&&uid===owner)host.replaceWith(fallback);
    });
    try {
      app=Vue.createApp({name:'BetterBitrixFolderRecentHost',components:{FolderRecentItem:recentComponent},
        data:()=>({entry:itemData}),template:'<FolderRecentItem :item="entry" />'});
      app.config.unwrapInjectedRef=true;app.config.errorHandler=recover;
      extraApps.set(host,app);app.use(store).mount(host);
      if(!host.querySelector(item)){extraApps.delete(host);try{app.unmount();}catch{}return false;}
      host.addEventListener('click',()=>void openChat(id,owner,host));
      host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void openChat(id,owner,host);}});
      return true;
    } catch {extraApps.delete(host);try{app?.unmount();}catch{}return false;}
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
    const cards=missing.map(id=>[id,cachedDetails(id),snapshot?.notMuted?.get(id)||0]);
    const stamp=JSON.stringify([uid,folder?.id,searching,folder?.chats.length,cards]);
    if(stamp!==extrasStamp) {
      clearExtras();extrasStamp=stamp;
      if(folder && !searching && !folder.chats.length) extras.append(create('p','',smart?'Нет непрочитанных сообщений.':'В папке пока нет чатов.'));
      if(folder && !searching && missing.length) {
        for(const [id,card,count] of cards) {
          const owner=uid,title=card.title || 'Чат '+id;
          const link=btn('',()=>void openChat(id,owner,link),'bb-folderchat');
          link.title=title;link.dataset.dialogId=id;link.setAttribute('aria-label',title);
          const avatar=create('span','bb-folderchat-avatar',title.slice(0,2).toLocaleUpperCase());
          avatar.style.backgroundColor=card.color;
          if(card.avatar) {
            const img=create('img');img.alt='';img.src=card.avatar;avatar.append(img);
            img.addEventListener('error',()=>img.remove(),{once:true});
          }
          const copy=create('span','bb-folderchat-copy');
          copy.append(create('span','bb-folderchat-title',title));
          if(card.preview)copy.append(create('span','bb-folderchat-preview',card.preview));
          link.append(avatar,copy);
          if(card.message?.date) {
            const date=new Date(card.message.date);
            if(Number.isFinite(date.getTime())) {
              const time=create('span','bb-folderchat-date',new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(date));
              time.title=date.toLocaleString();link.append(time);
            }
          }
          if(count)link.append(create('span','bb-folderchat-badge',count>99?'99+':String(count)));
          const host=create('div','bb-folder-native-card');
          host.dataset.dialogId=id;host.tabIndex=0;host.setAttribute('role','button');host.setAttribute('aria-label',title);
          extras.append(host);
          if(!mountNativeCard(id,card,owner,host,link))host.replaceWith(link);
        }
      }
    }
    extras.hidden=!uid || searching || !extras.childElementCount;
    if(!searching && members) scheduleHydration(missing);
  }

  function refresh() {
    pending=0;
    if(!enabled) {
      clearDrag();editor?.close();controller?.disconnect();controller=null;
      for(const row of rows) row.surface.removeAttribute(hidden);
      rows=[];list=null;root=null;bar.remove();clearExtras();extras.remove();
      return;
    }
    const activeList=document.querySelector(sidebar+' '+recent);
    const activeRoot=activeList?.closest(sidebar);
    const nextUser=composer.account(window);
    if(nextUser!==uid) {
      editor?.close();uid=nextUser;state=uid?load(uid):normalize(null);
      available.clear();details.clear();hydrated.clear();renderStamp='';clearExtras();
    }
    if(activeList!==list || activeRoot!==root || (activeList && !bar.isConnected)) {
      controller?.disconnect();
      for(const row of rows) row.surface.removeAttribute(hidden);
      rows=[];bar.remove();clearExtras();extras.remove();list=activeList;root=activeRoot;
      if(!list || !root) return;
      root.before(bar);
      const target=list.querySelector('.bx-im-list-recent__scroll-container') ?? list;
      target.prepend(extras);
      controller=new MutationObserver(records=>{
        if(records.some(r=>!bar.contains(r.target)&&!extras.contains(r.target)&&!editor?.contains(r.target))) queue();
      });
      controller.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:[...domNames,'data-id','data-chat-id','data-im-chat-id','style','class','hidden']});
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
    const chooser=create('select');chooser.hidden=true;chooser.tabIndex=-1;chooser.setAttribute('aria-hidden','true');
    const folderName=create('input');folderName.maxLength=40;folderName.placeholder='Например, Работа';folderName.setAttribute('aria-label','Название папки');
    const filter=create('input');filter.type='search';filter.placeholder='Найти чат';filter.setAttribute('aria-label','Найти чат для папки');
    const pick=create('div','bb-folderpick');
    const count=create('span','bb-folderchosen');count.setAttribute('aria-live','polite');
    const help=create('p','bb-folderhelp','Введи название чата или сотрудника.');
    const nativeHost=create('div','bb-folder-native-results');nativeHost.hidden=true;
    const feedback=create('p','bb-folderfeedback');feedback.setAttribute('role','status');
    let draft=new Set(), confirming=false,draftIcon='folder',selectedOnly=false,lastPicked='';
    let nativeApp=null,nativeVm=null,nativeLoading=false,nativeEpoch=0,nativeFailed=false;


    const previewIcon=btn('',()=>toggleIcons(iconPicker.hidden),'bb-folder-preview-icon');
    previewIcon.setAttribute('aria-label','Выбрать иконку папки');previewIcon.setAttribute('aria-expanded','false');
    previewIcon.setAttribute('aria-controls','bb-folder-icon-picker');
    const detailTitle=create('h3','','Новая папка');
    const detailHint=create('p','','Название, иконка и чаты в одной папке.');
    const folderNav=create('div','bb-foldernavlist');
    const createFolder=btn('+  Новая папка',()=>requestEdit(''),'bb-foldernew');
    const selectedToggle=btn('Только выбранные',()=>{
      if(filter.value.trim())return;
      selectedOnly=!selectedOnly;showItems();
    },'bb-folderchosen');selectedToggle.setAttribute('aria-pressed','false');
    const iconPicker=create('fieldset','bb-foldericons');iconPicker.id='bb-folder-icon-picker';iconPicker.hidden=true;
    function toggleIcons(open){iconPicker.hidden=!open;previewIcon.setAttribute('aria-expanded',String(open));}
    iconPicker.append(create('legend','','Иконка папки'));
    const iconGrid=create('div','bb-foldericon-grid');iconPicker.append(iconGrid);
    function chooseIcon(value) {
      draftIcon=iconKey(value);paintIcon(previewIcon,draftIcon);
      for(const control of iconGrid.children) control.setAttribute('aria-pressed',String(control.dataset.iconChoice===draftIcon));
    }
    for(const [key,label] of Object.entries(iconLabels)) {
      const control=btn('',()=>{chooseIcon(key);toggleIcons(false);previewIcon.focus();});
      control.title=label;control.setAttribute('aria-label',label);control.dataset.iconChoice=key;
      paintIcon(control,key);iconGrid.append(control);
    }
    const actions=create('footer','bb-folderfooter');
    const order=create('div','bb-folderorder');
    const countLabel=n=>n+' '+(n%100>=11&&n%100<=14?'чатов':n%10===1?'чат':n%10>=2&&n%10<=4?'чата':'чатов');
    function renderFolderNav(){
      folderNav.replaceChildren(...state.folders.map(f=>{
        const row=btn('',()=>requestEdit(f.id),'bb-foldernavitem');
        row.dataset.folderTarget=f.id;row.title=f.name;row.setAttribute('aria-pressed',String(f.id===chooser.value));
        const icon=create('span','bb-foldernav-icon');paintIcon(icon,f.icon);
        const copy=create('span','bb-foldernav-copy');copy.append(create('strong','',f.name),create('small','',countLabel(f.chats.length)));
        row.append(icon,copy);return row;
      }));
      createFolder.setAttribute('aria-pressed',String(!chooser.value));
      if(!state.folders.length)folderNav.append(create('p','bb-folderhelp','Создай первую папку для важных чатов.'));
    }
    const guard=create('div','bb-folderguard');guard.hidden=true;
    const guardText=create('p','','Есть несохранённые изменения.');
    let pendingAction=null;
    const discard=btn('Не сохранять',()=>{const action=pendingAction;clearGuard();action?.();});
    const stay=btn('Остаться',()=>clearGuard());
    guard.append(guardText,discard,stay);
    function clearGuard(){pendingAction=null;guard.hidden=true;}
    function dirty(){
      const saved=state.folders.find(f=>f.id===chooser.value);
      return cleanName(folderName.value)!==(saved?.name??'')||draftIcon!==iconKey(saved?.icon)||
        draft.size!==(saved?.chats.length??0)||[...draft].some(id=>!saved?.chats.includes(id));
    }
    function guardAction(action){
      if(!dirty()){clearGuard();action();return;}
      pendingAction=action;guard.hidden=false;discard.focus();
    }
    function requestEdit(next){if(next!==chooser.value)guardAction(()=>edit(next));}
    function requestClose(){guardAction(()=>modal.close());}

    function refreshOrder() {
      const index=state.folders.findIndex(f=>f.id===chooser.value);
      order.hidden=index<0;renderFolderNav();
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
    const cancel=btn('Закрыть',requestClose);
    const close=btn('×',requestClose,'bb-folderclose');close.setAttribute('aria-label','Закрыть окно');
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
    },'bb-folderremove');
    function updateCount(){count.textContent='Выбрано: '+draft.size;selectedToggle.setAttribute('aria-pressed',String(selectedOnly));selectedToggle.disabled=Boolean(filter.value.trim());if(nativeVm) nativeVm.selection=[...draft];}
    function showItems() {
      const q=filter.value.trim().toLocaleLowerCase();
      const names=new Map(known);
      for(const value of draft) if(!names.has(value)) names.set(value,available.get(value)||'Чат '+value);
      const frag=document.createDocumentFragment();
      const ordered=[...names].map(([value,name],index)=>({value,name,index}))
        .sort((a,b)=>Number(draft.has(b.value))-Number(draft.has(a.value))||Number(b.value===lastPicked)-Number(a.value===lastPicked)||a.index-b.index);
      for(const {value,name,index} of ordered) {
        if(q && !name.toLocaleLowerCase().includes(q)) continue;
        if(!q&&selectedOnly&&!draft.has(value))continue;
        const label=create('label');label.dataset.folderOrder=String(index);label.dataset.folderChatId=value;
        const box=create('input');box.type='checkbox';box.checked=draft.has(value);
        box.addEventListener('change',()=>{
          if(box.checked) draft.add(value);else {draft.delete(value);if(lastPicked===value)lastPicked='';}
          if(selectedOnly&&!filter.value.trim()){const focused=document.activeElement===box;const index=[...pick.querySelectorAll('input')].indexOf(box);showItems();if(focused){const visible=pick.querySelectorAll('input');(visible[Math.min(index,visible.length-1)]??selectedToggle).focus({preventScroll:true});}return;}
          // Move only the changed row. Keep the existing checkbox, focus and filter.
          const compare=(a,b)=>Number(b.querySelector('input').checked)-Number(a.querySelector('input').checked)||
            Number(b.dataset.folderChatId===lastPicked)-Number(a.dataset.folderChatId===lastPicked)||Number(a.dataset.folderOrder)-Number(b.dataset.folderOrder);
          const others=[...pick.querySelectorAll('label[data-folder-order]')].filter(row=>row!==label);
          const next=others.find(row=>compare(label,row)<0)??null;
          const focused=document.activeElement===box;
          if(label.nextElementSibling!==next)pick.insertBefore(label,next);
          if(focused)box.focus({preventScroll:true});
          updateCount();
        });
        const avatar=create('span','bb-folderpicker-avatar');avatar.setAttribute('aria-hidden','true');
        paintIcon(avatar,/^\d+$/.test(value)?'person':'chats');
        const image=cachedDetails(value).avatar;
        if(image){const img=create('img');img.alt='';img.src=image;img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});avatar.append(img);}
        label.append(box,avatar,create('span','',name));frag.append(label);
      }
      if(!frag.childNodes.length) frag.append(create('p','',q?'Ничего не найдено':selectedOnly?'В папке пока нет выбранных чатов.':'Нет доступных чатов.'));
      pick.replaceChildren(frag);updateCount();
    }
    // The portal's registry exports ChatSearch, including its real SearchService,
    // native result rows, highlighting, dates, cache and server debounce. Mount an
    // isolated instance; never modify the live messenger or its search results.
    function stopNativeSearch() {
      ++nativeEpoch;nativeLoading=false;
      const app=nativeApp;nativeApp=null;nativeVm=null;
      try{app?.unmount();}catch{/* Already unmounted */}
      nativeHost.replaceChildren();nativeHost.hidden=true;nativeHost.removeAttribute('aria-busy');pick.hidden=false;
    }
    function nativeError() {
      stopNativeSearch();nativeFailed=true;
      help.textContent='Штатный поиск недоступен. Показаны известные чаты.';
      showItems();
    }
    function chooseNative(event) {
      if(!modal.open || editor!==modal || owner!==uid || composer.account(window)!==owner)return;
      const id=dialogId(event?.dialogId);
      if(!id)return;
      // This callback replaces the native open-chat action. Do not send,
      // join, open or update recent search history.
      event.nativeEvent?.stopPropagation?.();
      const modelTitle=cachedDetails(id).title;
      const title=modelTitle||known.get(id)||'Чат '+id;
      const added=!draft.has(id);
      if(added){draft.add(id);known.set(id,title);available.set(id,title);lastPicked=id;}
      else {draft.delete(id);if(lastPicked===id)lastPicked='';}
      // Selection is confirmed in the reliable local checkbox list, not in
      // the native results. Clear the query and close the isolated search.
      filter.value='';selectedOnly=false;
      stopNativeSearch();showItems();
      pick.scrollTop=0;
      help.textContent=added?'Чат добавлен в список. Нажми «Сохранить», чтобы применить.':'Чат убран из списка. Нажми «Сохранить», чтобы применить.';
      filter.focus({preventScroll:true});
    }
    async function showNativeSearch() {
      showItems();
      const query=filter.value.trim();
      if(!query) {
        pick.hidden=false;nativeHost.hidden=true;
        if(nativeVm)nativeVm.query='';
        help.textContent='Введи название чата или сотрудника.';
        return;
      }
      if(nativeFailed)return;
      if(nativeVm) {
        nativeVm.query=query;pick.hidden=true;nativeHost.hidden=false;
        return;
      }
      if(nativeLoading)return;
      nativeLoading=true;const epoch=++nativeEpoch;
      help.textContent='Подключаю штатный поиск…';
      try {
        const BX=window.BX;
        if(!BX?.Messenger?.v2?.Component?.ChatSearch && typeof BX?.Runtime?.loadExtension==='function') {
          await BX.Runtime.loadExtension('im.v2.component.search');
        }
        if(epoch!==nativeEpoch || !modal.open || editor!==modal || owner!==uid || composer.account(window)!==owner)return;
        const native=BX?.Messenger?.v2?.Component?.ChatSearch;
        const Vue=BX?.Vue3?.BitrixVue;
        const store=nativeStore(owner);
        if(!native?.components?.SearchItem || typeof native.methods?.onClickItem!=='function' || typeof native.template!=='string' || typeof Vue?.createApp!=='function' || !store)throw Error('Native ChatSearch unavailable');
        // Keep the native template and native SearchItem component. Only mark
        // selected items and order them before unselected ones.
        const template=native.template
          .replace('v-for="item in searchResult"','v-for="item in folderResults" :selected="folderSelection.includes(String(item.dialogId))"');
        if(template===native.template)throw Error('Unsupported native template');
        const adapted={
          ...native,name:'BetterBitrixFolderNativeSearch',template,
          props:{...native.props,folderSelection:{type:Array,default:()=>[]}},
          computed:{...native.computed,folderResults(){
            const selected=new Set(this.folderSelection);
            return [...this.searchResult].sort((a,b)=>Number(selected.has(String(b.dialogId)))-Number(selected.has(String(a.dialogId))));
          }},
          methods:{...native.methods,
            onClickItem:chooseNative,
            onOpenContextMenu(){},
            onKeyPressed(){},
            searchOnServer(query){
              if(epoch===nativeEpoch && filter.value.trim() && modal.open && editor===modal && owner===uid && composer.account(window)===owner)
                return native.methods.searchOnServer.call(this,query);
            },
          }
        };
        const app=Vue.createApp({
          name:'BetterBitrixFolderSearchHost',components:{FolderNativeSearch:adapted},
          data(){return {query:'',selection:[...draft]};},
          created(){nativeVm=this;},
          methods:{onLoading(value){
            if(!modal.open||editor!==modal||owner!==uid)return;
            nativeHost.setAttribute('aria-busy',String(Boolean(value)));
            if(filter.value.trim())help.textContent=value?'Поиск по Битриксу…':'Нажми на найденный чат, чтобы выбрать или убрать его.';
          }},
          template:'<FolderNativeSearch :query="query" :searchMode="false" :folderSelection="selection" @loading="onLoading" />'
        });
        nativeApp=app;
        app.config.unwrapInjectedRef=true;
        app.config.errorHandler=()=>{queueMicrotask(()=>{if(nativeApp===app)nativeError();});};
        app.use(store).mount(nativeHost);
        if(!nativeVm)throw Error('Native app did not mount');
        const latest=filter.value.trim();
        nativeHost.hidden=!latest;pick.hidden=Boolean(latest);nativeVm.query=latest;
        help.textContent='Нажми на найденный чат, чтобы выбрать или убрать его.';
      } catch {
        if(epoch===nativeEpoch && modal.open && editor===modal)nativeError();
      } finally {if(epoch===nativeEpoch)nativeLoading=false;}
    }
    function edit(current) {
      const folder=state.folders.find(f=>f.id===current);
      clearGuard();selectedOnly=false;lastPicked='';draft=new Set(folder?.chats ?? []);chooseIcon(folder?.icon);toggleIcons(false);
      detailTitle.textContent=folder?'Редактирование папки':'Новая папка';detailHint.textContent=folder?'Измени оформление или состав чатов.':'Название, иконка и чаты в одной папке.';
      folderName.value=folder?.name ?? '';chooser.value=folder?.id ?? '';
      stopNativeSearch();nativeFailed=false;filter.value='';help.textContent='Введи название чата или сотрудника.';feedback.textContent='';confirming=false;remove.textContent='Удалить папку';remove.hidden=!folder;
      showItems();refreshOrder();
    }
    chooser.add(new Option('Новая папка',''));
    for(const f of state.folders) chooser.add(new Option(f.name,f.id));
    chooser.onchange=()=>edit(chooser.value);filter.oninput=()=>void showNativeSearch();
    const header=create('header','bb-folderheader');
    const headerCopy=create('div');headerCopy.append(title,create('p','','Организуй рабочие чаты так, как удобно тебе.'));header.append(headerCopy,close);
    const body=create('div','bb-folderbody');
    const nav=create('aside','bb-foldernav');nav.setAttribute('aria-label','Управление папками');
    const system=create('div','bb-foldersystem');system.append(create('strong','','Системные папки'),document.createTextNode('Все чаты и Непрочитанное доступны всегда.'));
    nav.append(create('h3','','Мои папки'),createFolder,folderNav,order,system);
    const detail=create('div','bb-folderdetail');
    const detailHeader=create('div','bb-folderdetail-header'),detailCopy=create('div');detailCopy.append(detailTitle,detailHint);detailHeader.append(detailCopy);
    const identity=create('div','bb-folderidentity');const fieldLabel=create('label','','Название папки');
    folderName.id='bb-folder-name';fieldLabel.htmlFor=folderName.id;
    const iconField=create('div'),iconLabel=create('label','','Иконка');previewIcon.id='bb-folder-icon-select';iconLabel.htmlFor=previewIcon.id;iconField.append(iconLabel,previewIcon);
    const nameField=create('div');nameField.append(fieldLabel,folderName);identity.append(iconField,nameField);
    const chats=create('div','bb-folderchat-section'),chatHeading=create('div','bb-folderchat-heading');
    const chatHeadingTitle=create('h3','','Чаты в папке');chatHeading.append(chatHeadingTitle,count,selectedToggle);
    const searchField=create('div','bb-foldersearch');searchField.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m16 16 5 5"/></svg>';searchField.append(filter);
    const results=create('div','bb-folderresults');results.append(pick,nativeHost);
    chats.append(chatHeading,searchField,results,help);
    detail.append(detailHeader,identity,iconPicker,chats);body.append(nav,detail);
    actions.append(feedback,guard,remove,create('span','bb-folder-spacer'),cancel,apply);
    modal.append(header,chooser,body,actions);
    modal.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
    modal.addEventListener('close',()=>{stopNativeSearch();modal.remove();if(editor===modal)editor=null;if(opener?.isConnected) opener.focus();});
    modal.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===folderName){event.preventDefault();apply.click();}});
    document.body.append(modal);edit(id);modal.showModal();folderName.focus();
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
      if(state.active) applyRows(snapshot);
    }
  },1200);
  refresh();
})();

