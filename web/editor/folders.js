
(() => {
  'use strict';
  const { composer } = editorModules;
  const sidebar = '.bx-im-messenger__list_container';
  const recent = '.bx-im-list-recent__container';
  const item = '.bx-im-list-recent-item__container';
  const wrap = '.bx-im-list-recent-item__wrap';
  const search = '.bx-im-chat-search__container';
  const hidden = 'data-bb-folder-excluded';
  const keyFor = id => 'betterbitrix:chat-folders:v1:' + id;
  const dialogId = input => {
    const value = typeof input === 'string' || typeof input === 'number' ? String(input) : '';
    return /^(?:(?:chat|sg|imol\|)?[1-9]\d{0,14}|imol\|[a-z0-9_][a-z0-9_|-]{0,80})$/i.test(value) ? value : '';
  };
  const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40);
  function normalize(saved) {
    const folders = [];
    for (const raw of Array.isArray(saved?.folders) ? saved.folders.slice(0,40) : []) {
      const name = cleanName(raw?.name);
      if (!name || !/^[a-z0-9-]{1,60}$/i.test(raw?.id ?? '') || folders.some(f => f.id === raw.id)) continue;
      folders.push({ id:raw.id, name, chats:[...new Set((Array.isArray(raw.chats) ? raw.chats.slice(0,1500) : []).map(dialogId).filter(Boolean))] });
    }
    return { folders, active:folders.some(f => f.id === saved?.active) ? saved.active : '' };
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


  function unreadCounts(uid, folders, rows) {
    const chatFor=chatGetters(uid)?.['chats/get'];
    const domCounts=new Map(), mutedInDom=new Set(), totals=new Map();
    for(const entry of rows) {
      if(!entry.id) continue;
      const badge=entry.row.querySelector('.bx-im-list-recent-item__counter_number');
      if(!badge) continue;
      if(badge.closest('.--muted') || entry.row.classList.contains('--muted')) {
        mutedInDom.add(entry.id);continue;
      }
      const text=badge.textContent.trim().replace(/\s/g,'');
      if(/^\d{1,9}\+?$/.test(text)) {
        const value=Math.min(100,Number.parseInt(text,10)+(text.endsWith('+')?1:0));
        domCounts.set(entry.id,Math.max(value,domCounts.get(entry.id)||0));
      }
    }
    const cached=new Map();
    function unread(id) {
      if(cached.has(id)) return cached.get(id);
      let value=0;
      if(!mutedInDom.has(id)) {
        let chat;
        try { if(typeof chatFor==='function') chat=chatFor(id,true); } catch { /* No matching native model. */ }
        const mute=chat?.muteList;
        const known=Array.isArray(mute) && mute.every(member=>/^[1-9]\d{0,14}$/.test(String(member)));
        const muted=known && mute.some(member=>String(member)===uid);
        if(!muted) {
          const counter=chat?.counter;
          if(known && Number.isSafeInteger(counter) && counter>=0) value=Math.min(100,counter);
          else value=domCounts.get(id)||0;
        }
      }
      cached.set(id,value);return value;
    }
    for(const folder of folders) totals.set(folder.id,Math.min(100,folder.chats.reduce((sum,id)=>sum+unread(id),0)));
    return totals;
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
    '.bb-folderbar{box-sizing:border-box;display:flex;align-items:center;gap:3px;padding:2px 6px 0;border-bottom:1px solid var(--bb-chat-border,#dde7ee);min-width:0;flex:0 0 auto;background:var(--bb-chat-panel,#fff)}',
    '.bb-foldertabs{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:thin;min-width:0;flex:1}',
    '.bb-folderbar button,.bb-folderbox button,.bb-folderextras button{font:inherit;color:inherit;background:transparent;border:0;border-radius:6px;cursor:pointer;padding:7px;white-space:nowrap}',
    '.bb-folderbar button:hover,.bb-folderbox button:hover,.bb-folderextras button:hover{background:var(--bb-chat-hover,#eef4f9)}',
    '.bb-foldertabs button[aria-pressed=true]{color:var(--bb-chat-link,#126393);background:var(--bb-chat-raised,#e9f4fc);font-weight:700}',
    '.bb-foldertabs button{display:inline-flex;align-items:center;gap:5px;max-width:160px;min-width:0;flex:none}',
    '.bb-folderlabel{min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.bb-foldercount{display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:20px;background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 10px/1 Arial,sans-serif;flex:none}',
    '.bb-foldercount[hidden]{display:none!important}',
    '.bb-folderbar button:focus-visible,.bb-folderbox button:focus-visible,.bb-folderextras button:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
    '.bb-foldermini{display:none;font:inherit;color:inherit;background:var(--bb-chat-panel,#fff);border:0;min-width:0;width:100%}',
    '[data-betterbitrix-compact-chat-list] .bb-foldertabs{display:none}',
    '[data-betterbitrix-compact-chat-list] .bb-foldermini{display:block}',
    '[data-betterbitrix-compact-chat-list] .bb-folderbar{flex-wrap:wrap;padding:2px}',
    '[data-betterbitrix-compact-chat-list] .bb-folderbar .bb-folderset{margin:auto}',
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

  let list=null, root=null, controller=null, uid=null, state=normalize(null);
  let rows=[], available=new Map(), renderStamp='', extrasStamp='', pending=0;
  let editor=null, opener=null, tabFocus='';
  const tabs=create('div','bb-foldertabs'); tabs.setAttribute('aria-label','Папки чатов');
  const mini=create('select','bb-foldermini'); mini.setAttribute('aria-label','Папка чатов');
  const bar=create('nav','bb-folderbar'); bar.setAttribute('aria-label','Папки BetterBitrix');
  const more=btn('⚙',()=>openEditor(state.active || state.folders[0]?.id || null),'bb-folderset');
  more.title='Управление папками';more.setAttribute('aria-label',more.title);
  const add=btn('+',()=>openEditor(null),'bb-folderadd');
  add.title='Создать папку';add.setAttribute('aria-label',add.title);
  bar.append(tabs,mini,add,more);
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
  mini.addEventListener('change',()=>select(mini.value));

  function renderBar() {
    const stamp=JSON.stringify([state.active,state.folders.map(f=>[f.id,f.name])]);
    if(stamp===renderStamp) return;
    const focused=tabs.contains(document.activeElement);
    renderStamp=stamp;tabs.replaceChildren();mini.replaceChildren();
    for(const f of [{id:'',name:'Все чаты'},...state.folders]) {
      const button=btn('',()=>select(f.id));button.title=f.name;
      button.append(create('span','bb-folderlabel',f.name));
      if(f.id){const badge=create('span','bb-foldercount');badge.hidden=true;badge.setAttribute('aria-hidden','true');button.append(badge);}
      button.dataset.folderId=f.id;
      button.setAttribute('aria-pressed',String(f.id===state.active));
      if(f.id) button.addEventListener('contextmenu',event=>{event.preventDefault();openEditor(f.id);});
      tabs.append(button);mini.add(new Option(f.name,f.id,false,f.id===state.active));
      if(focused && f.id===tabFocus) button.focus({preventScroll:true});
    }
    more.hidden=!state.folders.length;
  }


  function syncUnread() {
    if(!uid || !state.folders.length || composer.account(window)!==uid) return;
    const counts=unreadCounts(uid,state.folders,rows);
    [...tabs.children].forEach((button,index)=>{
      const badge=button.querySelector('.bb-foldercount');
      if(!badge) return;
      const name=button.title;
      const count=counts.get(button.dataset.folderId)||0;
      const value=count>99?'99+':count?String(count):'';
      if(badge.textContent!==value) badge.textContent=value;
      badge.hidden=!count;
      const label=value ? name+', непрочитанных: '+value : name;
      if(button.getAttribute('aria-label')!==label) button.setAttribute('aria-label',label);
      const option=mini.options[index];
      const optionLabel=value ? name+' ('+value+')' : name;
      if(option && option.text!==optionLabel) option.text=optionLabel;
    });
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

  function applyRows() {
    const folder=state.folders.find(f=>f.id===state.active);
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
      if(folder && !searching && !folder.chats.length) extras.append(create('p','','В папке пока нет чатов.'));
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
      const header=root.querySelector('.bx-im-list-container-recent__header_container');
      if(header) header.after(bar);else root.prepend(bar);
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
    renderBar();applyRows();syncUnread();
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
    let draft=new Set(), confirming=false;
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
    const left=btn('← Левее',()=>move(-1)),right=btn('Правее →',()=>move(1));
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
      const folder={id:chooser.value || crypto.randomUUID(),name,chats:[...draft]};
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
      draft=new Set(folder?.chats ?? []);
      folderName.value=folder?.name ?? '';chooser.value=folder?.id ?? '';
      filter.value='';feedback.textContent='';confirming=false;remove.textContent='Удалить папку';remove.hidden=!folder;
      showItems();refreshOrder();
    }
    chooser.add(new Option('Новая папка',''));
    for(const f of state.folders) chooser.add(new Option(f.name,f.id));
    chooser.onchange=()=>edit(chooser.value);filter.oninput=showItems;
    actions.append(apply,remove,cancel);
    modal.append(title,chooser,folderName,filter,count,pick,help,feedback,order,actions);
    modal.addEventListener('close',()=>{modal.remove();editor=null;if(opener?.isConnected) opener.focus();});
    modal.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===folderName){event.preventDefault();apply.click();}});
    (root ?? document.body).append(modal);edit(id);modal.showModal();folderName.focus();
  }

  window.addEventListener('storage',event=>{
    if(uid && (event.key===keyFor(uid) || event.key===null)){
      const incoming=load(uid);state=normalize({...incoming,active:state.active});renderStamp='';queue();
    }
  });
  const shell=new MutationObserver(()=>{if(!list?.isConnected) queue();});
  shell.observe(document.body,{childList:true,subtree:true});
  setInterval(()=>{
    if(document.hidden) return;
    if(composer.account(window)!==uid) queue();
    else if(root?.isConnected && state.folders.length) syncUnread();
  },1200);
  refresh();
})();

