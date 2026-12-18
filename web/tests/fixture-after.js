'use strict';

(async () => {
  const result = document.querySelector('#result');
  const dialogHost = await new Promise(resolve => {
    let attempts = 0;
    const timer = setInterval(() => {
      const host = document.querySelector('[data-betterbitrix-editor="dialog"]');
      if (host || ++attempts > 250) { clearInterval(timer); resolve(host); }
    }, 15);
  });
  if (!dialogHost) { result.textContent = 'FAIL\nThe BetterBitrix userscript did not mount the editor.'; return; }
  const native = document.querySelector('section textarea');
  const root = dialogHost.shadowRoot;
  const modal = root.querySelector('dialog');
  const canvas = root.querySelector('[contenteditable=true]');
  const source = root.querySelector('.source');
  const preview = root.querySelector('.preview');
  const status = () => root.querySelector('footer [role=status]').textContent;
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=';
  const image = new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'capture.png', { type: 'image/png' });
  const pictureA = location.origin + '/a.png';
  const pictureB = location.origin + '/b.png';
  const cover = location.origin + '/cover.png';
  const uploadedDownload = '/disk/downloadFile/102/?&ncc=1&filename=Screenshot+2026-12-02+163135+%281%29.png';
  const clipboard = { image: null };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    async write(items) { clipboard.image = await items[0].getType('image/png'); }
  } });
  let inputs = 0;
  let sends = 0;
  const pass = [];
  native.addEventListener('input', () => inputs++);
  document.querySelector('#native-send').addEventListener('click', () => sends++);

  function check(condition, message, diagnostic = '') {
    if (!condition) throw Error(message + (diagnostic ? ' | ' + diagnostic : ''));
    pass.push(message);
  }
  function waitFor(fn, name) {
    return new Promise((resolve, reject) => {
      let attempts = 0;
      async function poll() {
        try {
          if (await fn()) resolve();
          else if (++attempts > 250) reject(Error('Timed out: ' + name + ' | ' + status()));
          else setTimeout(poll, 15);
        } catch (error) { reject(error); }
      }
      poll();
    });
  }

  async function checkFolders() {
    const sidebar=document.querySelector('#compact-test-list');
    const row1=sidebar.querySelector('#compact-test-row-1');
    const row2=sidebar.querySelector('#compact-test-row-2');
    const list=sidebar.querySelector('.bx-im-list-recent__container');
    const search=sidebar.querySelector('#compact-test-search');
    row1.setAttribute('data-dialog-id','713');
    row2.__vueParentComponent={props:{item:{dialogId:'chat724'}}};
    const bucket=row2.closest('.bx-im-list-recent-item__wrap').parentElement;
    const wrapped3=row2.closest('.bx-im-list-recent-item__wrap').cloneNode(true);
    const row3=wrapped3.querySelector('.bx-im-list-recent-item__container'); row3.id='folder-channel';
    row3.querySelector('.bx-im-list-recent-item__content_header').textContent='Канал';
    bucket.append(wrapped3);
    wrapped3.setAttribute('data-id','chat725');
    const priorMessage=BX.message;
    let user='72';
    BX.message=key=>key==='USER_ID'?user:priorMessage(key);
    const priorMessenger=BX.Messenger;
    const openLine={name:'Открытая линия',counter:3,muteList:[],avatar:'/a.png'};
    const priorRest=BX.rest.callMethod;
    const folderCalls=[];
    BX.rest.callMethod=(method,params,callback)=>{
      if(!['im.search.chat.list','im.search.user.list','im.dialog.get','im.dialog.messages.get'].includes(method))return priorRest(method,params,callback);
      folderCalls.push([method,params]);
      const data=method==='im.search.chat.list'?[{id:900,name:'Не в недавних',avatar:'/b.png'}]:method==='im.search.user.list'?{}:method==='im.dialog.get'&&params.DIALOG_ID==='chat900'?{name:'Не в недавних',dialog_id:'chat900',avatar:'/b.png',last_message_id:0}:method==='im.dialog.messages.get'&&params.DIALOG_ID==='chat900'?{messages:{871:{id:871,text:'Тест последнего сообщения',date:'2026-12-17T14:15:00Z',author_id:12}}}:null;
      callback({data:()=>data,error:()=>!data});
    };
    const nativeChats=new Map([['imol|734',openLine]]);
    const nativeStore={getters:{
      'recent/getRecentCollection':[{dialogId:'imol|734',message:{text:'Последнее сообщение линии'}}],
      'chats/get':id=>nativeChats.get(id)
    }};
    let nativeOpens=0,nativeMounts=0,nativeUnmounts=0,nativeQueries=[],cardMounts=0,cardUnmounts=0;
    const NativeRecentItem={name:'RecentItem',template:'<div class="bx-im-list-recent-item__wrap"><div class="bx-im-list-recent-item__container"></div></div>',components:{MessageText:{computed:{}},MessageStatus:{computed:{}}},computed:{}};
    // Contract of the portal's registry.bundle.js: native ChatSearch has query,
    // searchMode, SearchItem, results, and emits the result ID to onClickItem.
    const NativeChatSearch={
      name:'ChatSearch',components:{SearchItem:{}},props:{query:{type:String},searchMode:{type:Boolean}},
      computed:{},methods:{onClickItem(){nativeOpens++;},onOpenContextMenu(){nativeOpens++;},onKeyPressed(){nativeOpens++;}},
      template:'<div class="bx-im-chat-search__container"><SearchItem v-for="item in searchResult" :dialogId="item.dialogId" @clickItem="onClickItem"/></div>'
    };
    if(window.Vue?.createApp) {
      // Real Vue regression, using synthetic data and component that declines
      // attribute forwarding. No portal/account data or networking.
      NativeChatSearch.components.SearchItem={
        name:'SearchItem',inheritAttrs:false,props:{dialogId:String},emits:['clickItem','openContextMenu'],
        computed:{title(){return nativeChats.get(this.dialogId)?.name||this.dialogId;}},
        template:'<div class="bx-im-search-item__container" :data-fixture-id="dialogId" @click="$emit(\'clickItem\',{dialogId:dialogId,nativeEvent:$event})">{{title}}</div>'
      };
      NativeChatSearch.computed.searchResult=function(){
        const q=this.query;
        if(q==='Не в недавних'){
          nativeChats.set('chat900',{name:'Не в недавних',avatar:'/b.png'});nativeChats.set('chat901',{name:'Другой результат'});
          return [{dialogId:'chat901'},{dialogId:'chat900'}];
        }if(q==='Канал'){nativeChats.set('chat725',{name:'Канал'});return [{dialogId:'chat725'}];}
        return [];
      };
      NativeChatSearch.watch={query(value){nativeQueries.push(value);}};
      nativeStore.install=app=>{app.config.globalProperties.$store=nativeStore;};
    }
    const priorVue=BX.Vue3;
    BX.Vue3={BitrixVue:{createApp(config){
      if(config.components.FolderRecentItem){
        const component=config.components.FolderRecentItem;
        let host;
        return {config:{},use(value){if(value!==nativeStore)throw Error('wrong store');return this;},
          mount(target){host=target;cardMounts++;
            if(component.template!==NativeRecentItem.template)throw Error('not native recent template');
            const entry=config.data().entry,id=entry.dialogId;
            const wrap=document.createElement('div');wrap.className='bx-im-list-recent-item__wrap';wrap.dataset.id=id;
            const row=document.createElement('div');row.className='bx-im-list-recent-item__container';
            const title=document.createElement('span');title.className='bx-im-list-recent-item__content_header';title.textContent=nativeChats.get(id).name;
            const img=document.createElement('img');img.src=nativeChats.get(id).avatar||'/a.png';
            const preview=document.createElement('span');preview.className='bx-im-list-recent-item__message_text';
            const msg=component.components.MessageText.computed.message?.();
            preview.textContent=msg?.text||'';
            row.append(img,title,preview);wrap.append(row);host.append(wrap);return {};
          },unmount(){cardUnmounts++;host?.replaceChildren();}};
      }
      const adapted=config.components.FolderNativeSearch;
      if(window.Vue?.createApp){
        if(adapted.components.SearchItem!==NativeChatSearch.components.SearchItem || !adapted.template.includes('folderResults'))throw Error('wrong native component');
        const app=window.Vue.createApp(config),mount=app.mount.bind(app),unmount=app.unmount.bind(app);
        app.mount=target=>{nativeMounts++;return mount(target);};app.unmount=()=>{nativeUnmounts++;return unmount();};return app;
      }
      let host,vm,store;
      const app={config:{},use(value){store=value;return this;},mount(target){
        host=target;nativeMounts++;
        if(store!==nativeStore || adapted.components.SearchItem!==NativeChatSearch.components.SearchItem || !adapted.template.includes('folderResults'))throw Error('wrong native component');
        const state=config.data();
        function render(){
          if(!host)return;
          const q=state.query, items=q==='Не в недавних'?[{dialogId:'chat901'},{dialogId:'chat900'}]:q==='Канал'?[{dialogId:'chat725'}]:[];
          if(q==='Не в недавних'){
            nativeChats.set('chat900',{name:'Не в недавних',avatar:'/b.png'});
            nativeChats.set('chat901',{name:'Другой результат'});
          }else if(q==='Канал')nativeChats.set('chat725',{name:'Канал'});
          const context={folderSelection:state.selection,searchResult:items};
          const list=document.createElement('div');list.className='bx-im-chat-search__container';
          for(const row of adapted.computed.folderResults.call(context)){
            const node=document.createElement('div');node.className='bx-im-search-item__container';
            node.dataset.fixtureId=row.dialogId;
            node.textContent=nativeChats.get(row.dialogId)?.name||row.dialogId;
            node.classList.toggle('--selected',state.selection.includes(row.dialogId));
            node.addEventListener('click',event=>adapted.methods.onClickItem({dialogId:row.dialogId,nativeEvent:event}));
            list.append(node);
          }
          host.replaceChildren(list);
        }
        vm=new Proxy(state,{set(obj,key,value){obj[key]=value;if(key==='query')nativeQueries.push(value);render();return true;}});
        config.created.call(vm);render();return vm;
      },unmount(){nativeUnmounts++;host?.replaceChildren();host=null;}};
      return app;
    }}};
    BX.Messenger={v2:{Component:{ChatSearch:NativeChatSearch,List:{RecentItem:NativeRecentItem}},Application:{Core:{getUserId:()=>Number(user),getStore:()=>nativeStore}}}};
    const opened=[];
    const priorRuntime=BX.Runtime;
    BX.Runtime={loadExtension:async name=>({Messenger:{openChat:id=>opened.push([name,id])}})};
    const btn=(within,text)=>Array.from(within.querySelectorAll('button')).find(b=>(b.querySelector('.bb-folderlabel,.bb-folderchat-title')?.textContent ?? b.textContent)===text);
    const manager=()=>document.querySelector('.bb-folderbox[open]');
    const rail=()=>sidebar.previousElementSibling;
    const tabs=()=>rail()?.querySelector('.bb-foldertabs');
    const all=()=>btn(tabs(),'Все чаты');
    const smart=()=>btn(tabs(),'Непрочитанное');
    const first=()=>btn(tabs(),'Работа');
    const extra=()=>sidebar.querySelector('.bb-folderextras');
    const selectBox=(modal,name)=>Array.from(modal.querySelectorAll('.bb-folderpick label')).find(l=>l.textContent===name)?.querySelector('input');
    const visible=row=>getComputedStyle(row.closest('.bx-im-list-recent-item__wrap')).display!=='none';
    let rowsClicked=0;
    row1.addEventListener('click',()=>rowsClicked++);

    await waitFor(()=>all()&&rail().querySelector('.bb-folderadd'),'folder navigation');
    check(visible(row1)&&visible(row2)&&visible(row3),'All chats preserves native rows');
    const railRect=rail().getBoundingClientRect(), sidebarRect=sidebar.getBoundingClientRect();
    await waitFor(()=>{
      const calendar=document.querySelector('[data-betterbitrix-calendar]');
      if(!calendar) return false;
      const inset=parseFloat(calendar.style.getPropertyValue('--bb-calendar-start'));
      const css=getComputedStyle(calendar);
      return inset>0 && Math.abs(parseFloat(css.marginInlineStart)-Math.max(0,inset-24))<1 &&
        calendar.getBoundingClientRect().left>=0 && css.backgroundColor==='rgba(0, 0, 0, 0)' && css.borderLeftWidth==='0px';
    },'calendar sits further left with no tile or outline at rest');
    const portalMenu=document.querySelector('#native-portal-menu');
    check(getComputedStyle(portalMenu).display==='none' && portalMenu.getClientRects().length===0 &&
      railRect.width>0 && sidebarRect.width>0, 'hidden portal menu does not hide folders or native chat navigation');
    check(rail().matches('nav.bb-folderbar')&&railRect.width===70&&Math.abs(railRect.right-sidebarRect.left)<1&&
      Math.abs(railRect.height-sidebarRect.height)<1,'folder rail is a full-height sibling on the left of the native chat list');
    rail().querySelector('.bb-folderadd').click();
    let modal=manager();
    modal.querySelector('[aria-label="Название папки"]').value='Работа';
    const iconToggle=modal.querySelector('.bb-folder-preview-icon');
    check(modal.querySelector('.bb-foldericons').hidden,'icon palette stays folded to leave room for chat selection');
    iconToggle.click();
    check(!modal.querySelector('.bb-foldericons').hidden&&iconToggle.getAttribute('aria-expanded')==='true','clicking the icon shows the palette');
    const palette=modal.querySelector('.bb-foldericon-grid');
    check(palette.children.length===18,'editor exposes a fixed palette of 18 local icons');
    palette.querySelector('[data-icon-choice="work"]').click();
    check(palette.querySelector('[data-icon-choice="work"]').getAttribute('aria-pressed')==='true'&&modal.querySelector('.bb-foldericons').hidden,'choosing an icon closes the palette and retains selection');
    check(['Тестовый чат 1','Тестовый чат 2','Канал','Открытая линия'].every(name=>selectBox(modal,name)),
      'picker reads personal, native Vue group, production vnode channel and model-only open line');
    selectBox(modal,'Тестовый чат 1').click();
    selectBox(modal,'Канал').click();
    selectBox(modal,'Открытая линия').click();
    const isSelectedFirst=()=>{const checks=[...modal.querySelectorAll('.bb-folderpick input[type=checkbox]')].map(b=>b.checked);return checks.join(',')===checks.slice().sort((a,b)=>Number(b)-Number(a)).join(',');};
    check(isSelectedFirst(),'choosing a chat moves it to the selected group at the top');
    const boxRect=modal.getBoundingClientRect(),navRect=modal.querySelector('.bb-foldernav').getBoundingClientRect(),detailRect=modal.querySelector('.bb-folderdetail').getBoundingClientRect(),resultRect=modal.querySelector('.bb-folderresults').getBoundingClientRect(),footerRect=modal.querySelector('.bb-folderfooter').getBoundingClientRect();
    check(boxRect.width>650&&navRect.right<=detailRect.left+1&&resultRect.height>230&&resultRect.bottom<footerRect.top,'folder manager uses a spacious two-column layout with fixed actions');
    btn(modal,'Только выбранные').click();
    check(modal.querySelectorAll('.bb-folderpick input').length===3&&[...modal.querySelectorAll('.bb-folderpick input')].every(b=>b.checked),'selected-only view shows chosen chats');
    btn(modal,'Только выбранные').click();
    check(selectBox(modal,'Тестовый чат 2')&&!selectBox(modal,'Тестовый чат 2').checked,'switching view restores unselected chats without losing selection');

    selectBox(modal,'Тестовый чат 1').click();
    check(isSelectedFirst(),'unchecking moves the same chat below selected members');
    selectBox(modal,'Тестовый чат 1').click();
    const folderSearch=modal.querySelector('[aria-label="Найти чат для папки"]');
    folderSearch.value='Канал';folderSearch.dispatchEvent(new Event('input',{bubbles:true}));
    check(selectBox(modal,'Канал')&&!selectBox(modal,'Тестовый чат 1'),'local filter is exact and stable');
    const nativeHost=modal.querySelector('.bb-folder-native-results');
    const searchRow=id=>nativeHost.querySelector('[data-fixture-id="'+id+'"]');
    await waitFor(()=>!nativeHost.hidden&&searchRow('chat725'),'query opens native search inside folder editor');
    folderSearch.value='Не в недавних';folderSearch.dispatchEvent(new Event('input',{bubbles:true}));
    await waitFor(()=>searchRow('chat900'),'native search finds non-recent chat');
    check(!searchRow('chat725')&&manager()===modal&&folderSearch.value==='Не в недавних','same form and native component survive query changes');
    searchRow('chat900').click();
    await waitFor(()=>nativeHost.hidden&&folderSearch.value===''&&selectBox(modal,'Не в недавних')?.checked,'native click clears search and shows checked local row');
    check(manager()===modal&&modal.querySelector('.bb-folderpick label').textContent==='Не в недавних'&&document.activeElement===folderSearch&&nativeUnmounts===1,'newly selected chat is first and search is closed without closing editor');
    check(isSelectedFirst(),'chosen chats remain above unselected ones after search closes');
    folderSearch.value='Не в недавних';folderSearch.dispatchEvent(new Event('input',{bubbles:true}));
    await waitFor(()=>searchRow('chat900'),'search can be opened again');
    searchRow('chat900').click();
    await waitFor(()=>nativeHost.hidden&&folderSearch.value===''&&selectBox(modal,'Не в недавних')&&!selectBox(modal,'Не в недавних').checked,'clicking selected result again clears search and deselects chat');
    folderSearch.value='Не в недавних';folderSearch.dispatchEvent(new Event('input',{bubbles:true}));
    await waitFor(()=>searchRow('chat900'),'third search');
    searchRow('chat900').click();
    await waitFor(()=>selectBox(modal,'Не в недавних')?.checked&&nativeHost.hidden&&nativeUnmounts===3,'selecting again returns to local list');
    check(nativeOpens===0&&nativeMounts===3&&nativeQueries.includes('Не в недавних')&&NativeChatSearch.name==='ChatSearch','native component is not mutated and selecting never opens a chat');
    check(!folderCalls.some(([method])=>method.startsWith('im.search.')),'folder search does not call separate REST methods');
    check(modal.querySelector('[aria-label="Название папки"]').value==='Работа'&&selectBox(modal,'Канал').checked&&selectBox(modal,'Тестовый чат 1').checked,'folder name, icon and earlier selections survive native search');
    btn(modal,'Сохранить').click();
    await waitFor(()=>!manager()&&first(),'folder created');
    check(nativeUnmounts===3,'saving the editor leaves no mounted native search');
    check(first().querySelector('[data-icon="work"]')&&first().draggable&&!all().draggable,'custom icon renders on a draggable folder; All chats stays fixed');
    check(visible(row1)&&!visible(row2)&&visible(row3)&&first().getAttribute('aria-pressed')==='true',
      'folder shows only member chats in original native rows');
    const card=id=>extra().querySelector('.bb-folder-native-card[data-dialog-id="'+id+'"]');
    await waitFor(()=>card('chat900')?.querySelector('.bx-im-list-recent-item__message_text')?.textContent==='Тест последнего сообщения','non-recent chat hydrates preview from portal even without last message ID');
    check(card('chat900').querySelector('img')?.src.endsWith('/b.png') && card('imol|734').querySelector('.bx-im-list-recent-item__message_text').textContent==='Последнее сообщение линии','native card template renders both avatar and last message');
    check(folderCalls.some(([method,params])=>method==='im.dialog.messages.get'&&params.LIMIT===1&&!('LAST_ID' in params)),'missing last ID no longer prevents a bounded preview request');
    const beforePromotion=cardUnmounts;
    const promoted=wrapped3.cloneNode(true), promotedRow=promoted.querySelector('.bx-im-list-recent-item__container');
    promotedRow.id='native-promoted-chat';promotedRow.dataset.dialogId='chat900';
    bucket.append(promoted);
    await waitFor(()=>visible(promotedRow)&&!card('chat900'),'native row replaces the additional card without duplication');
    promoted.remove();
    await waitFor(()=>card('chat900'),'extra card returns if native recent row disappears');
    check(cardUnmounts>beforePromotion&&cardMounts>1,'native extra apps unmount on promotion');


    const countBadge=()=>first()?.querySelector('.bb-foldercount');
    check(countBadge()?.textContent==='3'&&!countBadge().hidden&&!all().querySelector('.bb-foldercount'),
      'counts only unmuted messages, including chats outside native rows; All chats stays unchanged');
    const muteWrap=row1.querySelector('.bx-im-list-recent-item__counters_wrap');
    const nativeCount=muteWrap.querySelector('.bx-im-list-recent-item__counter_number');
    nativeCount.textContent='7';muteWrap.classList.remove('--muted');
    await waitFor(()=>countBadge()?.textContent==='10','unmuting a visible chat updates the folder sum');
    nativeCount.firstChild.nodeValue='2';
    await waitFor(()=>countBadge()?.textContent==='5','reading messages updates native counter text without rebuilding the folder');
    openLine.muteList=[72];
    await waitFor(()=>countBadge()?.textContent==='2','muting a non-rendered chat removes its unread messages');
    muteWrap.classList.add('--muted');
    await waitFor(()=>countBadge()?.hidden,'zero count does not render a pill');
    openLine.muteList=[];openLine.counter=130;
    await waitFor(()=>countBadge()?.textContent==='99+','large totals are capped visually');
    check(countBadge().parentElement.matches('.bb-foldericon') && first().getAttribute('aria-label').includes('99+'),
      'rail lays the accessible unread count over the folder icon');

    const preference=document.querySelector('#b24-eight-hours-panel').shadowRoot.querySelector('#chatFoldersEnabled');
    check(preference.checked,'chat folders are enabled by default');
    preference.click();
    check(!sidebar.parentElement.querySelector('.bb-folderbar')&&visible(row2)&&
      JSON.parse(localStorage.getItem('b24-eight-hours-v1:chatFoldersEnabled'))===false,
      'disabling folders immediately restores the native chat list');
    check(JSON.parse(localStorage.getItem('betterbitrix:chat-folders:v1:72')).folders.length===1,
      'disabling does not remove any saved folders');
    preference.click();
    await waitFor(()=>first()&&!visible(row2),'switching back restores active folder and its membership');
    window.localStorage.setItem('b24-eight-hours-v1:chatFoldersEnabled','false');
    window.dispatchEvent(new StorageEvent('storage',{key:'b24-eight-hours-v1:chatFoldersEnabled'}));
    check(!preference.checked&&!sidebar.parentElement.querySelector('.bb-folderbar')&&visible(row2),
      'setting changes from another page are applied to the sidebar and the checkbox');
    window.localStorage.removeItem('b24-eight-hours-v1:chatFoldersEnabled');
    window.dispatchEvent(new StorageEvent('storage',{key:'b24-eight-hours-v1:chatFoldersEnabled'}));
    await waitFor(()=>preference.checked&&first()&&!visible(row2),'default restores the rail and saved selection');

    check(smart()===tabs().children[1]&&!smart().draggable,'Unread is a permanent, non-draggable tab');
    openLine.counter=4;nativeCount.textContent='2';
    smart().click();

    check(smart().getAttribute('aria-pressed')==='true'&&!visible(row1)&&!visible(row2)&&!visible(row3)&&
      card('imol|734')&&smart().querySelector('.bb-foldercount').textContent==='4',
      'Unread excludes muted native chats from both the list and the badge');
    check(JSON.parse(localStorage.getItem('betterbitrix:chat-folders:v1:72')).folders.every(f=>f.id!=='@unread'),
      'the smart tab is not stored as editable user data');
    openLine.muteList=[72];
    await waitFor(()=>!card('imol|734')&&extra().textContent.includes('Нет непрочитанных сообщений')&&
      smart().querySelector('.bb-foldercount').hidden,'muted-only Unread view is empty and has no badge');
    openLine.muteList=[];
    await waitFor(()=>card('imol|734')&&smart().querySelector('.bb-foldercount').textContent==='4',
      'unmuting a model-only chat restores it without switching away');
    openLine.counter=0;
    await waitFor(()=>extra().textContent.includes('Нет непрочитанных сообщений'),'a read model-only chat disappears');
    muteWrap.classList.remove('--muted');
    await waitFor(()=>visible(row1)&&smart().querySelector('.bb-foldercount').textContent==='2','unmuting a native chat includes it');
    nativeCount.textContent='0';
    await waitFor(()=>!visible(row1)&&row1.isConnected,'a read chat disappears from Unread without being deleted');
    nativeCount.textContent='2';
    await waitFor(()=>visible(row1),'new unread messages bring the native chat back automatically');
    muteWrap.classList.add('--muted');
    await waitFor(()=>!visible(row1)&&smart().querySelector('.bb-foldercount').hidden,'muting the chat removes it again');
    all().click();
    check(visible(row1)&&visible(row2)&&visible(row3),'All chats remains complete after using the smart tab');
    first().click();
    openLine.counter=0;nativeCount.textContent='99+';
    await waitFor(()=>countBadge()?.hidden,'restore original muted fixture without showing a count');
    row1.click();
    check(rowsClicked===1,'folder preserves native chat click handler');
    card('imol|734').click();
    await waitFor(()=>opened.length,'model-only chat opens');
    check(opened[0].join(':')==='im.public:imol|734','unrendered member opens via native messenger');
    search.style.display='block';
    await waitFor(()=>visible(row2)&&rail().hidden,'native search bypasses filtering');
    search.style.display='none';
    await waitFor(()=>!visible(row2),'closing native search restores selected folder');
    all().click();
    check(visible(row2),'All chats restores every native row');

    first().dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    modal=manager();modal.querySelector('[aria-label="Название папки"]').value='Команда';
    check(isSelectedFirst(),'reopening an existing folder keeps selected chats at the top');

    check(modal.querySelector('[data-icon-choice="work"]').getAttribute('aria-pressed')==='true','reopening the editor restores the saved icon');
    modal.querySelector('.bb-folder-preview-icon').click();modal.querySelector('[data-icon-choice="team"]').click();
    selectBox(modal,'Тестовый чат 2').click();
    selectBox(modal,'Канал').click();
    btn(modal,'Сохранить').click();
    await waitFor(()=>!manager()&&btn(tabs(),'Команда'),'rename and edit');
    check(visible(row1)&&visible(row2)&&!visible(row3),'editing changes membership and title');
    check(btn(tabs(),'Команда').querySelector('[data-icon="team"]'),'changing an existing icon updates the rail');
    rail().querySelector('.bb-folderadd').click();
    modal=manager();modal.querySelector('[aria-label="Название папки"]').value='Вторая';
    selectBox(modal,'Тестовый чат 1').click();btn(modal,'Сохранить').click();
    await waitFor(()=>!manager()&&btn(tabs(),'Вторая'),'second folder');
    const persisted=JSON.parse(localStorage.getItem('betterbitrix:chat-folders:v1:72'));
    check(persisted.folders.length===2&&persisted.folders.every(folder=>folder.chats.includes('713'))&&
      persisted.folders.every(folder=>!JSON.stringify(folder).includes('Тестовый')),
      'one chat can belong to multiple folders; storage contains IDs, not chat names');
    const toggler=sidebar.querySelector('[data-betterbitrix-chat-list-toggle]');
    const wasCompact=toggler?.getAttribute('aria-pressed')==='true';
    if(!wasCompact) toggler?.click();
    check(rail().getBoundingClientRect().width===70 && sidebar.getBoundingClientRect().width===72 && !rail().hidden,
      'compact mode keeps the separate folder rail and native avatar column');
    if(!wasCompact) toggler?.click();
    user='84';
    await waitFor(()=>!btn(tabs(),'Вторая')&&visible(row2),'folder state isolated by account');
    user='72';
    await waitFor(()=>btn(tabs(),'Вторая')&&!visible(row2),'saved active folder reloads on account re-entry');
    rail().querySelector('.bb-folderset').click();
    modal=manager();
    check(modal.querySelectorAll('.bb-foldernavitem').length===2&&modal.querySelector('.bb-foldernavitem[aria-pressed=true] strong').textContent==='Вторая','manager navigation shows folders and highlights current selection');
    modal.querySelector('[aria-label="Название папки"]').value='Черновик';
    const teamNav=[...modal.querySelectorAll('.bb-foldernavitem')].find(x=>x.querySelector('strong').textContent==='Команда');
    teamNav.click();
    check(!modal.querySelector('.bb-folderguard').hidden&&modal.querySelector('[aria-label="Название папки"]').value==='Черновик','switching with unsaved edits offers to keep the draft');
    btn(modal,'Остаться').click();
    check(modal.querySelector('.bb-folderguard').hidden&&modal.querySelector('[aria-label="Название папки"]').value==='Черновик','staying keeps the draft intact');
    teamNav.click();btn(modal,'Не сохранять').click();
    check(modal.querySelector('[aria-label="Название папки"]').value==='Команда','explicit discard switches the editor only');
    [...modal.querySelectorAll('.bb-foldernavitem')].find(x=>x.querySelector('strong').textContent==='Вторая').click();
    btn(modal,'↑ Выше').click();
    check(tabs().querySelectorAll('button')[2].querySelector('.bb-folderlabel').textContent==='Вторая','folders can be reordered without changing their chats');

    btn(modal,'Закрыть').click();
    await waitFor(()=>!manager(),'folder order editor closes');
    const drag=(target,type,y,dt)=>target.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,clientY:y,dataTransfer:dt}));
    const second=btn(tabs(),'Вторая'),team=btn(tabs(),'Команда');
    const dt=new DataTransfer();
    const teamBottom=()=>team.getBoundingClientRect().bottom-2;
    drag(second,'dragstart',0,dt);
    drag(all(),'drop',0,dt);
    check(tabs().children[0]===all()&&tabs().children[2]===second && tabs().children[1]===smart(),'dropping on All chats does not move it or the folder');
    drag(second,'dragstart',0,dt);
    drag(team,'dragover',teamBottom(),dt);
    check(team.classList.contains('bb-folderdrop-after'),'dragging highlights the insertion edge');
    drag(team,'drop',teamBottom(),dt);
    await waitFor(()=>btn(tabs(),'Вторая')===tabs().children[3],'drop reorders custom folders');
    const sorted=JSON.parse(localStorage.getItem('betterbitrix:chat-folders:v1:72'));
    check(sorted.folders[0].name==='Команда'&&sorted.folders[0].icon==='team'&&sorted.active===sorted.folders[1].id,
      'dragging persists order, keeps icon and does not change the active folder');
    check(tabs().children[0]===all()&&visible(row1)&&!visible(row2),'active folder and native filtering are unchanged by drag');
    rail().querySelector('.bb-folderset').click();
    modal=manager();
    btn(modal,'Удалить папку').click();
    check(Boolean(btn(modal,'Подтвердить удаление')),'folder deletion asks before removing membership');
    btn(modal,'Подтвердить удаление').click();
    await waitFor(()=>!manager()&&!btn(tabs(),'Вторая')&&visible(row2),'delete active folder returns to all chats');
    check(row1.isConnected&&row2.isConnected&&row3.isConnected,'deleting a folder does not delete any chat');
    localStorage.removeItem('betterbitrix:chat-folders:v1:72');
    window.dispatchEvent(new StorageEvent('storage',{key:'betterbitrix:chat-folders:v1:72'}));
    BX.Messenger=priorMessenger;BX.Runtime=priorRuntime;BX.message=priorMessage;BX.rest.callMethod=priorRest;BX.Vue3=priorVue;
    delete sidebar._vnode;delete row2.__vueParentComponent;row1.removeAttribute('data-dialog-id');wrapped3.remove();
  }
  const act = action => root.querySelector(`button[data-action="${action}"]`).click();
  async function open() {
    document.querySelector('[data-betterbitrix-editor="launch"]').shadowRoot.querySelector('button').click();
    await waitFor(() => modal.open, 'open modal');
  }
  function setSource(value) {
    act('source');
    source.value = value;
    source.dispatchEvent(new InputEvent('input', { bubbles: true }));
    act('visual');
  }
  function select(node, from, to = from) {
    selectBetween(node, from, node, to);
  }
  function selectBetween(start, from, end, to) {
    canvas.focus();
    const range = document.createRange();
    range.setStart(start, from);
    range.setEnd(end, to);
    const selection = root.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  }
  function textIn(parent, value) {
    const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (walker.currentNode.data === value) return walker.currentNode;
    throw Error('Missing text: ' + value);
  }
  function read() {
    act('source');
    const text = source.value;
    act('visual');
    return text;
  }
  function fileEvent(kind) {
    const data = new DataTransfer();
    data.items.add(image);
    const event = kind === 'paste'
      ? new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      : new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true, clientX: -5, clientY: -5 });
    canvas.dispatchEvent(event);
    check(event.defaultPrevented, kind + ' file handled');
  }
  async function checkChatImageViewer() {
    const body = document.createElement('div');
    body.className = 'bx-im-message-default__content';
    const file = location.origin + uploadedDownload;
    const photo = document.createElement('img');
    photo.src = file;
    const link = document.createElement('a');
    link.href = file;
    link.target = '_blank';
    link.download = 'original.png';
    link.append(photo);
    body.append(link);
    document.querySelector('section').append(body);
    await waitFor(() => photo.currentSrc === file && photo.naturalWidth, 'inline Disk image renders');

    const opened = [];
    function openByNode(node) {
      check((node === link || node === photo) && node.dataset.viewer === '' && node.dataset.viewerType === 'image' &&
        !node.hasAttribute('data-viewer-resized') && !node.hasAttribute('href') &&
        !node.hasAttribute('target') && !node.hasAttribute('download'), 'native viewer receives the same markup as the working portal test');
      opened.push({ ...node.dataset });
    }
    BX.UI = { Viewer: { Instance: { openByNode } } };

    function keptNative(target, options = {}) {
      let native = false;
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...options });
      function stopNavigation(event) {
        if (event !== click) return;
        native = !event.defaultPrevented;
        event.preventDefault();
      }
      function observeAfterViewer(event) {
        if (event === click) window.addEventListener('click', stopNavigation, { once: true });
      }
      window.addEventListener('click', observeAfterViewer, { capture: true, once: true });
      target.dispatchEvent(click);
      window.removeEventListener('click', stopNavigation);
      return native;
    }

    check(!keptNative(photo) && opened[0]?.src === file && opened[0]?.title === 'Screenshot 2026-12-02 163135 (1).png',
      'an inline Disk image opens with the exact message URL');
    check(link.href === file && link.target === '_blank' && link.download === 'original.png',
      'opening the viewer preserves the original navigation attributes after the click');
    check(!keptNative(link, { detail: 0 }) && opened.length === 2, 'keyboard activation opens the inline image');
    check(keptNative(photo, { ctrlKey: true }) && keptNative(photo, { button: 1 }) && opened.length === 2 &&
      !link.hasAttribute('data-viewer'),
      'modified and middle clicks keep normal navigation');

    link.dataset.viewer = '';
    check(keptNative(photo) && opened.length === 2, 'a native attachment keeps its original click handler');
    delete link.dataset.viewer;
    link.href = file + '&token=fixture';
    check(keptNative(photo) && opened.length === 2, 'links with credential parameters are not passed to the viewer');
    link.href = 'https://outside.invalid' + new URL(file).pathname;
    check(keptNative(photo) && opened.length === 2, 'cross-origin links are never intercepted');
    link.href = file.replace('/102/', '/104/');
    check(keptNative(photo) && opened.length === 2, 'a link to a different file keeps normal navigation');
    link.href = file;
    link.insertAdjacentText('beforeend', 'Скачать оригинал');
    check(keptNative(link, { detail: 0 }) && opened.length === 2, 'keyboard activation of a text link keeps normal navigation');
    link.lastChild.remove();

    BX.UI.Viewer.Instance.openByNode = () => { throw Error('Fixture viewer unavailable'); };
    check(keptNative(photo), 'a viewer error preserves the default action');
    check(!link.hasAttribute('data-viewer'), 'a viewer error removes temporary markup before the default action');

    const overlay = document.createElement('span');
    link.append(overlay);
    let delegated = '';
    const viewerDialog = document.createElement('dialog');
    const previewImage = document.createElement('img');
    viewerDialog.append(previewImage);
    document.body.append(viewerDialog);
    function nativeClick(event) {
      const item = event.target.closest('[data-viewer]');
      if (!item) return;
      check(item === link && !item.hasAttribute('data-viewer-resized') && !item.hasAttribute('href') &&
        !item.hasAttribute('target') && !item.hasAttribute('download'), 'the native click sees the tested image markup');
      event.preventDefault();
      event.stopPropagation();
      setTimeout(() => {
        delegated = item.dataset.src;
        if (delegated) {
          previewImage.src = delegated;
          viewerDialog.showModal();
        }
      }, 20);
    }
    BX.UI.Viewer.Instance.openByNode = openByNode;
    document.addEventListener('click', nativeClick);
    check(!keptNative(overlay) && opened.length === 2, 'the delegated Bitrix viewer handles the click before openByNode');
    await waitFor(() => viewerDialog.open && previewImage.naturalWidth, 'the delegated viewer loads the actual image');
    check(delegated === file && link.href === file && link.target === '_blank',
      'the viewer reads the image URL after the click and the original link is restored');
    viewerDialog.close();
    viewerDialog.remove();
    document.removeEventListener('click', nativeClick);
    overlay.remove();
    delete BX.UI;
    check(keptNative(photo) && opened.length === 2 && link.href === file && link.target === '_blank',
      'without a viewer the original link stays active');
    check(!link.hasAttribute('data-viewer'), 'unhandled clicks remove temporary viewer markup');

    BX.UI = { Viewer: { Instance: { openByNode } } };
    photo.src = pictureA;
    await waitFor(() => photo.currentSrc === pictureA && photo.naturalWidth, 'cached inline image renders');
    check(!keptNative(photo) && opened.at(-1)?.src === file, 'a cached inline image opens the original Disk URL');
    photo.src = file;
    body.replaceChildren(photo);
    await waitFor(() => photo.currentSrc === file && photo.naturalWidth, 'bare inline image renders');
    check(!keptNative(photo) && opened.at(-1)?.src === file && opened.length === 4,
      'a bare inline image can also open in the native viewer');
    body.className = '';
    check(keptNative(photo) && opened.length === 4, 'Disk images outside the message list are unaffected');

    // A Bitrix-style viewer discovers linked items by data-viewer-group-by.
    const message = document.createElement('article');
    message.className = 'bx-im-message-base__wrap';
    const separate = document.createElement('article');
    separate.setAttribute('data-message-id', 'next');
    const nested = document.createElement('article');
    nested.setAttribute('data-im-message-id', 'nested');
    const makeInline = id => {
      const row = document.createElement('div');
      row.className = 'bx-im-message-default-content__text';
      const a = document.createElement('a');
      a.href = file.replace('/102/', '/' + id + '/');
      a.target = '_blank';
      const img = document.createElement('img');
      img.src = a.href;
      a.append(img);
      row.append(a);
      return { row, a, img };
    };
    const [first, middle, last, other, inner, native, external] = [102, 103, 104, 105, 106, 107, 108].map(makeInline);
    native.a.setAttribute('data-viewer', '');
    native.a.setAttribute('data-viewer-group-by', 'native');
    external.a.href = 'https://outside.invalid/image.png';
    nested.append(inner.row);
    message.append(first.row, middle.row, nested, native.row, external.row, last.row);
    separate.append(other.row);
    document.querySelector('section').append(message, separate);

    let group, items, index;
    BX.UI.Viewer.Instance.openByNode = item => {
      group = item.dataset.viewerGroupBy;
      items = group ? [...document.querySelectorAll('[data-viewer][data-viewer-group-by="' + group + '"]')] : [item];
      index = items.indexOf(item);
    };
    check(!keptNative(middle.img) && Boolean(group) && index === 1 && items.length === 3 &&
      items[0] === first.a && items[1] === middle.a && items[2] === last.a &&
      items.every(item => item.dataset.src?.startsWith(location.origin + '/disk/')),
      'full screen opens on the clicked image and groups only the same message in visual order');
    check([first, middle, last].every(({ a }) => a.target === '_blank' && a.href === a.dataset.src) &&
      native.a.dataset.viewerGroupBy === 'native' && !other.a.hasAttribute('data-viewer') &&
      !inner.a.hasAttribute('data-viewer') && !external.a.hasAttribute('data-viewer'),
      'gallery leaves original links, unrelated messages and native attachments intact');

    const next = document.createElement('button');
    next.onclick = () => { index += 1; };
    document.body.append(next);
    next.click();
    check(index === 2 && items[index].dataset.src === last.a.href,
      'viewer control can advance to the last item without losing its data');
    next.remove();
    check(!keptNative(other.img) && !group && items.length === 1 &&
      [first, middle, last].every(({ a }) => !a.hasAttribute('data-viewer-group-by')),
      'the next message opens by itself and the prior gallery is cleaned up');

    BX.UI.Viewer.Instance.openByNode = () => false;
    check(keptNative(first.img) && [first, middle, last].every(({ a }) => !a.hasAttribute('data-viewer')),
      'if gallery opening fails, download and original links stay available');
    message.remove();
    separate.remove();

    body.remove();
    delete BX.UI;
  }
  function choose(label, option) {
    const picker = root.querySelector(`select[aria-label="${label}"]`);
    picker.value = option;
    picker.dispatchEvent(new Event('change'));
  }
  function chooseStyle(style) {
    root.querySelector('.style-menu summary').click();
    root.querySelector(`.style-options [data-style="${style}"]`).click();
  }
  function setFolder(id) {
    act('settings');
    root.querySelector('.folder').value = id;
    root.querySelector('.settings-form').requestSubmit();
  }
  function enter() {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    canvas.dispatchEvent(event);
    check(event.defaultPrevented, 'formatted paragraph handles Enter');
  }
  function urlForm(text) {
    const address = root.querySelector('input[aria-label="Адрес ссылки"]');
    address.value = text;
    address.closest('form').requestSubmit();
  }

  function readStoredDraft(key, value) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('betterbitrix-editor-drafts', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('drafts', value ? 'readwrite' : 'readonly');
        const store = tx.objectStore('drafts');
        const draft = value ? store.put(value, key) : store.get(key);
        tx.oncomplete = () => { db.close(); resolve(draft.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }

  try {
    await checkFolders();
    const timerHost = document.querySelector('#b24-eight-hours-panel');
    check(Boolean(timerHost), 'the existing BetterBitrix panel mounts with the editor');
    const timer = timerHost.shadowRoot;
    const panel = timer.querySelector('#panel');
    const hideTimer = timer.querySelector('#hideTimer');
    const restoreTimer = timer.querySelector('#restoreTimer');
    const timerPrefix = 'b24-eight-hours-v1:';
    const layout = () => JSON.parse(localStorage.getItem(timerPrefix + 'layout'));
    const bar = timer.querySelector('#bar');
    const details = timer.querySelector('#details');
    const settings = timer.querySelector('#settingsToggle');
    const calendar = timer.querySelector('#meetingsToggle');
    const themeToggle = timer.querySelector('#chatThemeToggle');
    const themeKey = timerPrefix + 'chatTheme';
    const themeElement = id => document.querySelector('#theme-' + id);
    const themeBackground = id => getComputedStyle(themeElement(id)).backgroundColor;
    const settingsPane = timer.querySelector('#settingsPane');
    const barBounds = () => bar.getBoundingClientRect();
    const grip = timer.querySelector('#moveTimer');
    const center = () => (barBounds().left + barBounds().right) / 2;
    const px = (type, x, y) => grip.dispatchEvent(new PointerEvent(type, {
      pointerId: 31, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, button: 0,
      bubbles: true, composed: true
    }));
    const key = name => grip.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }));
    const reloadKey = 'bb-header-position-test';
    const clean = timer.querySelector('#cleanChatHeader');
    const sidebarPreference = timer.querySelector('#showPortalSidebar');
    const cal = () => document.querySelector('[data-betterbitrix-calendar]');
    const hiddenFromHeader = ['chat-menu_chat','chat-menu_market','chat-menu_copilot','chat-menu_settings','chat-menu_collab','chat-menu_channel','chat-menu_openlines','chat-menu_notification','chat-menu_more_button','air-header-search','native-workday'];
    const nativeTrack = document.getElementById('native-track');
    const trackBackground = () => getComputedStyle(nativeTrack).backgroundColor;
    const displayed = id => getComputedStyle(document.getElementById(id)).display !== 'none';
    const atNativeHeight = () => {
      const header = document.querySelector('.air-header').getBoundingClientRect();
      const bounds = barBounds();
      return Math.abs((header.top + header.bottom - bounds.top - bounds.bottom)/2) < 1;
    };
    const compactAttr = '[data-betterbitrix-chat-list-toggle]';
    const compactList = document.getElementById('compact-test-list');
    await waitFor(() => compactList.querySelector(compactAttr), 'compact chat list button');
    const compactToggle = compactList.querySelector(compactAttr);
    const compactWidth = () => compactList.getBoundingClientRect().width;
    const compactChat = document.getElementById('compact-test-chat');
    const compactWorkarea = document.getElementById('compact-test-workarea');
    const widthOf = id => document.getElementById('compact-test-' + id).getBoundingClientRect().width;
    const chatFillsWorkarea = () => {
      const area = compactWorkarea.getBoundingClientRect(), chat = compactChat.getBoundingClientRect();
      return Math.abs(area.right - chat.right) < 1 && Math.abs(area.left + compactWidth() + (compactList.previousElementSibling?.getBoundingClientRect().width ?? 0) - chat.left) < 1 &&
        ['frame','messenger','shell','layout'].every(id => Math.abs(widthOf(id) - area.width) < 1) &&
        ['inner','message-pane'].every(id => Math.abs(widthOf(id) - chat.width) < 1);
    };
    const compactRow = document.getElementById('compact-test-row-1');
    const compactBadge = compactRow.querySelector('.bx-im-list-recent-item__counter_number');
    const visible = node => node.getClientRects().length > 0;
    if (!sessionStorage.getItem(reloadKey)) {
      check(!displayed('native-portal-menu') && compactWorkarea.getBoundingClientRect().left === document.getElementById('portal-layout').getBoundingClientRect().left,
        'portal navigation takes no space in the messenger');
      check(compactWidth() === 310 && compactToggle.getAttribute('aria-pressed') === 'false',
        'the full native chat list stays open by default');
      compactToggle.click();
      check(chatFillsWorkarea(), 'collapsing a shrink-to-fit messenger keeps both pane edges anchored to the work area');
      const bounds = compactRow.getBoundingClientRect(), badge = compactBadge.getBoundingClientRect();
      let chatClicks = 0;
      compactRow.addEventListener('click', () => chatClicks++);
      document.getElementById('compact-test-avatar-1').click();
      check(compactWidth() === 72 && compactChat.getBoundingClientRect().width === 578 &&
        visible(document.getElementById('compact-test-avatar-1')) && visible(compactBadge) && badge.right < bounds.right &&
        !visible(compactRow.querySelector('.bx-im-list-recent-item__content_header')) &&
        !visible(compactRow.querySelector('.bx-im-list-recent-item__message_container')) &&
        !document.querySelector('#compact-test-row-2 .bx-im-list-recent-item__counter_number') && chatClicks === 1,
        'the rail keeps native avatar clicks and actual unread badges, without text or blank counters');
      compactBadge.textContent = '3';
      check(compactBadge.textContent === '3' && visible(compactBadge), 'live native unread counts stay visible');
      const searchView = document.getElementById('compact-test-search');
      searchView.style.display = '';
      check(compactWidth() === 310, 'an active native search keeps room for its results');
      searchView.style.display = 'none';
      check(compactWidth() === 72, 'the rail returns when native search closes');
      compactToggle.click();
      check(compactWidth() === 310 && visible(compactRow.querySelector('.bx-im-list-recent-item__content_header')),
        'expanding restores the original width and native text');
      compactToggle.click();
    } else {
      check(chatFillsWorkarea(), 'the chat fills the portal work area after reloading in compact mode');
      compactWorkarea.style.width = '900px';
      check(chatFillsWorkarea() && widthOf('chat') === 758, 'resizing the work area gives the extra width to the conversation');
      compactWorkarea.style.width = '720px';
      check(compactWidth() === 72 && compactToggle.getAttribute('aria-pressed') === 'true',
        'compact chat list preference survives an actual reload');
      const header = compactToggle.parentElement;
      const replacement = header.cloneNode(false);
      header.replaceWith(replacement);
      await waitFor(() => replacement.querySelector(compactAttr), 'toggle is remounted after the chat list redraws');
      check(compactWidth() === 72 && replacement.querySelectorAll(compactAttr).length === 1,
        'the redrawn chat list keeps one working toggle and compact width');
    }
    if (!sessionStorage.getItem(reloadKey)) {
      check(clean.checked && hiddenFromHeader.every(id=>!displayed(id)) && displayed('native-profile') &&
        getComputedStyle(bar).backgroundColor === 'rgba(0, 0, 0, 0)' && atNativeHeight(),
        'clean chat header hides all chat navigation tabs and aligns BetterBitrix with the native header');
      const futureTab=document.createElement('div');futureTab.className='main-buttons-item';futureTab.id='chat-menu_future';futureTab.textContent='Дополнительная вкладка';document.querySelector('#chat-menu').append(futureTab);hiddenFromHeader.push(futureTab.id);
      check(!displayed(futureTab.id),'a dynamically added native chat tab is automatically hidden');
      check(displayed('native-track') && trackBackground() === 'rgba(0, 0, 0, 0)' &&
        nativeTrack.getBoundingClientRect().height === 26, 'the native time tracker is visible and styled like a toolbar button');
      let nativeTrackClicks = 0;
      nativeTrack.addEventListener('click', event => { event.preventDefault(); nativeTrackClicks++; });
      nativeTrack.click();
      check(nativeTrackClicks === 1 && nativeTrack.getAttribute('href') === '#native-tracker' &&
        nativeTrack.target === '_blank', 'the original time tracking link and its click handler are preserved');
      const shortcut = () => document.querySelector('[data-betterbitrix-track-shortcut]');
      check(!shortcut(), 'the native time link is never duplicated');
      const trackerParent = nativeTrack.parentElement;
      nativeTrack.remove();
      await waitFor(() => shortcut()?.getClientRects().length, 'show shortcut when native tracker is missing');
      check(shortcut().href === location.origin + '/marketplace/app/80/' &&
        shortcut().target === '_blank' && shortcut().rel === 'noopener' &&
        shortcut().nextElementSibling?.id === 'native-profile', 'shortcut uses the verified portal destination next to the avatar');
      trackerParent.insertBefore(nativeTrack, shortcut());
      await waitFor(() => !shortcut(), 'remove the shortcut when the portal restores its tracker');
      nativeTrack.hidden = true;
      await waitFor(() => shortcut()?.getClientRects().length, 'show shortcut when native tracker is hidden');
      nativeTrack.hidden = false;
      await waitFor(() => !shortcut(), 'remove the shortcut when native tracker is unhidden');
      settings.click();
      check(!settingsPane.hidden && clean.getClientRects().length > 0, 'clean header can be undone from visible settings');
      clean.click();
      check(!clean.checked && hiddenFromHeader.every(displayed) && !timerHost.hasAttribute('data-betterbitrix-native-header') &&
        JSON.parse(localStorage.getItem(timerPrefix + 'cleanChatHeader')) === false && !displayed('native-portal-menu') && trackBackground() === 'rgb(44, 44, 44)',
        'turning clean header off restores all native controls immediately');
      clean.click();
      settings.click();
      check(!sidebarPreference.checked && !displayed('native-portal-menu'), 'portal menu is hidden by default in chat');
      settings.click();
      sidebarPreference.click();
      check(sidebarPreference.checked && displayed('native-portal-menu') &&
        JSON.parse(localStorage.getItem(timerPrefix + 'showPortalSidebar')) === true, 'settings restore the native menu and persist the choice');
      sidebarPreference.click();
      check(!sidebarPreference.checked && !displayed('native-portal-menu'), 'turning the setting off hides the menu immediately');
      settings.click();
      await waitFor(cal, 'native calendar shortcut');
      check(cal().parentElement.id === 'header' && cal().parentElement.firstElementChild === cal() &&
        cal().pathname === '/company/personal/user/72/calendar/' && cal().querySelector('span').hidden,
        'calendar shortcut is on the left and opens the active account calendar, without a zero badge');
      const nativeCalendarCount = document.getElementById('menu-counter-calendar');
      nativeCalendarCount.dataset.value = '7';
      await waitFor(() => cal().querySelector('span').textContent === '7', 'live native calendar count');
      check(!cal().querySelector('span').hidden && cal().ariaLabel.includes('7'), 'calendar count is visible and accessible');
      nativeCalendarCount.dataset.value = '103';
      await waitFor(() => cal().querySelector('span').textContent === '99+', 'calendar badge clamps large counts');
      nativeCalendarCount.dataset.value = '0';
      await waitFor(() => cal().querySelector('span').hidden, 'calendar badge clears when notifications are read');
      const fakeOtherMenu = document.querySelector('#chat-menu');
      fakeOtherMenu.id = 'other-portal-menu';
      await waitFor(()=>!timerHost.hasAttribute('data-betterbitrix-native-header'),'navigate to a non-chat header');
      check(displayed('air-header-search') && displayed('native-track') && displayed('chat-menu_more_button') && displayed('chat-menu_market') && displayed('chat-menu_notification') && displayed('chat-menu_future') && !shortcut(),
        'non-chat header keeps its search, overflow menu and native tracker');
      check(displayed('native-portal-menu') && !cal(), 'the native sidebar returns outside the messenger without a duplicate calendar');
      fakeOtherMenu.id = 'chat-menu';
      await waitFor(()=>timerHost.hasAttribute('data-betterbitrix-native-header') && atNativeHeight(),'return to the chat header');
      const replacementPortalMenu = document.getElementById('native-portal-menu').cloneNode(true);
      document.getElementById('native-portal-menu').replaceWith(replacementPortalMenu);
      check(!displayed('native-portal-menu'), 'the sidebar stays hidden after the native portal redraws it');

      check(Math.abs(center() - innerWidth/2) < 1, 'timer starts centered if there is no saved position');
      // Synthetic pointer events do not register an active pointer in Chromium.
      grip.setPointerCapture = () => {};
      const x = center(), y = barBounds().top;
      px('pointerdown', x, y);
      px('pointermove', x, y + 100);
      px('pointerup', x, y + 100);
      check(Math.abs(center() - x) < 1 && !layout()?.headerX, 'vertical-only drag cannot move or save the timer');
      px('pointerdown', x, y);
      px('pointermove', x - 58, y + 90);
      px('pointercancel', x - 58, y + 90);
      check(Math.abs(center() - x) < 1 && !layout()?.headerX, 'cancelled drag restores the previous position without saving');
      px('pointerdown', x, y);
      px('pointermove', x + 72, y + 90);
      check(Math.abs(center() - (x + 72)) < 1 && Math.abs(barBounds().top - y) < 1 && !layout()?.headerX,
        'pointer movement is horizontal only and only release saves it');
      px('pointerup', x + 72, y + 90);
      check(Math.abs(layout().headerX * innerWidth - center()) < 1, 'release stores the horizontal position');
      key('Home');
      px('pointerdown', center(), y);
      px('pointermove', innerWidth, y);
      px('pointerup', innerWidth, y);
      const trackerRect = nativeTrack.getBoundingClientRect();
      check(barBounds().right <= trackerRect.left - 7 &&
        nativeTrack.contains(document.elementFromPoint(trackerRect.left + trackerRect.width / 2, trackerRect.top + trackerRect.height / 2)),
        'dragging to the right cannot cover the native time tracker');
      key('Home');
      key('ArrowRight');
      check(themeToggle.getAttribute('aria-pressed') === 'false' && themeBackground('header') === 'rgb(255, 255, 255)',
        'the first run preserves the native chat theme');
      themeToggle.click();
      check(JSON.parse(localStorage.getItem(themeKey)) === 'dark', 'theme selection is persisted');
      sessionStorage.setItem(reloadKey, JSON.stringify({ center: center(), top: y }));
      location.reload();
      return;
    }
    const savedPosition = JSON.parse(sessionStorage.getItem(reloadKey));
    check(clean.checked && hiddenFromHeader.every(id=>!displayed(id)) && displayed('native-profile') &&
      atNativeHeight(), 'clean header setting and native alignment survive reload');

    check(displayed('native-track') && trackBackground() === 'rgba(0, 0, 0, 0)' &&
      getComputedStyle(nativeTrack).color === 'rgb(242, 247, 252)', 'the native time tracker uses the dark chat palette after reload');
    check(themeToggle.getAttribute('aria-pressed') === 'true' &&
      themeToggle.querySelector('[data-moon]').hasAttribute('hidden') &&
      !themeToggle.querySelector('[data-sun]').hasAttribute('hidden') &&
      themeBackground('chat') === 'rgb(14, 22, 33)' && getComputedStyle(themeElement('chat')).backgroundImage === 'none',
      'dark chat and button state survive an actual page reload');
    check(themeBackground('list') === 'rgb(26, 40, 54)' && themeBackground('header') === 'rgb(26, 40, 54)' &&
      getComputedStyle(native).color === 'rgb(242, 247, 252)', 'dark chat themes list, header, and input');
    check(themeBackground('incoming') === 'rgb(37, 54, 71)' && themeBackground('outgoing') === 'rgb(43, 82, 120)',
      'incoming and outgoing bubbles use distinct Telegram-like surfaces');
    const luminance = value => value.match(/\d+/g).slice(0, 3).map(Number).map(x => x / 255)
      .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
      .reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
    const contrast = (a, b) => { a = luminance(a); b = luminance(b); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05); };
    const foreground = id => getComputedStyle(themeElement(id)).color;

    const makeSlider=path=>new Promise(resolve=>{
      const frame=document.createElement('iframe');
      frame.className='side-panel-iframe';frame.src=path;frame.addEventListener('load',()=>resolve(frame),{once:true});document.body.append(frame);
    });
    const [pollSlider,otherSlider,resultSlider]=await Promise.all([makeSlider('/bitrix/components/bitrix/voting.im.edit/slider.php?IFRAME=Y'),makeSlider('/other-slider'),makeSlider('/vote-result/testid?IFRAME=Y&IFRAME_TYPE=SIDE_SLIDER')]);
    const sliderCss=(f,selector)=>f.contentWindow.getComputedStyle(f.contentDocument.querySelector(selector));
    const resultCard=sliderCss(resultSlider,'.vote-result__wrapper');
    const resultFill=sliderCss(resultSlider,'.--selected .vote-result__answer-fill');
    const resultPercent=sliderCss(resultSlider,'.--selected .vote-result__answer-percent');
    check(sliderCss(resultSlider,'body').backgroundColor==='rgb(14, 22, 33)' &&
      resultCard.backgroundColor==='rgb(26, 40, 54)' && resultCard.borderRadius==='14px' &&
      contrast(resultPercent.color,resultFill.backgroundColor)>=4.5 &&
      resultSlider.contentDocument.querySelector('.--selected .vote-result__answer-fill').style.width==='100%' &&
      resultSlider.contentDocument.querySelector('.vote-result__btn').getAttribute('href')==='/fixture-export',
      'poll results slider uses the dark palette with native percentages and export intact');
    const questionField=pollSlider.contentDocument.querySelector('#question');questionField.value='Test question';
    check(sliderCss(pollSlider,'body').backgroundColor==='rgb(14, 22, 33)' &&
      sliderCss(pollSlider,'.vote-creation-form__questions').backgroundColor==='rgb(26, 40, 54)' &&
      sliderCss(pollSlider,'.vote-creation-form__questions').borderRadius==='14px' &&
      sliderCss(pollSlider,'.vote-creation-form__questions').paddingBottom==='24px' &&
      sliderCss(pollSlider,'.vote-creation-form__question').backgroundColor==='rgba(0, 0, 0, 0)' &&
      sliderCss(pollSlider,'.vote-creation-form__settings').backgroundColor==='rgb(26, 40, 54)' &&
      sliderCss(pollSlider,'.ui-slider-page').backgroundColor==='rgb(14, 22, 33)' &&
      sliderCss(pollSlider,'.ui-toolbar-title-item').color==='rgb(242, 247, 252)' &&
      sliderCss(pollSlider,'.ui-button-panel').backgroundColor==='rgb(26, 40, 54)' &&
      sliderCss(pollSlider,'textarea').color==='rgb(242, 247, 252)' &&
      sliderCss(otherSlider,'body').backgroundColor==='rgb(255, 255, 255)',
      'a newly opened poll slider is dark but other same-origin sliders are untouched');
    const switcher=pollSlider.contentDocument.querySelector('.ui-switcher');
    const offLabel=sliderCss(pollSlider,'.ui-switcher-disabled');
    check(contrast(offLabel.color,offLabel.backgroundColor)>=7 && offLabel.opacity==='1' &&
      sliderCss(pollSlider,'.ui-switcher-enabled').display==='none', 'disabled-position poll toggle keeps a readable label on its own track');
    switcher.classList.remove('ui-switcher-off');
    const onLabel=sliderCss(pollSlider,'.ui-switcher-enabled');
    check(contrast(onLabel.color,onLabel.backgroundColor)>=4.5 && sliderCss(pollSlider,'.ui-switcher-disabled').display==='none',
      'poll toggle on keeps its native state and distinct contrast');
    const pollFixture=document.createElement('section');
    const pollCard=(self,voted)=>'<div class="bx-im-message-base__wrap'+(self?' --self':'')+'">'+
      '<div class="bx-im-message-base__body --transparent" style="background:'+(self?'#ebffce':'white')+'">'+
      '<div class="bx-im-chat__vote-container" style="background:white">'+
      '<div class="bx-im-chat-title__text" style="color:#396510">Author</div>'+
      '<form class="vote-display" style="background:#f6ffdc"><div class="vote-display-inner" style="background:white">'+
      '<div class="vote__question-text" style="color:black">Test question</div><div class="vote__answers'+(voted?' --voted':'')+'">'+
      [0,1].map(i=>'<div class="vote__answer'+(voted&&!i?' --selected':'')+'"><input class="vote__answer-select" type="radio" name="test-'+self+'" id="test-'+self+'-'+i+'">'+
        '<div class="vote__progress-bar" style="background:#d8f4a5"><label class="vote__answer-text" style="color:black" for="test-'+self+'-'+i+'">Option '+i+'</label>'+
        (voted?'<div class="vote__answer-percent" style="color:black;opacity:.6"><span>46</span>%</div><div class="vote__progress-bar-fill" style="--target-width:46%;width:var(--target-width);background:lime"></div>':'')+
        '</div></div>').join('')+'</div><div class="vote-display-bottom-container" style="background:white">'+
      '<button type="button" class="vote-display-btn '+(voted?'--show':'--disable')+'">Votes</button><span class="vote__notice-text">Public poll</span></div></div></form></div></div></div>';
    pollFixture.innerHTML=pollCard(false,false)+pollCard(true,true)+'<form class="vote-display" style="background:white"></form>';
    document.body.append(pollFixture);
    const pollCss=(i,selector)=>getComputedStyle(pollFixture.children[i].querySelector(selector));
    check(pollCss(0,'.bx-im-message-base__body').backgroundColor==='rgb(37, 54, 71)' &&
      pollCss(1,'.bx-im-message-base__body').backgroundColor==='rgb(43, 82, 120)' &&
      ['.bx-im-chat__vote-container','.vote-display','.vote-display-inner','.vote-display-bottom-container'].every(sel=>
        [0,1].every(i=>pollCss(i,sel).backgroundColor==='rgba(0, 0, 0, 0)')) &&
      getComputedStyle(pollFixture.lastElementChild).backgroundColor==='rgb(255, 255, 255)',
      'native poll cards use the correct incoming/outgoing dark surfaces without styling other polls');
    check([0,1].every(i=>contrast(pollCss(i,'.vote__question-text').color,pollCss(i,'.bx-im-message-base__body').backgroundColor)>=4.5 &&
      contrast(pollCss(i,'.vote__notice-text').color,pollCss(i,'.bx-im-message-base__body').backgroundColor)>=4.5) &&
      contrast(pollCss(1,'.vote__answer-percent').color,pollCss(1,'.vote__answer.--selected .vote__progress-bar-fill').backgroundColor)>=4.5 &&
      contrast(pollCss(1,'.vote__answer-text').color,pollCss(1,'.vote__answer:not(.--selected) .vote__progress-bar-fill').backgroundColor)>=4.5 &&
      pollCss(1,'.vote__answer.--selected .vote__progress-bar').boxShadow!=='none' &&
      pollCss(1,'.vote__progress-bar-fill').getPropertyValue('--target-width').trim()==='46%',
      'poll results remain readable and retain their selected state and native progress');
    const pollLabelMark = sel => getComputedStyle(pollFixture.querySelector(sel),'::before').content;
    check(pollLabelMark('.vote__answer.--selected .vote__answer-text').includes('✓') &&
      pollLabelMark('.vote__answer:not(.--selected) .vote__answer-text')==='none', 'only a voted selected option displays the checkmark');
    const nativePollChoice=pollFixture.querySelector('.vote__answer-select');
    pollFixture.querySelector('.vote__answer-text').click();
    let nativePollButtonClicks=0;
    const nativePollButton=pollFixture.querySelector('.vote-display-btn.--show');
    nativePollButton.addEventListener('click',()=>nativePollButtonClicks++);
    nativePollButton.click();
    check(nativePollChoice.checked && nativePollButtonClicks===1, 'poll radio label and results button retain native behavior');
    const compactBadgeWrap = compactBadge.closest('.bx-im-list-recent-item__counters_wrap');
    const badgeColors = () => {
      const css = getComputedStyle(compactBadge);
      return [css.color, css.backgroundColor];
    };
    check(badgeColors().join('|') === 'rgb(255, 255, 255)|rgb(69, 87, 106)' &&
      contrast(...badgeColors()) >= 4.5, 'muted chats keep their neutral readable badge in the compact rail');
    compactBadgeWrap.classList.remove('--muted');
    check(badgeColors().join('|') === 'rgb(11, 33, 50)|rgb(25, 184, 227)' &&
      contrast(...badgeColors()) >= 7, 'unmuted chats show a contrasting cyan unread badge in the compact rail');
    compactBadgeWrap.classList.add('--muted');
    check(foreground('in-text') === 'rgb(242, 247, 252)' && foreground('out-text') === 'rgb(242, 247, 252)' &&
      contrast(foreground('in-text'),themeBackground('incoming')) >= 7 &&
      contrast(foreground('out-text'),themeBackground('outgoing')) >= 7 &&
      contrast(foreground('in-time'),themeBackground('incoming')) >= 4.5 &&
      contrast(foreground('out-time'),themeBackground('outgoing')) >= 4.5,
      'native dark text and times are replaced with readable text in each bubble');
    check(contrast(themeBackground('incoming'),themeBackground('chat')) > 1.4 &&
      contrast(themeBackground('outgoing'),themeBackground('chat')) > 2.2 &&
      getComputedStyle(themeElement('incoming')).boxShadow.includes('rgb(52, 75, 96)'),
      'incoming and outgoing bubbles have brighter surfaces and a visible edge');
    const fill = id => getComputedStyle(themeElement(id)).webkitTextFillColor;
    check(fill('portal-in') === 'rgb(242, 247, 252)' && fill('portal-out') === 'rgb(242, 247, 252)' &&
      fill('portal-in-time') === 'rgb(189, 207, 223)' && fill('portal-out-time') === 'rgb(189, 207, 223)' &&
      getComputedStyle(themeElement('portal-in-time')).opacity === '1',
      'real on-premises Bitrix text and timestamps use readable colours');
    check(fill('portal-rich') === 'rgb(226, 125, 82)' && fill('portal-link') === 'rgb(136, 203, 255)',
      'real on-premises Bitrix keeps deliberate BBCode colors and a readable link');
    const messageLinks = ['portal-link','portal-rich-link','portal-action-link'];
    for (const id of messageLinks) {
      const css = getComputedStyle(themeElement(id));
      check(css.color === 'rgb(136, 203, 255)' && css.webkitTextFillColor === css.color &&
        css.textDecorationLine.includes('underline') && css.textDecorationColor === css.color &&
        contrast(css.color, themeBackground('outgoing')) >= 4.5,
        'dark theme keeps clear text and underline for ' + id, css.color + ' / ' + css.textDecorationColor);
    }
    check(fill('portal-rich-link-label') === 'rgb(136, 203, 255)' && fill('portal-action-link-label') === 'rgb(136, 203, 255)' &&
      themeElement('portal-rich-link').getAttribute('href') === '#sample-message' &&
      themeElement('portal-action-link').dataset.type === 'send',
      'rich hyperlinks and native quick answers retain their markup and actions');
    const nativeActions = ['put','send'];
    const actionClicks = [];
    for (const action of nativeActions) {
      const id = 'native-' + action, command = themeElement(id), css = getComputedStyle(command);
      command.addEventListener('click', event => actionClicks.push(event.currentTarget.dataset.entity), { once:true });
      command.click();
      check(css.color === 'rgb(136, 203, 255)' && css.webkitTextFillColor === css.color &&
        css.textDecorationLine.includes('underline') && css.textDecorationColor === css.color &&
        contrast(css.color, themeBackground('outgoing')) >= 4.5,
        'native BBCode action ' + action + ' has readable text and a visible underline');
    }
    check(actionClicks.join(',') === 'put,send' && themeElement('native-put-data').textContent === 'Ознакомился, вопросов нет.' &&
      getComputedStyle(themeElement('native-put-data')).display === 'none',
      'BBCode keeps native handlers and its hidden stored text untouched');
    check(themeElement('native-code').textContent === 'Project/Environment/Materials' &&
      themeBackground('native-code') === 'rgb(14, 22, 33)' &&
      contrast(fill('native-code'), themeBackground('native-code')) >= 7,
      'native code blocks use a readable dark surface without altering the code');
    const lateTime = document.createElement('div');
    lateTime.className = 'bx-im-message-status__date';
    lateTime.textContent = '18:36';
    themeElement('outgoing').parentElement.append(lateTime);
    check(getComputedStyle(lateTime).webkitTextFillColor === 'rgb(189, 207, 223)',
      'new timestamps are themed without scanning or changing the message DOM');
    const statusFixture=document.createElement('span');
    statusFixture.className='bx-im-message-status__container';
    statusFixture.innerHTML='<span class="bx-im-message-status__date">20:25</span>'+
      '<span class="bx-im-message-status__icon --sent" style="opacity:.45"></span>'+
      '<span class="bx-im-message-status__icon --read"></span>'+
      '<span class="bx-im-message-status__icon --error"></span>';
    lateTime.after(statusFixture);
    const [sent,readReceipt,sendError]=[...statusFixture.querySelectorAll('.bx-im-message-status__icon')];
    check(getComputedStyle(sent).opacity==='1' && getComputedStyle(sent).filter==='brightness(0) invert(0.9)' &&
      getComputedStyle(readReceipt).filter==='none' && getComputedStyle(sendError).filter==='none',
      'only the single sent check is brightened; read and error keep their native appearance');
    const reactionTypes=['like','kiss','laugh','wonder','cry','angry','facepalm'];
    const reactionFixture=document.createElement('section');
    reactionFixture.className='popup-window reaction-select-popup';
    reactionFixture.style.cssText='position:fixed;top:10px;left:10px;z-index:2147483640;background:white';
    reactionFixture.innerHTML='<div class="popup-window-content" style="background:white"><div class="reaction-select_container">'+
      '<div class="reaction-select_list" style="display:flex">'+reactionTypes.map(id =>
        '<div class="reaction-select_reaction-icon-item" style="position:relative" data-reaction="'+id+'">'+
        '<div class="reaction-select_reaction-hover-area" style="position:absolute;inset:0;z-index:1"></div>'+
        '<div class="reaction-select_reaction-icon" style="width:34px;height:34px"><svg width="34" height="34"></svg></div></div>').join('')+
      '</div></div></div>';
    document.body.append(reactionFixture);
    const reactionBadge=document.createElement('span');
    reactionBadge.innerHTML='<span class="bx-im-reaction-list__item_icon reaction-icon_wonder"></span><span>3</span>';
    lateTime.after(reactionBadge);
    const reactionIcons=[...reactionFixture.querySelectorAll('.reaction-select_reaction-icon')];
    const reactionGlyphs=reactionIcons.map(el => getComputedStyle(el,'::after').content);
    const nativeReactionClicks=[];
    for(const el of reactionIcons){
      const target=el.previousElementSibling;
      target.addEventListener('click',()=>nativeReactionClicks.push(el.parentElement.dataset.reaction));
      const rect=target.getBoundingClientRect();
      document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.click();
    }
    check(getComputedStyle(reactionFixture).backgroundColor==='rgb(26, 40, 54)' &&
      getComputedStyle(reactionFixture.firstElementChild).backgroundColor==='rgb(26, 40, 54)' &&
      reactionGlyphs.join(',')===['👍','❤️','😄','👀','😢','👎','🤡'].map(x=>JSON.stringify(x)).join(',') &&
      reactionIcons.every(el => getComputedStyle(el).backgroundImage==='none') &&
      reactionIcons.every(icon => getComputedStyle(icon.firstElementChild).visibility==='hidden'),
      'the native reaction popup uses the dark palette and the seven standard emoji');
    check(nativeReactionClicks.join(',')===reactionTypes.join(',') &&
      getComputedStyle(reactionBadge.firstElementChild,'::after').content===reactionGlyphs[3] && reactionBadge.textContent==='3',
      'each original reaction target still receives clicks; message badges match without changing the count');
    const animatedIcon = reactionBadge.firstElementChild;
    const nativeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    animatedIcon.append(nativeSvg);
    const motionIsAllowed = matchMedia('(prefers-reduced-motion: no-preference)').matches;
    check(getComputedStyle(nativeSvg).visibility === 'hidden' &&
      getComputedStyle(animatedIcon, '::after').animationName === (motionIsAllowed ? 'b24-reaction-pop' : 'none') &&
      reactionBadge.textContent === '3',
      'known badges hide the native animation and animate the replacement without touching the tally');
    nativeSvg.remove();
    check(getComputedStyle(animatedIcon, '::after').animationName === 'none' &&
      getComputedStyle(animatedIcon, '::after').content === reactionGlyphs[3],
      'only the replacement emoji remains after the native playback ends');
    const unknownIcon = animatedIcon.cloneNode();
    unknownIcon.classList.replace('reaction-icon_wonder', 'reaction-icon_unknown');
    reactionBadge.append(unknownIcon);
    unknownIcon.append(nativeSvg);
    check(getComputedStyle(nativeSvg).visibility === 'visible' &&
      getComputedStyle(unknownIcon, '::after').animationName === 'none',
      'unknown reactions retain their native animation');
    unknownIcon.remove();
    check(themeBackground('in-quote') === 'rgb(46, 69, 90)' && themeBackground('out-quote') === 'rgb(50, 94, 135)' &&
      getComputedStyle(themeElement('out-quote')).boxShadow.includes('rgb(100, 175, 229)') &&
      contrast(fill('out-quote-text'),themeBackground('out-quote')) >= 4.5 &&
      contrast(fill('quote-author'),themeBackground('out-quote')) >= 4.5 &&
      contrast(fill('in-quote-text'),themeBackground('in-quote')) >= 4.5,
      'forwarded and reply excerpts have readable, direction-aware tint and an accent stripe', [themeBackground('in-quote'),themeBackground('out-quote'),getComputedStyle(themeElement('out-quote')).boxShadow,fill('out-quote-text'),fill('quote-author'),fill('in-quote-text')].join(';'));
    let scrollClicks = 0;
    themeElement('scroll').addEventListener('click',()=>scrollClicks++);
    themeElement('scroll-icon').click();
    check(scrollClicks === 1 && themeBackground('scroll') === 'rgb(36, 55, 74)' &&
      getComputedStyle(themeElement('scroll-icon'),'::after').borderRightColor === 'rgb(136, 203, 255)',
      'scroll-to-latest control preserves its native click and gets a contrasting chevron');
    check(themeBackground('start') === themeBackground('chat') && themeBackground('start-shell') === themeBackground('chat') &&
      getComputedStyle(themeElement('start')).backgroundImage === 'none' &&
      contrast(fill('start-title'),themeBackground('start')) >= 4.5,
      'empty chat uses the same dark surface and a readable title');
    const startImage = getComputedStyle(themeElement('start-image'));
    check(startImage.backgroundImage.includes('/a.png') && startImage.filter.includes('brightness(0.88)'),
      'empty chat keeps its artwork and softens only its brightness');
    const replacementStart = themeElement('start').cloneNode(true);
    themeElement('start').replaceWith(replacementStart);
    check(themeBackground('start') === themeBackground('chat'), 'dynamic empty chat is styled without remounting');
    const nativePopup = id => document.querySelector('#' + id);
    const upload = nativePopup('im-chat-upload-preview-popup');
    const smiles = nativePopup('im-smiles-popup');
    check([upload,smiles,themeElement('file-popup'),themeElement('upload-container'),themeElement('smiles-grid')]
      .every(node => getComputedStyle(node).backgroundColor === themeBackground('header')) &&
      themeBackground('unrelated-popup') === 'rgb(255, 255, 255)',
      'only the three native chat popups adopt the dark panel background');
    check(foreground('upload-title') === 'rgb(242, 247, 252)' && foreground('file-title') === 'rgb(242, 247, 252)' &&
      foreground('smiles-title') === 'rgb(242, 247, 252)' && themeBackground('smiles-tabs') === 'rgb(36, 55, 74)' &&
      themeBackground('smiles-sets') === 'rgb(36, 55, 74)',
      'attachment title, file actions and smile tabs stay readable');
    const caption = themeElement('upload-caption');
    caption.value = 'Подпись';
    check(themeBackground('upload-field') === themeBackground('chat') && caption.value === 'Подпись' &&
      getComputedStyle(caption).webkitTextFillColor === 'rgb(242, 247, 252)' &&
      getComputedStyle(caption,'::placeholder').color === 'rgb(189, 207, 223)' &&
      getComputedStyle(themeElement('upload-image')).filter === 'none' && getComputedStyle(themeElement('smile-image')).filter === 'none',
      'caption field follows the dark theme and attachment and smile images are unmodified');
    let menuClicks = 0;
    themeElement('file-item').addEventListener('click',()=>menuClicks++);
    themeElement('file-title').click();
    check(menuClicks === 1, 'file popup preserves native click targets');
    check(themeBackground('sidebar') === themeBackground('chat') && themeBackground('sidebar-panel') === themeBackground('chat') &&
      ['sidebar-header','sidebar-card','sidebar-info'].every(id => themeBackground(id) === themeBackground('header')) &&
      foreground('sidebar-title') === 'rgb(242, 247, 252)' && foreground('sidebar-name') === 'rgb(242, 247, 252)' &&
      foreground('sidebar-description') === 'rgb(189, 207, 223)' && foreground('sidebar-link') === 'rgb(136, 203, 255)' &&
      themeBackground('sidebar-count') === 'rgb(36, 55, 74)', 'chat sidebar has the shared dark palette and readable card contents');
    check(contrast(foreground('sidebar-role'),themeBackground('sidebar-card')) >= 4.5 &&
      contrast(foreground('sidebar-delete-value'),themeBackground('sidebar-card')) >= 4.5 &&
      foreground('sidebar-mute') === 'rgb(242, 247, 252)' && foreground('sidebar-delete') === 'rgb(242, 247, 252)' &&
      themeBackground('sidebar-invite') === 'rgb(36, 55, 74)' &&
      getComputedStyle(themeElement('sidebar-close')).filter === 'brightness(1.55)',
      'sidebar status values, action label and close icon regain contrast');
    const sidePanel = themeElement('sidebar-panel');
    const closeSidebar = themeElement('sidebar-close');
    closeSidebar.addEventListener('click',()=>sidePanel.hidden=true,{once:true});
    closeSidebar.click();
    check(sidePanel.hidden, 'sidebar close control retains its click behaviour');
    sidePanel.hidden = false;
    const secondLevel = document.createElement('div');
    secondLevel.className = 'bx-im-sidebar-file-panel__container bx-im-sidebar-panel__component';
    secondLevel.setAttribute('secondlevel','true');
    secondLevel.style.background = '#fff';
    secondLevel.innerHTML = '<div class="bx-im-sidebar-header__container">Медиа и файлы</div>' +
      '<div class="bx-im-elements-tabs__container" style="background:#fff"><div class="bx-im-elements-tabs__item --selected"><span class="bx-im-elements-tabs__item-title" style="color:#333">Медиа</span></div></div>' +
      '<div class="bx-im-sidebar-media-panel__date-group"><span class="bx-im-sidebar-media-panel__date" style="background:#ccc">Вчера</span></div>' +
      '<div class="bx-im-elements-media-gallery__item-inner"><img src="/a.png" alt=""></div>';
    sidePanel.append(secondLevel);
    const secondBackground = () => getComputedStyle(secondLevel).backgroundColor;
    check(secondBackground() === themeBackground('chat') &&
      getComputedStyle(secondLevel.querySelector('.bx-im-sidebar-header__container')).backgroundColor === themeBackground('header') &&
      getComputedStyle(secondLevel.querySelector('.bx-im-elements-tabs__container')).backgroundColor === themeBackground('header') &&
      getComputedStyle(secondLevel.querySelector('.bx-im-elements-tabs__item-title')).color === 'rgb(242, 247, 252)' &&
      getComputedStyle(secondLevel.querySelector('.bx-im-sidebar-media-panel__date')).backgroundColor === 'rgb(36, 55, 74)' &&
      getComputedStyle(secondLevel.querySelector('.bx-im-sidebar-media-panel__date-group')).backgroundColor === 'rgba(0, 0, 0, 0)' &&
      getComputedStyle(secondLevel.querySelector('img')).filter === 'none',
      'media panel and its headers are opaque, without tinting images or the whole date group');
    const linksLevel = document.createElement('div');
    linksLevel.className = 'bx-im-sidebar-links-panel__container bx-im-sidebar-panel__component';
    linksLevel.setAttribute('secondlevel','true');
    linksLevel.style.background = '#fff';
    linksLevel.innerHTML = '<div class="bx-im-sidebar-header__container">Ссылки из сообщений</div>' +
      '<div class="bx-im-sidebar-link-item__container" style="background:#fff"><span class="bx-im-sidebar-link-item__domain" style="color:#333">example.com</span>' +
      '<a class="bx-im-sidebar-link-item__title" href="https://example.com">Документация</a></div>';
    sidePanel.append(linksLevel);
    const linkCard = linksLevel.querySelector('.bx-im-sidebar-link-item__container');
    const linkCardBackground = () => getComputedStyle(linkCard).backgroundColor;
    check(getComputedStyle(linksLevel).backgroundColor === themeBackground('chat') &&
      getComputedStyle(linksLevel.querySelector('.bx-im-sidebar-header__container')).backgroundColor === themeBackground('header') &&
      linkCardBackground() === themeBackground('header') &&
      contrast(getComputedStyle(linkCard.querySelector('span')).color,linkCardBackground()) >= 4.5 &&
      contrast(getComputedStyle(linkCard.querySelector('a')).color,linkCardBackground()) >= 4.5,
      'links panel hides the previous panel and link cards have sufficient contrast');
    const searchShell = document.createElement('div');
    searchShell.className = 'bx-im-scroll-with-gradient__content';
    searchShell.style.background = '#fff';
    searchShell.innerHTML = '<div class="bx-im-chat-search__container" style="background:#fff">' +
      '<div class="bx-im-recent-users-carousel__container bx-im-recent-users-carousel__scope" style="background:#fff">' +
      '<div class="bx-im-recent-users-carousel__section-title" style="color:#999">Недавние диалоги</div>' +
      '<div class="bx-im-recent-users-carousel__users-container"><div class="bx-im-search-my-notes__container"><div class="bx-im-search-my-notes__title">Заметки</div></div>' +
      '<div class="bx-im-carousel-user__container"><img src="/a.png" alt=""><div class="bx-im-carousel-user__title" style="color:#999">Пример</div></div></div></div>' +
      '<div class="bx-im-chat-search__title" style="color:#999">Недавний поиск</div>' +
      '<div class="bx-im-search-item__container" role="option" aria-selected="true" style="background:#fff"><div class="bx-im-search-item__content-container">' +
      '<div class="bx-im-search-item__content_header"><div class="bx-im-chat-title__text" style="color:#f2f7fc">Пример сотрудника</div></div>' +
      '<div class="bx-im-search-item__item-text" style="color:#999">Должность</div></div></div></div>';
    themeElement('list').append(searchShell);
    const results = searchShell.firstElementChild;
    const searchResult = results.querySelector('.bx-im-search-item__container');
    const searchBg = node => getComputedStyle(node).backgroundColor;
    const searchForeground = selector => getComputedStyle(results.querySelector(selector)).webkitTextFillColor;
    check(searchBg(searchShell) === themeBackground('header') && searchBg(results) === themeBackground('header') &&
      searchBg(results.querySelector('.bx-im-recent-users-carousel__container')) === 'rgba(0, 0, 0, 0)',
      'opening employee search retains an opaque dark backdrop with no white results area');
    check(contrast(searchForeground('.bx-im-chat-title__text'),searchBg(searchResult)) >= 4.5 &&
      contrast(searchForeground('.bx-im-search-item__item-text'),searchBg(searchResult)) >= 4.5 &&
      contrast(searchForeground('.bx-im-recent-users-carousel__section-title'),searchBg(results)) >= 4.5 &&
      contrast(searchForeground('.bx-im-carousel-user__title'),searchBg(results)) >= 4.5 &&
      getComputedStyle(results.querySelector('img')).filter === 'none',
      'employee names, job titles and recent-search labels are readable without changing avatars');
    let searchClicks = 0;
    searchResult.addEventListener('click',()=>searchClicks++);
    searchResult.click();
    check(searchClicks === 1, 'employee result keeps its native click target');
    const panelBackground = getComputedStyle(timer.querySelector('.details')).backgroundColor;
    const primaryButton = timer.querySelector('#primary');
    const wasDisabled = primaryButton.disabled;
    primaryButton.disabled = false;
    const actionBackground = getComputedStyle(primaryButton).backgroundColor;
    primaryButton.disabled = wasDisabled;
    check(panelBackground === themeBackground('header') &&
      getComputedStyle(bar).backgroundColor === 'rgba(0, 0, 0, 0)' &&
      actionBackground !== 'rgba(0, 0, 0, 0)',
      'flyouts keep the dark palette while the toolbar blends into the native header');
    check(getComputedStyle(themeElement('custom-color')).color === 'rgb(226, 125, 82)' &&
      getComputedStyle(themeElement('custom-child')).color === 'rgb(226, 125, 82)' &&
      themeBackground('media') === 'rgba(0, 0, 0, 0)' &&
      getComputedStyle(themeElement('media').querySelector('img')).filter === 'none' &&
      themeBackground('outside') === 'rgb(255, 255, 255)', 'chat theme preserves BBCode colours, transparent media, and outside UI');
    await waitFor(() => getComputedStyle(canvas).backgroundColor === themeBackground('chat'), 'editor uses the same dark background as the chat');
    check(getComputedStyle(modal).backgroundColor === panelBackground &&
      getComputedStyle(root.querySelector('[data-action=send]')).backgroundColor === 'rgb(50, 98, 139)',
      'editor chrome and primary action share panel colours');
    const replacementHeader = themeElement('header').cloneNode(true);
    themeElement('header').replaceWith(replacementHeader);
    check(themeBackground('header') === 'rgb(26, 40, 54)', 'replacement chat DOM is styled without remounting');
    const palette = timer.querySelector('#chatPalette');
    const paletteKey = timerPrefix + 'chatPalette';
    const applyPalette = value => {
      palette.value=value;
      palette.dispatchEvent(new Event('change', {bubbles:true}));
    };
    const rgb = {bg:'rgb(21, 23, 28)',panel:'rgb(32, 35, 41)',link:'rgb(188, 204, 243)',action:'rgb(176, 192, 228)'};
    const isGraphite = () => themeBackground('chat')===rgb.bg && themeBackground('header')===rgb.panel;
    check(palette.value==='classic','classic remains the default for people who never chose a palette');
    localStorage.setItem(paletteKey, JSON.stringify('mint'));
    window.dispatchEvent(new StorageEvent('storage',{key:paletteKey}));
    check(palette.value==='mint' && themeBackground('header')==='rgb(25, 46, 49)',
      'an existing Mint preference now loads the restored Mint palette');
    applyPalette('classic');
    check(themeBackground('header')==='rgb(26, 40, 54)', 'selecting classic immediately restores the original base');
    applyPalette('graphite');
    check(JSON.parse(localStorage.getItem(paletteKey))==='graphite' && isGraphite() &&
      themeBackground('start')===rgb.bg &&
      getComputedStyle(timer.querySelector('.details')).backgroundColor===rgb.panel &&
      getComputedStyle(modal).backgroundColor===rgb.panel &&
      getComputedStyle(canvas).backgroundColor===rgb.bg,
      'graphite is saved and matches surfaces in chat, editor, timer and the empty state');
    check(themeBackground('incoming')==='rgb(44, 49, 58)' && themeBackground('outgoing')==='rgb(52, 66, 91)' &&
      contrast(foreground('in-text'),themeBackground('incoming'))>=7 &&
      contrast(foreground('out-text'),themeBackground('outgoing'))>=7 &&
      contrast(foreground('out-time'),themeBackground('outgoing'))>=4.5 &&
      ['portal-rich-link','native-put','native-send'].every(id=>foreground(id)===rgb.link) &&
      contrast(rgb.link,themeBackground('outgoing'))>=4.5 &&
      themeBackground('native-code')===rgb.bg &&
      themeBackground('in-quote')!==themeBackground('incoming') &&
      themeBackground('out-quote')!==themeBackground('outgoing'),
      'graphite keeps both bubbles, timestamps, links, BBCode and quotes distinct and readable');
    check(searchBg(results)===rgb.panel && themeBackground('sidebar-header')===rgb.panel &&
      foreground('sidebar-link')===rgb.link && [upload,smiles,themeElement('file-popup'),reactionFixture]
        .every(node=>getComputedStyle(node).backgroundColor===rgb.panel) &&
      themeBackground('unrelated-popup')==='rgb(255, 255, 255)' &&
      getComputedStyle(themeElement('upload-image')).filter==='none',
      'graphite covers employee search, chat info, attachments and reactions without recoloring media or unrelated UI');
    compactBadgeWrap.classList.remove('--muted');
    check(badgeColors()[1]===rgb.action && contrast(...badgeColors())>=7,'unmuted compact counters use an accessible accent');
    compactBadgeWrap.classList.add('--muted');
    check(badgeColors()[1]==='rgb(73, 82, 101)' && contrast(...badgeColors())>=4.5,'muted compact counters keep a separate color');
    check(sliderCss(pollSlider,'body').backgroundColor===rgb.bg &&
      sliderCss(pollSlider,'.vote-creation-form__questions').borderRadius==='14px' &&
      sliderCss(resultSlider,'.vote-result__wrapper').backgroundColor===rgb.panel &&
      sliderCss(resultSlider,'.vote-result__btn').backgroundColor===rgb.action &&
      !otherSlider.contentDocument.getElementById('b24-poll-editor-dark-style') && questionField.value==='Test question' &&
      contrast(pollCss(1,'.vote__answer-percent').color,pollCss(1,'.vote__answer.--selected .vote__progress-bar-fill').backgroundColor)>=4.5 &&
      pollLabelMark('.vote__answer.--selected .vote__answer-text').includes('✓'),
      'graphite works on poll cards, editing and results without losing the draft or selected answer');
    let gifRoots;
    await waitFor(()=>{
      gifRoots=[document.querySelector('[data-betterbitrix-gif]'),root.querySelector('[data-betterbitrix-editor-gif]')]
        .map(host=>window.fixtureGifRoots.get(host));
      return gifRoots.every(Boolean);
    },'GIF shadow roots');
    check(gifRoots.every(shadow=>{
      const panelColor=getComputedStyle(shadow.querySelector('.panel'));
      const action=getComputedStyle(shadow.querySelector('button[type=submit]'));
      return panelColor.backgroundColor===rgb.panel && panelColor.colorScheme==='dark' &&
        action.backgroundColor===rgb.action && contrast(action.color,action.backgroundColor)>=7;
    }), 'both GIF controls share the graphite palette');
    themeToggle.click();
    check(palette.value==='graphite' && themeBackground('header')==='rgb(255, 255, 255)' &&
      gifRoots.every(shadow=>getComputedStyle(shadow.querySelector('.panel')).backgroundColor==='rgb(255, 255, 255)'),
      'sun restores the native theme and keeps the palette preference');
    themeToggle.click();
    check(isGraphite(),'moon reuses the saved graphite palette');
    const nativeControls=document.createElement('div');
    nativeControls.className='bx-im-textarea__container';
    const sendMarkup='<button type="button" class="bx-im-elements-send-button --user" style="background-color:#2fc6f6"';
    nativeControls.innerHTML=sendMarkup+' aria-label="Native send"></button>'+sendMarkup+
      ' disabled aria-label="Disabled send"></button><button type="button" class="ui-btn ui-btn-primary" style="background-color:#2fc6f6">'+
      '<span class="ui-btn-text">Continue</span></button>';
    native.closest('.bx-im-content-chat__container')?.append(nativeControls);
    if(!nativeControls.isConnected)document.body.append(nativeControls);
    const [nativeChatSend,nativeChatDisabled,nativeChatPrimary]=nativeControls.children;
    const unrelatedPrimary=document.createElement('button');
    unrelatedPrimary.className='ui-btn ui-btn-primary';unrelatedPrimary.style.backgroundColor='#2fc6f6';
    document.body.append(unrelatedPrimary);
    const nativeControlBg=node=>getComputedStyle(node).backgroundColor;
    const originalBlue='rgb(47, 198, 246)', blurple='rgb(88, 101, 242)', discordPanel='rgb(43, 45, 49)';
    let nativeControlsClicks=0; nativeChatSend.addEventListener('click',()=>nativeControlsClicks++);
    check(nativeControlBg(nativeChatSend)===originalBlue,'Graphite does not override native Bitrix action buttons');
    applyPalette('discord');
    check(JSON.parse(localStorage.getItem(paletteKey))==='discord' && themeBackground('chat')==='rgb(49, 51, 56)' &&
      themeBackground('header')===discordPanel && getComputedStyle(modal).backgroundColor===discordPanel &&
      getComputedStyle(timer.querySelector('.details')).backgroundColor===discordPanel &&
      getComputedStyle(reactionFixture).backgroundColor===discordPanel &&
      gifRoots.every(shadow=>nativeControlBg(shadow.querySelector('.panel'))===discordPanel),
      'Discord applies its own palette throughout chat, editor, timer, reactions and GIF controls');
    check(nativeControlBg(nativeChatSend)===blurple && getComputedStyle(nativeChatSend).backgroundImage.includes('data:image/svg+xml') &&
      nativeControlBg(nativeChatPrimary)===blurple && nativeControlBg(themeElement('sidebar-invite'))===blurple &&
      contrast(getComputedStyle(nativeChatPrimary.firstElementChild).color,blurple)>=4.5 &&
      contrast(foreground('portal-rich-link'),themeBackground('outgoing'))>=4.5 &&
      contrast(foreground('out-time'),themeBackground('outgoing'))>=4.5 &&
      nativeChatDisabled.disabled && nativeControlBg(nativeChatDisabled)==='rgb(56, 58, 64)' &&
      getComputedStyle(nativeChatDisabled).backgroundImage.includes('data:image/svg+xml') &&
      nativeControlBg(unrelatedPrimary)===originalBlue,
      'Discord distinguishes disabled Send from active chat actions and keeps text readable');
    nativeChatSend.click();
    check(nativeControlsClicks===1,'the recolored send button still uses the original click target');
    const discordCheck=getComputedStyle(pollFixture.querySelector('.vote__answer.--selected .vote__answer-text'),'::before');
    check(sliderCss(resultSlider,'.vote-result__btn').backgroundColor===blurple &&
      sliderCss(pollSlider,'.vote-creation-form__questions').backgroundColor===discordPanel &&
      contrast(discordCheck.color,discordCheck.backgroundColor)>=4.5 && questionField.value==='Test question',
      'both open poll sliders switch to Discord without resetting the draft');
    themeToggle.click();
    check(nativeControlBg(nativeChatSend)===originalBlue && palette.value==='discord','native appearance returns without forgetting Discord');
    themeToggle.click();
    check(nativeControlBg(nativeChatSend)===blurple,'moon remembers Discord and restores native button styling');

    const testButtons=document.createElement('div');
    testButtons.className='bx-im-textarea__container';
    testButtons.innerHTML='<div title="Отправить сообщение (Enter)" class="bx-im-elements-send-button --disabled --user" style="background:#2fc6f6"></div>'+
      '<div class="bx-call-pulse-animation__container"><div class="--ui-context-content-light bx-call-chat-header-call-button__scope bx-call-chat-header-call-button__container" style="background:#2fc6f6">'+
      '<div class="bx-call-chat-header-call-button__icon"></div><div class="bx-call-chat-header-call-button__text">Видеозвонок</div>'+
      '<div class="bx-call-chat-header-call-button__separator"></div><div class="bx-call-chat-header-call-button__chevron_container">'+
      '<div class="bx-call-chat-header-call-button__chevron"></div></div></div></div>'+
      '<div class="bx-im-list-container-recent__create-chat_icon" style="background:#2fc6f6"><div class="bx-im-list-container-recent__create-chat_icon_status --default"></div></div>';
    document.body.append(testButtons);
    const [portalSend,pulse,createChat]=testButtons.children;
    const call=pulse.firstElementChild;
    const hiddenCall=(wrapper,target)=>getComputedStyle(wrapper).display==='none' &&
      getComputedStyle(target).display==='none' && !wrapper.getClientRects().length;
    const glyph=node=>getComputedStyle(node).backgroundImage.includes('data:image/svg+xml');
    const cases=[
      ['classic','rgb(36, 55, 74)','rgb(50, 98, 139)'],
      ['graphite','rgb(41, 46, 55)',rgb.action],
      ['discord','rgb(56, 58, 64)',blurple],
      ['mint','rgb(34, 59, 62)','rgb(143, 240, 214)']
    ];
    for(const [name,disabledColor,actionColor] of cases){
      applyPalette(name);
      check(nativeControlBg(portalSend)===disabledColor && portalSend.classList.contains('--disabled') &&
        nativeControlBg(createChat)===actionColor && [portalSend,createChat].every(glyph) &&
        hiddenCall(pulse,call), name+' hides the call launcher and styles the remaining native controls');
    }
    let createClicks=0;
    createChat.addEventListener('click',()=>createClicks++);
    createChat.firstElementChild.click();
    check(createClicks===1,'new chat preserves its native click target');
    createChat.firstElementChild.classList.replace('--default','--loading');
    check(nativeControlBg(createChat)===originalBlue,'non-default create-chat indicators keep the portal appearance');
    createChat.firstElementChild.classList.replace('--loading','--default');
    const mintPanel='rgb(25, 46, 49)';
    check(themeBackground('header')===mintPanel && getComputedStyle(modal).backgroundColor===mintPanel &&
      getComputedStyle(timer.querySelector('.details')).backgroundColor===mintPanel &&
      nativeControlBg(reactionFixture)===mintPanel &&
      [upload,smiles,themeElement('file-popup')].every(node=>nativeControlBg(node)===mintPanel) &&
      sliderCss(resultSlider,'.vote-result__wrapper').backgroundColor===mintPanel &&
      sliderCss(pollSlider,'.vote-creation-form__questions').backgroundColor===mintPanel &&
      gifRoots.every(shadow=>nativeControlBg(shadow.querySelector('.panel'))===mintPanel) &&
      contrast(foreground('portal-rich-link'),themeBackground('outgoing'))>=4.5,
      'the restored Mint palette covers editor, settings, GIF, chat popups, polls and links');
    themeToggle.click();
    check([portalSend,createChat].every(node=>nativeControlBg(node)===originalBlue && !glyph(node)) &&
      hiddenCall(pulse,call) && palette.value==='mint', 'native mode restores colors while keeping the call launcher hidden');
    const replacementPulse=pulse.cloneNode(true);
    pulse.replaceWith(replacementPulse);
    const unrelatedPulse=document.createElement('div');
    unrelatedPulse.className='bx-call-pulse-animation__container';
    unrelatedPulse.innerHTML='<button type="button">Other call control</button>';
    testButtons.append(unrelatedPulse);
    const cleanWas=clean.checked;
    clean.checked=false; clean.dispatchEvent(new Event('change',{bubbles:true}));
    check(hiddenCall(replacementPulse,replacementPulse.firstElementChild) &&
      getComputedStyle(unrelatedPulse).display!=='none' &&
      getComputedStyle(timer.querySelector('#daily')).display!=='none',
      'a dynamically recreated launcher stays hidden with the clean header off, while other call controls are visible');
    clean.checked=cleanWas;clean.dispatchEvent(new Event('change',{bubbles:true}));
    themeToggle.click();
    check(nativeControlBg(createChat)==='rgb(143, 240, 214)', 'the moon restores the selected Mint palette');
    testButtons.remove();
    nativeControls.remove(); unrelatedPrimary.remove();

    applyPalette('classic');
    check(themeBackground('header')==='rgb(26, 40, 54)' &&
      sliderCss(resultSlider,'.vote-result__wrapper').backgroundColor==='rgb(26, 40, 54)' &&
      foreground('native-send')==='rgb(136, 203, 255)','returning to classic restores original theme in open windows');

    themeToggle.click();
    check(themeToggle.getAttribute('aria-pressed') === 'false' && JSON.parse(localStorage.getItem(themeKey)) === 'native' &&
      themeBackground('header') === 'rgb(255, 255, 255)' && getComputedStyle(themeElement('chat')).backgroundImage !== 'none',
      'sun restores the native chat colours and wallpaper immediately');
    check(foreground('portal-rich-link') === 'rgb(0, 96, 158)' &&
      getComputedStyle(themeElement('portal-action-link')).borderBottomColor === 'rgb(8, 98, 160)',
      'switching back restores the original rich link and native dotted action style');
    check(foreground('native-put') === 'rgb(0, 96, 158)' &&
      foreground('native-send') === 'rgb(0, 96, 158)' &&
      themeBackground('native-code') === 'rgb(239, 243, 249)',
      'light theme restores native BBCode action and code styles');
    check(getComputedStyle(reactionFixture).backgroundColor==='rgb(255, 255, 255)' &&
      getComputedStyle(reactionIcons[1],'::after').content===reactionGlyphs[1] &&
      getComputedStyle(sent).opacity==='0.45' && getComputedStyle(sent).filter==='none',
      'light theme keeps the new reaction icons but restores the native popup and status appearance');
    check(pollCss(0,'.bx-im-message-base__body').backgroundColor==='rgb(255, 255, 255)' &&
      pollCss(0,'.vote__question-text').color==='rgb(0, 0, 0)' &&
      pollCss(1,'.vote__progress-bar-fill').backgroundColor==='rgb(0, 255, 0)', 'poll light styling is restored when dark mode is off');
    check(sliderCss(pollSlider,'body').backgroundColor==='rgb(255, 255, 255)' && questionField.value==='Test question' &&
      pollSlider.contentDocument.querySelector('button[type=submit]').disabled, 'poll slider restores light and keeps the current draft and disabled submit');
    check(sliderCss(resultSlider,'.vote-result__wrapper').backgroundColor==='rgb(255, 255, 255)', 'poll results slider returns to light theme');
    pollSlider.remove();otherSlider.remove();resultSlider.remove();
    pollFixture.remove();
    reactionFixture.remove();
    statusFixture.remove();
    reactionBadge.remove();
    await waitFor(() => root.adoptedStyleSheets.length === 1, 'editor follows the system again in native mode');
    check(searchBg(searchShell) === 'rgb(255, 255, 255)' && searchBg(results) === 'rgb(255, 255, 255)' &&
      searchForeground('.bx-im-search-item__item-text') === 'rgb(153, 153, 153)',
      'sun restores the native employee search appearance');
    check(themeBackground('sidebar') === 'rgb(239, 247, 250)' && themeBackground('sidebar-header') === 'rgb(255, 255, 255)' &&
      foreground('sidebar-title') === 'rgb(83, 98, 115)' && getComputedStyle(secondLevel).backgroundColor === 'rgb(255, 255, 255)' &&
      linkCardBackground() === 'rgb(255, 255, 255)',
      'sun restores the native sidebar and media panels');
    check([upload,smiles,themeElement('file-popup'),themeElement('upload-field'),themeElement('unrelated-popup')]
      .every(node => getComputedStyle(node).backgroundColor === 'rgb(255, 255, 255)') &&
      foreground('file-title') === 'rgb(51, 51, 51)', 'sun restores the native popup surfaces and colors');
    check(themeBackground('start-shell') === 'rgb(220, 220, 220)' &&
      getComputedStyle(themeElement('start')).backgroundImage.includes('linear-gradient') &&
      foreground('start-title') === 'rgb(83, 98, 115)' && getComputedStyle(themeElement('start-image')).filter === 'none',
      'sun restores the native empty screen and original artwork');
    check(themeBackground('out-quote') === 'rgb(255, 255, 255)' && themeBackground('scroll') === 'rgb(255, 255, 255)' &&
      getComputedStyle(themeElement('scroll-icon'),'::after').content === 'none' &&
      fill('portal-in') === 'rgb(51, 51, 51)' && fill('portal-in-time') === 'rgb(51, 51, 51)' &&
      getComputedStyle(themeElement('portal-in-time')).opacity === '0.5' &&
      foreground('in-text') === 'rgb(51, 51, 51)' &&
      getComputedStyle(bar).backgroundColor === 'rgba(0, 0, 0, 0)',
      'native color mode restores the original text without changing the clean header');
    sessionStorage.removeItem(reloadKey);
    check(Math.abs(center() - savedPosition.center) < 1 && Math.abs(barBounds().top - savedPosition.top) < 1,
      'refresh restores the exact horizontal position without moving the header vertically');
    grip.setPointerCapture = () => {};
    const edgeX = center(), edgeY = barBounds().top;
    px('pointerdown', edgeX, edgeY);
    px('pointermove', -innerWidth, edgeY);
    px('pointerup', -innerWidth, edgeY);
    const calendarRight = cal().getBoundingClientRect().right;
    check(barBounds().left >= calendarRight + 7 && barBounds().left < calendarRight + 10,
      'dragging to the left cannot cover the calendar');
    settings.click();
    check(details.getBoundingClientRect().left >= 7 && details.getBoundingClientRect().right <= innerWidth - 7,
      'settings stay fully inside the viewport when the timer is at the edge');
    settings.click();
    const beforeKey = center();
    key('ArrowRight');
    check(Math.abs(center() - beforeKey - 16) < 1, 'focused grip supports horizontal keyboard movement');
    key('Home');
    check(layout().headerX === .5 && Math.abs(center() - innerWidth/2) < 1, 'Home restores and saves the centered position');
    const base = barBounds();
    check(base.top >= 4 && base.bottom <= 45 && base.left >= 0 && base.right <= innerWidth &&
      Math.abs((base.left + base.right) / 2 - innerWidth / 2) <= 1 && details.hidden,
      'timer begins as one centered header row with no panel over the content');
    for(const button of [settings, themeToggle, calendar, timer.querySelector('#primary'), timer.querySelector('#quickAdd')]) {
      const box = button.getBoundingClientRect();
      check(box.top >= base.top && box.bottom <= base.bottom, 'header actions remain on the same row');
    }
    settings.click();
    check(!settingsPane.hidden && !details.hidden && details.getBoundingClientRect().top > base.bottom &&
      settings.getAttribute('aria-expanded') === 'true' && Math.abs(barBounds().top - base.top) <= 1,
      'settings drop below the timer without shifting it');
    settings.focus();
    settings.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    check(settingsPane.hidden && timer.activeElement === settings, 'Escape closes settings and restores focus');
    calendar.click();
    check(!timer.querySelector('#meetingsPane').hidden && settingsPane.hidden, 'calendar uses the same flyout');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    check(timer.querySelector('#meetingsPane').hidden && details.hidden, 'outside click closes the flyout');
    await waitFor(() => timer.querySelector('#meetingsStatus').textContent !== 'Загружаю календарь…', 'calendar mock completes');
    for(let i=requests.length-1;i>=0;i--) if(requests[i].method.startsWith('calendar.')) requests.splice(i,1);
    const spacer = document.createElement('div');
    spacer.style.cssText = 'height:160vh;pointer-events:none';
    document.body.append(spacer);
    window.scrollTo(0, 120);
    check(window.scrollY > 0 && Math.abs(barBounds().top - base.top) <= 1, 'header row remains fixed while scrolling');
    window.scrollTo(0, 0);
    spacer.remove();
    const timerKey = timerPrefix + '72:workTimer';
    const savedTimer = JSON.stringify({ status: 'running', task: { id: 21, title: 'Fixture' }, startedAt: Date.now() });
    localStorage.setItem(timerKey, savedTimer);
    await waitFor(() => /^\d{2}:\d{2}:\d{2}$/.test(timer.querySelector('#primaryText').textContent) &&
      !timer.querySelector('#pause').hidden, 'running timer and pause are visible in the header');
    check(timer.querySelector('#primary').getAttribute('aria-label') === 'Завершить рабочий день' &&
      barBounds().bottom <= 45, 'elapsed time remains in the single row');
    hideTimer.click();
    check(panel.hidden && !restoreTimer.hidden && timerHost.offsetWidth <= 28 && layout().hidden &&
      localStorage.getItem(timerKey) === savedTimer && timer.activeElement === restoreTimer,
      'hiding leaves one tiny restore target and preserves a running timer');
    restoreTimer.click();
    check(!panel.hidden && restoreTimer.hidden && !layout().hidden && timer.activeElement === hideTimer,
      'clicking the dot restores the panel and moves keyboard focus back');
    localStorage.removeItem(timerKey);
    const warningKey = timerPrefix + '72:journal';
    hideTimer.click();
    localStorage.setItem(warningKey, JSON.stringify({ '2026-01-01': { status: 'pending', taskId: 21 } }));
    await waitFor(() => !panel.hidden && !timer.querySelector('#resolve').hidden,
      'restore hidden timer for an unresolved record');
    check(hideTimer.disabled, 'pending time write cannot be hidden behind the dot');
    localStorage.removeItem(warningKey);
    const learnKey = timerPrefix + 'learnMessage';
    const learned = 'Настроено. Сегодняшние 8 часов уже записаны вручную. Кнопка доступна со следующего дня.';
    const timerStatus = () => timer.querySelector('#status').textContent;
    localStorage.setItem(learnKey, JSON.stringify({ uid: 72, text: learned, expiresAt: Date.now() + 2000 }));
    await waitFor(() => timerStatus() === learned, 'the fresh setup confirmation is shown');
    localStorage.setItem(learnKey, JSON.stringify({ uid: 72, text: learned, expiresAt: Date.now() - 10 }));
    await waitFor(() => timerStatus() !== learned, 'expired setup confirmation is dismissed');
    localStorage.setItem(learnKey, JSON.stringify({ uid: 72, text: learned }));
    await new Promise(resolve => setTimeout(resolve, 290));
    check(timerStatus() !== learned, 'the legacy saved setup confirmation does not reappear');
    localStorage.removeItem(learnKey);
    const bridge = await window.__betterBitrixDesktop.execute('state');
    check(bridge.uid === 72, 'the existing Portable browser runtime retains its session');
    check(document.querySelectorAll('[data-betterbitrix-editor="launch"]').length === 1, 'one installed userscript adds one editor button');
    const getLauncher = () => document.querySelector('[data-betterbitrix-editor="launch"]');
    const oldRow = document.querySelector('.bx-im-textarea__bottom');
    const icon = getLauncher().shadowRoot.querySelector('button');
    check(getLauncher().parentElement === oldRow && oldRow.firstElementChild === getLauncher() &&
      getLauncher().nextElementSibling.matches('.bx-im-textarea__icon') && !icon.textContent &&
      icon.querySelector('svg') && icon.getAttribute('aria-haspopup') === 'dialog' &&
      getComputedStyle(icon).color === 'rgb(189, 193, 198)' && icon.getBoundingClientRect().width === 24,
      'icon-only launcher is aligned at the left of the native chat controls');
    const newRow = oldRow.cloneNode(false);
    newRow.append(...[...oldRow.children].filter(child => child !== getLauncher()));
    oldRow.replaceWith(newRow);
    await waitFor(() => getLauncher()?.parentElement === newRow, 'launcher moves to the replaced chat toolbar');
    newRow.remove();
    await waitFor(() => getLauncher()?.shadowRoot.querySelector('button').textContent === 'Редактор',
      'legacy launcher remains available without the toolbar');
    native.parentElement.after(newRow);
    await waitFor(() => getLauncher()?.parentElement === newRow, 'restore icon when chat toolbar reappears');
    check(document.querySelectorAll('[data-betterbitrix-editor="launch"]').length === 1,
      'replacing or restoring the toolbar does not duplicate the launcher');
    native.value = 'Штатный черновик';
    await open();
    check(canvas.textContent === native.value, 'opens existing native draft');
    const closeButton = root.querySelector('[data-action="close"]');
    const closeBounds = closeButton.getBoundingClientRect();
    const settingsButton = root.querySelector('[data-action="settings"]');
    const settingsBounds = settingsButton.getBoundingClientRect();
    check(closeButton.getAttribute('aria-label') === 'Закрыть' && closeBounds.top === settingsBounds.top &&
      closeBounds.height === settingsBounds.height && closeBounds.width >= 36 &&
      getComputedStyle(closeButton).backgroundColor !== getComputedStyle(settingsButton).backgroundColor,
      'the close button is accessible, aligned with settings and visibly accented');
    act('close');
    check(!modal.open && !sends, 'the close button dismisses the editor without sending');
    await open();
    act('source');
    source.select();
    check(!root.querySelector('[data-action="copy"]') && !source.hidden && root.activeElement === source &&
      source.value === native.value && source.selectionStart === 0 && source.selectionEnd === source.value.length,
      'BBCode remains selectable in its tab without a separate copy button');
    setSource('Важное');
    select(textIn(canvas, 'Важное'), 0, 'Важное'.length);
    act('bold');
    check(read() === '[b]Важное[/b]', 'visual bold serializes', canvas.innerHTML);
    act('undo');
    check(read() === 'Важное', 'undo keeps visual edits in history', canvas.innerHTML);
    act('redo');
    check(read() === '[b]Важное[/b]', 'redo restores format', canvas.innerHTML);

    const editorScroll = root.querySelector('.center');
    const editorControls = root.querySelector('.mode-switch');
    const contextBar = root.querySelector('.selection-toolbar');
    setSource(Array.from({ length: 80 }, (_, i) => `Абзац ${i + 1}`).join('\n'));
    editorScroll.scrollTop = 0;
    const controlsTop = editorControls.getBoundingClientRect().top;
    editorScroll.scrollTop = editorScroll.scrollHeight;
    check(editorScroll.scrollTop > 100 && Math.abs(editorControls.getBoundingClientRect().top - controlsTop) < 2 &&
      editorControls.getBoundingClientRect().bottom < root.querySelector('footer').getBoundingClientRect().top,
      'editor controls stay visible while scrolling a long draft');
    select(textIn(canvas, 'Абзац 80'), 0, 'Абзац 80'.length);
    await waitFor(() => !contextBar.hidden, 'formatting bar follows a real selection on a scrolled draft');
    const float = contextBar.getBoundingClientRect(), leftPane = root.querySelector('.editor-main').getBoundingClientRect();
    check(float.left >= leftPane.left && float.right <= leftPane.right &&
      float.top >= root.querySelector('.center').getBoundingClientRect().top &&
      float.bottom <= root.querySelector('footer').getBoundingClientRect().top,
      'selection tools stay inside the visible editor rather than occupying a header row');
    act('italic');
    check(read().endsWith('[i]Абзац 80[/i]'), 'contextual toolbar formats the end of a long draft');
    setSource('[b]Важное[/b]');
    const beforeClear = read();
    const clearEditor = root.querySelector('[data-action="clear-editor"]');
    act('clear-editor');
    check(read() === '' && clearEditor.disabled && native.value === 'Штатный черновик' && !sends,
      'clear empties only the visual editor and does not send anything');
    act('undo');
    check(read() === beforeClear && !clearEditor.disabled, 'clear can be undone with all formatting intact');
    act('source');
    act('clear-editor');
    check(source.value === '' && root.activeElement === source, 'clear also works in the BBCode tab');
    source.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    check(source.value === beforeClear, 'keyboard undo restores the cleared BBCode exactly');
    act('visual');

    select(textIn(canvas.querySelector('b, strong, [style*="font-weight"]'), 'Важное'), 0, 'Важное'.length);
    const styleMenu = root.querySelector('.style-menu');
    styleMenu.querySelector('summary').click();
    const fontSizes = [...styleMenu.querySelectorAll('.style-option span')].map(sample => getComputedStyle(sample).fontSize);
    check(styleMenu.open && fontSizes.join() === '15px,24px,18px,12px', 'style menu renders a live sample for each paragraph style');
    check(styleMenu.querySelectorAll('.size-option').length === 23, 'all manual font sizes have live samples');
    styleMenu.querySelector('[data-style="30"]').click();
    check(read().includes('[size=30]'), 'exact visual font size serializes', canvas.innerHTML);
    const textNode = textIn(canvas.querySelector('[style*="30px"]'), 'Важное');
    select(textNode, 0, textNode.length);
    act('palette');
    check(!root.querySelector('.palette').hidden && root.querySelectorAll('button[data-action="swatch"]').length === 5, 'palette exposes five semantic colors');
    root.querySelector('.hex').value = '#A1B2C3';
    act('color');
    check(read().includes('[color=#A1B2C3]'), 'hex color serializes', canvas.innerHTML);
    const colored = textIn(canvas, 'Важное');
    select(colored, 0, colored.length);
    act('palette');
    act('swatch');
    check(read().includes('[color=#4799DC]'), 'swatch applies its HEX value', canvas.innerHTML);
    const formatted = textIn(canvas, 'Важное');
    select(formatted, formatted.length);
    enter();
    document.execCommand('insertText', false, 'Обычный абзац');
    check(read().endsWith('\nОбычный абзац'), 'Enter after formatted text starts a plain paragraph', canvas.innerHTML);
    select(textIn(canvas, 'Важное'), 0);
    chooseStyle('normal');
    check(read() === 'Важное\nОбычный абзац', 'ordinary paragraph style clears formatting from the existing line', canvas.innerHTML);

    setSource('>> Строка');
    select(textIn(canvas, 'Строка'), 'Строка'.length);
    enter();
    enter();
    document.execCommand('insertText', false, 'Вне цитаты');
    check(read() === '>> Строка\nВне цитаты', 'second Enter leaves the quote', canvas.innerHTML);
    setSource('');
    choose('Пресет', 'callout:important');
    check(read().includes('>>[color=#D49B32][b]⚠ ВАЖНО[/b][/color]\n>>Пояснение'), 'important callout is a native multiline quote with its icon and color');
    select(textIn(canvas, 'Пояснение'), 0);
    choose('Пресет', 'callout:decision');
    check(read().includes('>>[color=#36A269][b]РЕШЕНИЕ[/b][/color]\n>>Пояснение'), 'callout type changes while its description stays');
    setSource('');
    choose('Пресет', 'template:review');
    check(read().includes('[size=24][b]Ревью[/b][/size]') && read().includes('Критерии результата'), 'P0 message template is editable BBCode');
    setSource('');
    choose('Пресет', 'example:comparison');
    await waitFor(() => canvas.querySelector('.is-cover'), 'comparison example cover');
    check([...canvas.querySelectorAll('.media-list')].map(list => list.querySelectorAll('img').length).join() === '1,2,1' &&
      canvas.querySelectorAll('.quote').length === 2, 'visual comparison is a one-click cover, gallery, single image and callout');
    check(read().includes('[color=#D95B5B][b]BEFORE[/b][/color] / [color=#36A269][b]AFTER[/b][/color]'), 'comparison labels use semantic color without spacer padding');
    setSource('');
    choose('Пресет', 'example:product');
    check(canvas.querySelectorAll('.media-list.thumbnails img').length === 3 && canvas.querySelectorAll('.quote').length === 8 &&
      canvas.querySelectorAll('a[href^="https://www.figma.com"]').length === 1, 'product example renders thumbnails, callouts and links');
    act('preview');
    check(preview.querySelector('.media-list.thumbnails img').style.maxHeight === '100px', 'thumbnails remain small in preview');
    act('visual');
    check(read().includes('[size=28][b]А что, если Битрикс\nможет быть удобным?[/b][/size]'), 'the multiline title is preserved in outgoing source');
    setSource('Строка один\nСтрока два\n\nПосле цитаты');
    const firstLine = textIn(canvas, 'Строка один');
    const secondLine = textIn(canvas, 'Строка два');
    selectBetween(firstLine, 0, secondLine, secondLine.length);
    act('quote');
    check(read() === '>> Строка один\n>> Строка два\n\nПосле цитаты', 'multiline quote keeps paragraph boundaries', canvas.innerHTML);
    act('preview');
    check(preview.querySelectorAll('.quote').length === 2, 'preview groups the quoted lines');
    act('visual');
    const labels = textIn(canvas, 'После цитаты');
    select(labels, 0, labels.length);
    act('link');
    urlForm('https://example.test/guide');
    check(read().endsWith('[url=https://example.test/guide]После цитаты[/url]'), 'selected text becomes a link', canvas.innerHTML);
    select(textIn(canvas, 'После цитаты'), 3);
    act('link');
    check(root.querySelector('input[aria-label="Адрес ссылки"]').value === 'https://example.test/guide', 'editing a link reads the current address');
    urlForm('https://example.test/new-guide');
    check(read().endsWith('[url=https://example.test/new-guide]После цитаты[/url]'), 'link editing replaces the existing link', canvas.innerHTML);

    setSource(`До\n${pictureA}\n${pictureA} ${pictureB}\n${pictureB}\nПосле`);
    check([...canvas.querySelectorAll('.media-list')].map(node => node.querySelectorAll('img').length).join() === '1,2,1', 'single, grouped and separate image rows');
    act('preview');
    check(preview.querySelectorAll('img').length === 4, 'preview uses original image URLs');
    const wide = preview.getBoundingClientRect().width;
    act('narrow');
    await waitFor(() => preview.getBoundingClientRect().width <= Math.min(wide, 300) + 1, 'narrow preview width');
    check(preview.hasAttribute('data-narrow'), 'narrow preview changes the actual layout width');
    check(preview.querySelectorAll('a[href]')[0].href === pictureA, 'original opens from preview');
    act('visual');

    setSource(cover);
    await waitFor(() => canvas.querySelector('.is-cover'), 'wide cover recognition');
    check(canvas.querySelector('.media-layout').textContent === 'Широкая обложка', 'wide single image becomes a visible cover');
    act('append-row');
    urlForm(pictureB);
    check(canvas.querySelector('.media-list.gallery')?.querySelectorAll('img').length === 2, 'add to row creates a gallery without editing source');
    act('split-row');
    check(canvas.querySelectorAll('.media-list.single').length === 2, 'gallery splits into large separate rows');
    act('caption-row');
    check(read().includes('[size=12]Подпись[/size]'), 'image caption follows its row');
    setSource(`${cover}\n${pictureA}\n${pictureB}`);
    const [dragged, , destination] = canvas.querySelectorAll('.media-list img');
    const drag = new DataTransfer();
    dragged.dispatchEvent(new DragEvent('dragstart', { dataTransfer: drag, bubbles: true }));
    destination.dispatchEvent(new DragEvent('drop', {
      dataTransfer: drag, bubbles: true, cancelable: true, clientX: destination.getBoundingClientRect().right
    }));
    check(read() === `${pictureA}\n${pictureB}\u2003${cover}`, 'dropping beside an image forms a gallery in visual order');
    act('remove-image');
    check(read() === `${pictureA}\n${cover}`, 'removing one image in a gallery preserves its neighbour');

    setSource('Абзац');
    select(textIn(canvas, 'Абзац'), 5);
    act('media');
    urlForm(pictureA + ' ' + pictureB);
    check(canvas.querySelectorAll('.media-list img').length === 2, 'URL form inserts an image row', canvas.innerHTML);
    const withUrls = read();
    check(withUrls.split('\n')[1] === pictureA + '\u2003' + pictureB, 'URL row stays separate from paragraph', withUrls);
    act('remove-row');
    check(!canvas.querySelector('.media-row'), 'image row is removable');
    act('undo');
    check(Boolean(canvas.querySelector('.media-row')), 'image row removal is undoable');
    setSource('НачалоКонец');
    select(textIn(canvas, 'НачалоКонец'), 'Начало'.length);
    const pasteUrls = new DataTransfer();
    pasteUrls.setData('text/plain', pictureA + '\u2003' + pictureB);
    canvas.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasteUrls, bubbles: true, cancelable: true }));
    const split = read();
    check(split === `Начало\n${pictureA}\u2003${pictureB}\nКонец`, 'pasted URLs keep the text before and after the gallery', split);
    const markup = new DataTransfer();
    markup.setData('text/html', '<img src="bad"><strong>Injected</strong>');
    const htmlDrop = new DragEvent('drop', { dataTransfer: markup, bubbles: true, cancelable: true });
    canvas.dispatchEvent(htmlDrop);
    check(htmlDrop.defaultPrevented && !canvas.textContent.includes('Injected'), 'dropped HTML cannot enter visual field');
    setSource('');
    act('source');
    const sourcePaste = new DataTransfer();
    const escape = String.fromCharCode(92);
    sourcePaste.setData('text/plain', ['[size=20][b]Из чата[/b][/size]', '', escape + '>>Цитата', '[URL=https' + escape + '://www' + escape + '.example.test]Ссылка[/URL]'].join(escape + '\n'));
    source.dispatchEvent(new ClipboardEvent('paste', { clipboardData: sourcePaste, bubbles: true, cancelable: true }));
    act('visual');
    check(canvas.querySelector('.quote')?.textContent === 'Цитата' && canvas.querySelector('a').href === 'https://www.example.test/',
      'BBCode paste handles chat escapes for URLs, newlines and quotes');
    setSource('');
    act('media');
    const thumbnailOption = root.querySelector('input[aria-label="Миниатюры"]');
    thumbnailOption.checked = true;
    thumbnailOption.dispatchEvent(new Event('change'));
    urlForm(pictureA + ' ' + pictureB);
    check(canvas.querySelectorAll('.media-list.thumbnails img').length === 2 && read().includes(`[icon=${pictureA} size=100]`),
      'thumbnail rows can be created through the visual image dialog');

    setSource('Вложения');
    select(textIn(canvas, 'Вложения'), 8);
    fileEvent('paste');
    check(canvas.querySelectorAll('.media-list img').length === 1, 'paste shows the local original');
    select(canvas, canvas.childNodes.length);
    fileEvent('drop');
    check(canvas.querySelectorAll('.media-list img').length === 2, 'drop inserts a second local file', canvas.innerHTML);
    act('apply');
    check(modal.open && native.value === 'Штатный черновик' && status().includes('Загрузите'), 'unfinished files cannot enter composer', status());
    act('close');
    const persisted = await readStoredDraft('72:chat501');
    check(persisted.files.length === 2 && persisted.files.every(([, local]) => local.file instanceof File && local.file.name === 'capture.png'), 'IndexedDB stores the original files in the scoped draft');
    await open();
    check(canvas.querySelectorAll('img').length === 2, 'draft restores original files');

    setFolder('317');
    check(root.querySelector('#editor-settings').hidden && !root.querySelector('[data-action=upload]').hidden &&
      localStorage.getItem('betterbitrix-editor:settings:72')?.includes('317'), 'Disk folder is saved as an account setting');
    await waitFor(() => requests.length === 1 && root.querySelector('[data-action=apply]').disabled, 'automatic upload begins after setting the folder');
    act('close');
    check(!modal.open, 'editor can close during an active upload');
    await open();
    await waitFor(() => !canvas.querySelector('button[data-action=resolve]') && !root.querySelector('[data-action=apply]').disabled, 'disk links resolve automatically');
    check(requests.length === 2 && requests.every(request => request.method === 'disk.folder.uploadfile'), 'each image is uploaded once across reopening');
    const diskText = read();
    check(diskText.includes('/disk/showFile/101/?signature=fixture') &&
      diskText.includes(uploadedDownload) && !diskText.includes('local-image'),
      'both links are visible in BBCode without manual entry', diskText);
    act('apply');
    check(!modal.open && inputs === 1 && sends === 0, 'ordinary composer receives input without clicking send');
    check(native.value.includes('/disk/showFile/101/?signature=fixture') && native.value.includes(uploadedDownload) && !native.value.includes('auth='), 'handoff includes only recipient image links', native.value);
    check((await readStoredDraft('72:chat501'))?.handoff === native.value, 'handoff keeps a recoverable draft before a native send is confirmed');

    await open();
    setSource('Иная версия');
    native.value = 'Новая версия штатного поля';
    act('apply');
    check(modal.open && native.value === 'Новая версия штатного поля' && status().includes('черновик изменился'), 'native draft conflict is protected');
    document.querySelector('section').dataset.dialogId = 'chat502';
    act('apply');
    check(modal.open && inputs === 1 && status().includes('Диалог или поле изменились'), 'handoff is blocked after chat changes');
    act('close');
    await open();
    check(canvas.textContent === 'Новая версия штатного поля', 'another chat never restores the earlier draft');
    act('settings');
    check(root.querySelector('.folder').value === '317', 'another chat on the same account uses the saved folder');
    act('settings-close');
    act('close');
    const oldImage = crypto.randomUUID();
    await readStoredDraft('72:chat509', {
      base: '', text: `Старый черновик\n[[local-image:${oldImage}]]`,
      files: [[oldImage, { file: image, diskId: '140', error: 'Старая ошибка адреса просмотра' }]]
    });
    document.querySelector('section').dataset.dialogId = 'chat509';
    native.value = '';
    await open();
    await waitFor(() => canvas.querySelector('a[href*="/disk/downloadFile/140/"]'), 'recover old uploaded file via download endpoint');
    check(requests.length === 3 && requests[2].method === 'disk.file.get' && requests[2].params.id === 140 &&
      canvas.querySelector('a[href*="/disk/downloadFile/140/"]').href.endsWith('/disk/downloadFile/140/?&ncc=1&filename=Saved+screenshot.png'),
      'an existing Disk ID resolves via its saved name without a duplicate upload');
    select(canvas, canvas.childNodes.length);
    fileEvent('paste');
    await waitFor(() => canvas.querySelector('a[href*="/disk/showFile/103/"]'), 'upload a freshly pasted file with saved settings');
    check(requests.filter(request => request.method === 'disk.folder.uploadfile').length === 3 &&
      read().includes('/disk/showFile/103/'), 'configured folder starts upload immediately on paste');
    act('close');
    native.value = 'Новая версия штатного поля';
    document.querySelector('section').removeAttribute('data-dialog-id');
    native.__vueParentComponent = { props: { dialogId: 'chat503' } };
    await open();
    check(root.querySelector('button[data-action="apply"]').textContent === 'В поле чата', 'the native component dialog id identifies a chat without DOM attributes');
    act('close');
    delete native.__vueParentComponent;
    await open();
    check(root.querySelector('button[data-action="apply"]').textContent === 'В поле чата' &&
      !status().includes('Идентификатор') && root.querySelector('[data-action=send]').hidden,
      'unknown dialog offers manual native send without a second transfer confirmation');
    setFolder('');
    setSource('Текст со скриншотом');
    select(textIn(canvas, 'Текст со скриншотом'), 'Текст со скриншотом'.length);
    fileEvent('paste');
    act('close');
    await open();
    setSource('Отдельный черновик');
    act('close');
    const trashImage = crypto.randomUUID();
    const trashKey = `unbound:72:${crypto.randomUUID()}`;
    const otherAccountKey = `unbound:73:${crypto.randomUUID()}`;
    await readStoredDraft(trashKey, {
      base: '', text: `[[local-image:${trashImage}]]`, updatedAt: Date.now(),
      files: [[trashImage, { file: image }]]
    });
    await readStoredDraft(otherAccountKey, { base: '', text: 'Черновик другого аккаунта' });
    await open();
    setSource('Текущий текст');
    const savedPicker = root.querySelector('.draft-picker');
    const summary = savedPicker.querySelector('summary');
    const list = savedPicker.querySelector('ul');
    const rowByText = text => [...list.children].find(row => row.firstElementChild.textContent.includes(text));
    summary.click();
    const trash = rowByText('Изображения');
    check(savedPicker.open && list.childElementCount === 3 && rowByText('Текст со скриншотом') && trash,
      'multiple drafts with unknown dialogs remain available after closing');
    check(!list.textContent.includes('local-image') && !rowByText('Черновик другого аккаунта'),
      'image-only drafts have a readable label and other accounts are absent');
    const removeTrash = trash.querySelector('[data-action="delete-draft"]');
    if (matchMedia('(hover: hover)').matches && !trash.matches(':hover')) {
      check(getComputedStyle(removeTrash).opacity === '0', 'delete stays hidden until the row is hovered or focused');
    }
    removeTrash.focus();
    check(getComputedStyle(removeTrash).opacity === '1', 'keyboard focus reveals the delete button');
    removeTrash.click();
    await waitFor(async () => !rowByText('Изображения') && !await readStoredDraft(trashKey), 'remove the selected draft from IndexedDB');
    check(savedPicker.open && list.childElementCount === 2 && list.contains(root.activeElement) &&
      canvas.textContent === 'Текущий текст' && (await readStoredDraft(otherAccountKey))?.text === 'Черновик другого аккаунта',
      'deleting one draft leaves the other account and the active draft intact and moves focus within the list');
    modal.dispatchEvent(new Event('cancel', { cancelable: true }));
    check(modal.open && !savedPicker.open && root.activeElement === summary, 'Escape closes the draft list and keeps the editor open');
    act('close');
    await open();
    summary.click();
    const selectedDraft = rowByText('Текст со скриншотом');
    check(list.childElementCount === 3 && !rowByText('Изображения') && rowByText('Текущий текст') && selectedDraft,
      'the deleted draft stays gone after reopening and the active draft was saved');
    selectedDraft.querySelector('[data-action="pick-draft"]').click();
    await waitFor(() => canvas.textContent.includes('Текст со скриншотом') && canvas.querySelector('img'), 'restore unbound text and file');
    act('apply');
    check(modal.open && inputs === 1, 'unresolved local images require choosing an attachment or transferring the text');
    act('native-image');
    await waitFor(() => !modal.open, 'prepared native attachment');
    check(inputs === 2 && native.value.trim() === 'Текст со скриншотом' && clipboard.image?.type === 'image/png' && sends === 0,
      'PNG fallback keeps the screenshot in the clipboard and fills the active composer');
    check(root.querySelector('.handoff-notice').textContent.includes('Ctrl+V'), 'attachment guidance remains visible after closing the editor');
    document.querySelector('section').dataset.dialogId = 'chat504';
    native.value = '';
    await open();
    setSource('Сохранённая копия');
    act('apply');
    check(!modal.open && native.value === 'Сохранённая копия', 'a known chat receives the native draft');
    native.value = '';
    await open();
    check(!canvas.textContent && !root.querySelector('[data-action="recover"]').hidden, 'an earlier handoff does not prefill a new message');
    act('recover');
    check(canvas.textContent === 'Сохранённая копия', 'the earlier handoff can be recovered explicitly');
    act('close');
    for (const [chat, example, expected] of [
      ['chat505', 'comparison', /Два варианта исполнения[\s\S]*BEFORE[\s\S]*КЛЮЧЕВАЯ МЫСЛЬ/],
      ['chat506', 'product', /может быть удобным\?[\s\S]*\[icon=[^\]]+size=100[\s\S]*Изучить документацию/]
    ]) {
      document.querySelector('section').dataset.dialogId = chat;
      native.value = '';
      await open();
      choose('Пресет', 'example:' + example);
      act('apply');
      check(!modal.open && expected.test(native.value) && sends === 0, 'worked example transfers to the native composer: ' + example);
    }
    document.querySelector('section').dataset.dialogId = 'chat507';
    native.value = '';
    await open();
    setSource('Подтверждённое сообщение');
    act('apply');
    const sentText = native.value;
    const event = { chatId: 507, dialogId: 'chat507', message: { id: 473, senderId: 72, text: sentText } };
    window.receiveChatMessage({ ...event, chatId: 508, dialogId: 'chat508' });
    window.receiveChatMessage({ ...event, message: { ...event.message, text: 'Чужой текст' } });
    check((await readStoredDraft('72:chat507'))?.handoff === sentText, 'unrelated server events do not clear a draft');
    window.receiveChatMessage(event);
    await waitFor(async () => !await readStoredDraft('72:chat507'), 'matching server event consumed');
    check(!await readStoredDraft('72:chat507'), 'confirmed native send clears the matching draft');
    const blocked = crypto.randomUUID();
    await readStoredDraft('72:chat510', {
      base: '', text: `Текст со вложением\n[[local-image:${blocked}]]`,
      files: [[blocked, { file: image, diskId: '141' }]]
    });
    document.querySelector('section').dataset.dialogId = 'chat510';
    native.value = '';
    await open();
    await waitFor(() => canvas.querySelector('[data-action=disk-attachment]'), 'native attachment fallback if both URLs fail');
    act('disk-attachment');
    check(canvas.querySelector('[data-disk-attachment="141"]') && read().startsWith('[disk=141]\nТекст со вложением'),
      'the existing Disk file becomes a native attachment without reupload');
    act('apply');
    check(!modal.open && native.value.startsWith('[disk=141]\nТекст со вложением') &&
      requests.filter(request => request.method === 'disk.folder.uploadfile').length === 3 && sends === 0,
      'native attachment transfers to the composer when inline preview is unavailable');

    const section = native.closest('section');
    const nativeSend = document.querySelector('#native-send');
    native.parentElement.append(nativeSend);
    nativeSend.title = 'Отправить сообщение (Enter)';
    const applyFromEditor = root.querySelector('[data-action=apply]');
    const sendFromEditor = root.querySelector('[data-action=send]');
    section.removeAttribute('data-dialog-id');
    native.value = '';
    await open();
    setSource('Перенос без идентификатора');
    applyFromEditor.click();
    check(!modal.open && native.value === 'Перенос без идентификатора' && sends === 0,
      'one click moves text to the original native field even without a dialog id');

    const component = { props: { dialogId: 'chat511' }, subTree: { el: native.parentElement, children: [{ el: native }] } };
    section._vnode = { el: native.parentElement, component };
    native.value = '';
    await open();
    check(!sendFromEditor.hidden, 'production Vue chat context enables sending from the editor');
    setSource('Отправка из редактора');
    nativeSend.disabled = true;
    native.addEventListener('input', () => queueMicrotask(() => { nativeSend.disabled = false; }), { once: true });
    let clickedText;
    nativeSend.addEventListener('click', () => { clickedText = native.value; }, { once: true });
    sendFromEditor.click();
    sendFromEditor.click();
    await waitFor(() => sends === 1, 'single native send after the input update');
    check(!modal.open && clickedText === 'Отправка из редактора' && sends === 1,
      'one explicit editor click sends the completed message through the native button');
    check((await readStoredDraft('72:chat511'))?.handoff === clickedText, 'draft is retained until the send receipt arrives');
    window.receiveChatMessage({ chatId: 511, dialogId: 'chat511', message: { id: 474, senderId: 72, text: clickedText } });
    await waitFor(async () => !await readStoredDraft('72:chat511'), 'matching direct send receipt');

    component.props.dialogId = 'chat512';
    native.value = '';
    await open();
    setSource('Сообщение в другой чат');
    native.addEventListener('input', () => queueMicrotask(() => { component.props.dialogId = 'chat513'; }), { once: true });
    sendFromEditor.click();
    await waitFor(() => root.querySelector('.handoff-notice').textContent.includes('Диалог изменился'), 'chat change on the input update');
    check(sends === 1 && (await readStoredDraft('72:chat512'))?.text === 'Сообщение в другой чат',
      'switching chats before the native click cancels the send and keeps the original draft');

    component.props.dialogId = 'chat514';
    native.value = '';
    await open();
    setSource('Отправка вручную');
    nativeSend.disabled = true;
    sendFromEditor.click();
    await waitFor(() => root.querySelector('.handoff-notice').textContent.includes('штатной кнопкой'), 'disabled native send falls back to transfer');
    check(!modal.open && sends === 1 && native.value === 'Отправка вручную',
      'a disabled native button is left for manual send');

    component.props.dialogId = 'chat516';
    native.value = '';
    await open();
    const launchRoot = document.querySelector('[data-betterbitrix-editor="launch"]').shadowRoot;
    check(launchRoot.querySelectorAll('button').length === 1 && !root.querySelector('[data-action=media-library]'),
      'the stable toolbar keeps only the native editor icon, without a sticker or GIF picker');
    setSource('До  после');
    select(textIn(canvas, 'До  после'), 3);
    const beforeWork = requests.length;
    const workBar = root.querySelector('#editor-work-emoji');
    const workToggle = root.querySelector('[data-action=work-emoji]');
    act('work-emoji');
    check(!workBar.hidden && workToggle.getAttribute('aria-expanded') === 'true' &&
      workBar.querySelectorAll('[data-emoji]').length === 16, 'editor-only work picker opens with 16 choices');
    const filter = workBar.querySelector('input[type=search]');
    filter.value = 'джира';
    filter.dispatchEvent(new Event('input', { bubbles: true }));
    check(workBar.querySelectorAll('[data-emoji]').length === 1 && workBar.querySelector('[data-emoji=jira] img'),
      'Cyrillic search locates real Jira logo');
    filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    check(workBar.hidden && modal.open && root.activeElement === canvas, 'Escape closes the picker without closing the editor');
    act('work-emoji');
    workBar.querySelector('[data-emoji=jira]').click();
    const jira = 'https://jira.atlassian.com/images/64jira.png';
    const miro = 'https://framerusercontent.com/images/6FBG66PBxjV2QFaDfIdUi5mi9A.png';
    const expected = 'До [icon=' + jira + ' size=20] Jira после';
    check(workBar.hidden && canvas.querySelector('img.work-inline-icon')?.getAttribute('src') === jira &&
      !canvas.querySelector('.media-row') && read() === expected && requests.length === beforeWork && !native.value,
      'inserts Jira inline with its readable name; never sends or attaches');
    act('undo');
    check(read() === 'До  после', 'undo restores the exact earlier draft');
    act('redo');
    check(read() === expected && canvas.querySelector('img.work-inline-icon'), 'redo and BBCode round-trip restore the inline icon');
    act('preview');
    check(preview.querySelector('img.work-inline-icon')?.getAttribute('src') === jira, 'preview renders the same brand icon');
    setSource('Задача: ' + '[icon=' + miro + ' size=20] Miro');
    check(canvas.querySelector('img.work-inline-icon')?.getAttribute('src') === miro, 'Miro PNG renders inline in the same format');
    for (const [id, title, query, url] of [
      ['slack', 'Slack', 'слэк', 'https://a.slack-edge.com/9cc0056/img/icons/favicon-32.png'],
      ['youtube', 'YouTube', 'ютуб', 'https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144_v2.png']
    ]) {
      setSource('До  после');
      select(textIn(canvas, 'До  после'), 3);
      act('work-emoji');
      filter.value = query;
      filter.dispatchEvent(new Event('input', { bubbles: true }));
      const choice = workBar.querySelector('[data-emoji=' + id + ']');
      check(workBar.querySelectorAll('[data-emoji]').length === 1 && choice?.querySelector('img')?.getAttribute('src') === url,
        title + ' can be found by its Russian name');
      choice.click();
      check(canvas.querySelector('img.work-inline-icon')?.getAttribute('src') === url &&
        read() === 'До [icon=' + url + ' size=20] ' + title + ' после' && requests.length === beforeWork && !native.value,
        title + ' inserts an inline logo and name without sending or uploading an image');
      act('preview');
      check(preview.querySelector('img.work-inline-icon')?.getAttribute('src') === url, title + ' renders as an icon in preview');
    }
    const previous = 'Задача: [icon=' + miro + ' size=20] Miro';
    setSource(previous);
    act('work-emoji');
    workBar.querySelector('[data-emoji=call]').click();
    check(read().includes('📞') && read().includes(previous), 'call emoji is ordinary Unicode alongside the Miro icon');
    setSource(previous);
    act('apply');
    check(!modal.open && native.value === previous && sends === 1 && requests.length === beforeWork,
      'handoff uses native Bitrix BBCode and sends nothing by itself');

    let entityOptions;
    let nativeDialogDestroyed = 0;
    window.BX.Runtime = {
      async loadExtension(name) {
        check(name === 'ui.entity-selector', 'uses the portal employee picker extension');
        window.BX.UI = { EntitySelector: { Dialog: class {
          constructor(options) {
            entityOptions = options;
            this.options = options;
          }
          show() {
            const option = document.createElement('button');
            option.className = 'fixture-native-employee';
            option.textContent = 'Анна Лебедева';
            option.addEventListener('click', () => this.options.events['Item:onSelect']({
              getData: () => ({ item: { getId: () => 47, getTitle: () => 'Анна Лебедева', getEntityId: () => 'user' } })
            }));
            const anchor = this.options.targetNode.getBoundingClientRect();
            option.style.cssText = 'position:fixed;left:' + anchor.left + 'px;top:' + (anchor.bottom + 5) + 'px';
            this.options.popupOptions.targetContainer.append(option);
          }
          destroy() { nativeDialogDestroyed++; }
        } } };
      }
    };
    component.props.dialogId = 'chat517';
    native.value = '';
    await open();
    setSource('До после');
    select(textIn(canvas, 'До после'), 3);
    const mentionToggle = root.querySelector('[data-action=mention]');
    const nativeEmployee = () => document.querySelector('.fixture-native-employee');
    mentionToggle.click();
    await waitFor(nativeEmployee, 'native employee picker opens within the editor');
    check(entityOptions.entities.length === 1 && entityOptions.entities[0].id === 'user' &&
      entityOptions.enableSearch && root.querySelector('slot[name=native-mention-picker]').assignedElements().includes(entityOptions.popupOptions.targetContainer),
      'employee search is native and remains inside the modal layer');
    nativeEmployee().click();
    const marked = 'До [user=47]Анна Лебедева[/user] после';
    check(read() === marked && canvas.querySelector('[data-mention-id="47"]')?.textContent === 'Анна Лебедева' &&
      !native.value && sends === 1 && requests.length === beforeWork && nativeDialogDestroyed === 1,
      'choosing a real user inserts a BBCode mention at the cursor without sending');
    act('undo');
    check(read() === 'До после', 'undo restores the draft before mentioning an employee');
    act('redo');
    check(read() === marked && canvas.querySelector('[data-mention-id="47"]'), 'redo and source round-trip preserve the mention');
    act('preview');
    check(preview.querySelector('[data-mention-id="47"]')?.textContent === 'Анна Лебедева', 'preview shows the mention by name');
    setSource('Начало ');
    select(textIn(canvas, 'Начало '), 7);
    document.execCommand('insertText', false, '+');
    await waitFor(nativeEmployee, 'typing plus opens native employee search');
    nativeEmployee().click();
    check(read() === 'Начало [user=47]Анна Лебедева[/user] ', 'selecting an employee replaces the typed plus and preserves surrounding text');
    act('apply');
    check(!modal.open && native.value.trimEnd() === 'Начало [user=47]Анна Лебедева[/user]' && sends === 1,
      'native handoff retains the employee mention without sending');
    component.props.dialogId = 'chat518';
    native.value = '';
    await open();
    setSource('Этот чат');
    mentionToggle.click();
    await waitFor(nativeEmployee, 'picker opens before chat change');
    component.props.dialogId = 'chat519';
    nativeEmployee().click();
    check(read() === 'Этот чат' && !native.value && status().includes('Диалог изменился'), 'native selection is discarded after switching chats');
    act('close');

    component.props.dialogId = 'chat521';
    native.value = '';
    await open();
    setSource('');
    await waitFor(() => contextBar.hidden, 'no formatting tools when nothing is selected');
    const centerRect = root.querySelector('.center').getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const topBarRect = root.querySelector('header').getBoundingClientRect();
    const quickBar = root.querySelector('.quick-toolbar');
    const strip = quickBar.getBoundingClientRect();
    const shortcut = action => quickBar.querySelector('[data-quick="' + action + '"]');
    check(canvasRect.top <= centerRect.top + 2 && canvasRect.bottom >= centerRect.bottom - 2 &&
      Math.abs(topBarRect.bottom - strip.top) <= 1 && Math.abs(strip.bottom - centerRect.top) <= 1 &&
      strip.height < 46 && shortcut('media').getBoundingClientRect().width >= 24,
      'one compact control row leaves the whole remaining editor height available for writing');
    check(quickBar.getAttribute('role') === 'toolbar' &&
      ['undo','redo','bold','palette','link','media','mention','work-emoji'].every(action=>shortcut(action)?.getAttribute('aria-label')),
      'direct controls carry readable labels without requiring slash commands');
    const undoQuick = shortcut('undo');
    undoQuick.focus();
    undoQuick.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
    check(root.activeElement === shortcut('redo') && shortcut('redo').tabIndex === 0 && undoQuick.tabIndex === -1,
      'keyboard arrows navigate the visible toolbar with one tab stop');
    setSource('Кнопка');
    select(textIn(canvas, 'Кнопка'), 0, 'Кнопка'.length);
    shortcut('bold').click();
    check(read() === '[b]Кнопка[/b]', 'toolbar button formats the same saved selection without using slash');
    shortcut('undo').click();
    check(read() === 'Кнопка', 'visible undo reuses the same draft history');
    shortcut('media').click();
    check(!root.querySelector('input[aria-label="Адрес ссылки"]').closest('form').hidden,
      'image icon opens the original attachment controls');
    act('url-cancel');
    shortcut('work-emoji').click();
    check(!root.querySelector('#editor-work-emoji').hidden, 'emoji icon opens the existing picker directly');
    root.querySelector('#editor-work-emoji input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    shortcut('mention').click();
    await waitFor(nativeEmployee, 'visible mention button opens the native employee selector');
    const mentionButtonRect = shortcut('mention').getBoundingClientRect();
    const mentionAnchorRect = entityOptions.targetNode.getBoundingClientRect();
    const mentionPopupRect = nativeEmployee().getBoundingClientRect();
    check(entityOptions.targetNode.getRootNode() === document && entityOptions.popupOptions.targetContainer.getBoundingClientRect().width > 100 &&
      Math.abs(mentionAnchorRect.left - mentionButtonRect.left) < 2 && Math.abs(mentionPopupRect.top - mentionButtonRect.bottom) < 8,
      'native employee picker gets a real light DOM anchor next to the button instead of the viewport origin');
    nativeEmployee().click();
    check(canvas.querySelector('[data-mention-id="47"]'), 'mention shortcut inserts the selected colleague in the same editor');
    setSource('Размер текста');
    select(textIn(canvas, 'Размер текста'), 0, 'Размер текста'.length);
    const quickSize = root.querySelector('.quick-size');
    quickSize.value = '26';
    quickSize.dispatchEvent(new Event('change', { bubbles:true }));
    check(read() === '[size=26]Размер текста[/size]', 'font size selector directly formats the selected text');
    setSource('Один');
    select(textIn(canvas, 'Один'), 1);
    shortcut('number').click();
    check(read().includes('1. Один'), 'numbered list can be applied directly from the toolbar');
    shortcut('separator').click();
    check(read().includes('────────────────'), 'the divider button inserts the native BBCode-friendly separator');
    setSource('Строка для цитаты');
    select(textIn(canvas, 'Строка для цитаты'), 0, 'Строка для цитаты'.length);
    await waitFor(() => !contextBar.hidden, 'selected text brings up the contextual toolbar');
    contextBar.querySelector('[data-action=quote]').click();
    check(read().startsWith('>> '), 'quote is available in the selection toolbar');
    const moreButton = root.querySelector('[data-action=editor-commands]');
    act('editor-commands');
    const moreRect = moreButton.getBoundingClientRect();
    const moreMenu = root.querySelector('#editor-command-palette');
    const moreMenuRect = moreMenu.getBoundingClientRect();
    check(!moreMenu.hidden && root.querySelector('[data-command=code]') && moreMenuRect.top >= moreRect.bottom &&
      moreMenuRect.top - moreRect.bottom < 20 && moreMenuRect.right >= moreRect.right - 2 &&
      moreMenuRect.left > root.querySelector('.editor-main').getBoundingClientRect().left + 24 &&
      moreMenu.querySelector('.command-list').scrollTop === 0,
      'More opens next to its button, with the list reset to the first result');
    root.querySelector('#editor-command-palette input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    setSource('');
    canvas.focus();
    document.execCommand('insertText', false, '/');
    const commandsPanel = root.querySelector('#editor-command-palette');
    await waitFor(() => !commandsPanel.hidden, 'slash opens the command palette');
    const slashRange = document.createRange();
    slashRange.selectNodeContents(canvas.firstChild);
    const slashRect = slashRange.getBoundingClientRect();
    const slashMenuRect = commandsPanel.getBoundingClientRect();
    check(commandsPanel.classList.contains('at-caret') && slashMenuRect.height <= 180 &&
      (slashMenuRect.top >= slashRect.bottom - 1 || slashMenuRect.bottom <= slashRect.top + 1) &&
      Math.abs(slashMenuRect.left - slashRect.left) < 35,
      'slash opens a smaller command menu by the text without covering its line');
    const searchCommand = commandsPanel.querySelector('input');
    const searchFor = value => {
      searchCommand.value = value;
      searchCommand.dispatchEvent(new Event('input',{bubbles:true}));
    };
    searchFor('нумерованный');
    check(commandsPanel.querySelectorAll('[data-command]').length === 1, 'command search filters to the requested insert action');
    searchCommand.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    check(commandsPanel.hidden && !canvas.textContent.includes('/') && canvas.textContent.includes('1.'), 'Enter inserts the list and consumes only the slash trigger');
    setSource(Array.from({ length:70 }, (_, i) => 'Нижняя строка ' + (i + 1)).join('\n') + '\n ');
    editorScroll.scrollTop = editorScroll.scrollHeight;
    select(canvas.lastElementChild.firstChild, 1);
    document.execCommand('insertText', false, '/');
    await waitFor(() => !commandsPanel.hidden, 'slash opens near the bottom of a long draft');
    check(commandsPanel.dataset.placement === 'above' &&
      commandsPanel.getBoundingClientRect().bottom <= canvas.lastElementChild.getBoundingClientRect().top + 2,
      'slash menu flips above the caret near the bottom of the visible draft');
    commandsPanel.querySelector('input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    setSource('Без отправки');
    act('source');
    act('editor-commands');
    check(!commandsPanel.hidden && [...commandsPanel.querySelectorAll('[data-command]')].every(node =>
      ['undo','redo','clear-editor'].includes(node.dataset.command)), 'source mode exposes only draft commands');
    const clearCommand = commandsPanel.querySelector('[data-command=clear-editor]');
    clearCommand.click();
    check(source.value === '' && native.value === '' && sends === 1, 'clear remains available in source without affecting the native composer');
    act('close');

    component.props.dialogId = 'chat520';
    native.value = '';
    await open();
    setSource('Существующий черновик');
    const beforeLibrary = canvas.getBoundingClientRect();
    const beforeChrome = root.querySelector('.editor-chrome').getBoundingClientRect();
    act('template-library');
    const templatePanel = root.querySelector('#editor-template-library');
    const templateRows = () => [...templatePanel.querySelectorAll('[data-action=template-insert]')];
    const templateSearch = templatePanel.querySelector('[aria-label="Поиск шаблонов"]');
    const templateGroup = templatePanel.querySelector('[aria-label="Группа шаблонов"]');
    const findTpl = query => {
      templateSearch.value = query;
      templateSearch.dispatchEvent(new Event('input', { bubbles:true }));
    };
    check(!templatePanel.hidden && templateRows().length === 15, 'template library opens inside the editor with all fifteen curated messages');
    const drawerBounds = templatePanel.getBoundingClientRect();
    const editBounds = canvas.getBoundingClientRect();
    const frameBounds = root.querySelector('.frame').getBoundingClientRect();
    check(drawerBounds.left >= editBounds.right && editBounds.width > 500 &&
      Math.abs(drawerBounds.top - frameBounds.top) < 1 && Math.abs(drawerBounds.bottom - frameBounds.bottom) < 1 &&
      Math.abs(root.querySelector('.editor-chrome').getBoundingClientRect().height - beforeChrome.height) <= 35 &&
      templatePanel.contains(root.querySelector('[aria-label="Пресет"]')) &&
      !root.querySelector('.editor-chrome [aria-label="Пресет"]') &&
      root.querySelector('.editor-chrome [data-action="bold"]'),
      'the drawer spans top to bottom beside the editor and contains its presets');
    act('template-close');
    check(templatePanel.hidden && Math.abs(canvas.getBoundingClientRect().width - beforeLibrary.width) < 1,
      'closing the side drawer restores the full editor width');
    act('template-library');
    templateGroup.value = 'meetings';
    templateGroup.dispatchEvent(new Event('change', { bubbles:true }));
    check(templateRows().length === 2, 'template library is filtered by its category');
    findTpl('инфо созвоне');
    check(templateRows().length === 1 && templateRows()[0].textContent.includes('Инфо о созвоне'), 'search finds the useful meeting template');
    templateRows()[0].click();
    check(!templatePanel.hidden && (root.getSelection?.() ?? document.getSelection()).toString() === 'Общее ревью команды',
      'inserting a concrete example keeps the full drawer open and selects the heading');
    check(canvas.textContent.includes('Существующий черновик') && canvas.textContent.includes('16:30') && !native.value &&
      sends === 1 && requests.length === beforeWork, 'click appends the document example without replacing the draft or sending');
    findTpl('');
    templateRows().find(x => x.dataset.templateId === 'meeting-change').click();
    check(!templatePanel.hidden && canvas.textContent.includes('Существующий черновик') &&
      canvas.textContent.includes('Перенос общего ревью') && !canvas.textContent.includes('16:30'),
      'a second choice replaces just the untouched example while keeping the original draft');
    document.execCommand('insertText', false, 'Ревью перенесли');
    templateRows().find(x => x.dataset.templateId === 'meeting').click();
    check(canvas.textContent.includes('Ревью перенесли') && canvas.textContent.includes('Общее ревью команды'),
      'after a manual edit, a different example adds to the text instead of discarding changes');
    act('undo');
    check(read().includes('Ревью перенесли') && !read().includes('Общее ревью команды'), 'inserting a template is one undo step');
    setSource('[b]Короткий отчёт[/b]\nПроверено');
    act('template-library');
    act('template-create');
    const tplForm = templatePanel.querySelector('.template-form');
    const tplName = tplForm.querySelector('[aria-label="Название шаблона"]');
    tplName.value = 'Мой отчёт';
    tplForm.requestSubmit();
    check(tplForm.hidden && templateGroup.value === 'own' && templateRows().length === 1 &&
      templateRows()[0].textContent.includes('Мой отчёт'), 'draft can be saved as a personal template');
    act('close');
    native.value = '';
    await open();
    setSource('[b]Исправлено[/b]');
    act('template-library');
    templateGroup.value = 'own';
    templateGroup.dispatchEvent(new Event('change', { bubbles:true }));
    templatePanel.querySelector('[data-action=template-edit]').click();
    tplName.value = 'Мой статус';
    tplForm.querySelector('input[type=checkbox]').checked = true;
    tplForm.requestSubmit();
    check(templateRows().length === 1 && templateRows()[0].textContent.includes('Мой статус'),
      'a saved personal template can be renamed and updated from the current draft after reopening');
    templateRows()[0].click();
    check(read() === '[b]Исправлено[/b]\n\n[b]Исправлено[/b]', 'the updated personal template keeps the exact formatted text');
    act('template-library');
    templateGroup.value = 'own';
    templateGroup.dispatchEvent(new Event('change', { bubbles:true }));
    templatePanel.querySelector('[data-action=template-edit]').click();
    act('template-remove');
    check(!tplForm.hidden && templateRows().length === 1, 'personal template deletion asks for confirmation');
    act('template-remove');
    check(templateRows().length === 0 && canvas.textContent.includes('Исправлено'), 'confirmed deletion leaves the draft unchanged');
    templateSearch.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true,cancelable:true }));
    check(templatePanel.hidden && modal.open && !native.value, 'Escape closes only the template library');
    act('close');

    await checkChatImageViewer();
    document.querySelector('#result').textContent = 'PASS\n' + pass.join('\n');
  } catch (error) {
    document.querySelector('#result').textContent = 'FAIL\n' + error.stack + '\n' + canvas.innerHTML + '\n' + pass.join('\n');
  }
})();
