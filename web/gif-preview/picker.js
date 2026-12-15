(() => {
  'use strict';
  if (typeof GM_xmlhttpRequest!=='function' || typeof GM_getValue!=='function' ||
    typeof GM_setValue!=='function' || typeof GM_deleteValue!=='function') return;
  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window, { composer, giphy } = editorModules;
  const KEY = 'giphy-api-key';
  const attempts = new Set();
  const APPS = '.ui-icon-set.--o-apps.bx-im-textarea__icon';
  const ROW = '.bx-im-textarea__bottom';
  const SCOPE = '.bx-im-textarea__container,.bx-im-chat-textarea__container,.bx-im-content-chat__textarea';
  const mounts = new Map();
  let active, frame, noticeTimer;
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = (text, cls, type = 'button') => {
    const node = el('button', text, cls);
    node.type = type;
    return node;
  };
  function position(m) {
    if (!m.panel.matches(':popover-open')) return;
    if (!m.slot.isConnected || !m.launch.getClientRects().length) { close(m); return; }
    const rect = m.launch.getBoundingClientRect();
    const above = m.editorSelect ? innerHeight - rect.bottom < 210 && rect.top > innerHeight - rect.bottom : rect.top >= innerHeight - rect.bottom;
    m.panel.classList.toggle('dark', Boolean(m.slot.closest('[data-betterbitrix-chat-theme="dark"]') ||
      document.querySelector('[data-betterbitrix-chat-theme="dark"]')));
    m.attribution.src = GIF_ATTRIBUTION[m.panel.classList.contains('dark') ? 'dark' : 'light'];
    m.panel.style.setProperty('--gif-height', Math.max(100, Math.min(475, above ? rect.top - 14 : innerHeight - rect.bottom - 14)) + 'px');
    m.panel.style.top = above ? 'auto' : rect.bottom + 7 + 'px';
    m.panel.style.bottom = above ? innerHeight - rect.top + 7 + 'px' : 'auto';
    m.panel.style.left = Math.max(8, Math.min(rect.left - (m.editorSelect ? 0 : 10), innerWidth - m.panel.offsetWidth - 8)) + 'px';
  }
  function stop(m) {
    m.generation++;
    const req = m.req; m.req = null;
    req?.abort?.();
  }
  function close(m, focus = false) {
    if (!m) return;
    stop(m);
    m.panel.hidePopover();
    m.launch.setAttribute('aria-expanded', 'false');
    m.secret.value = '';
    if (active === m) active = null;
    if (focus && m.launch.isConnected) m.launch.focus();
  }
  function diskAccount() {
    const fallback = () => {try{return page.BX?.Messenger?.v2?.Application?.Core?.getUserId?.();}catch{return null;}};
    const id = String(composer.account(page) ?? fallback() ?? '');
    return /^[1-9]\d{0,14}$/.test(id) ? id : '';
  }
  const diskStore = id => 'giphy-viewer-key:' + id;
  const hasRecents = typeof giphy.receiptUrls === 'function';
  const recentStore = id => 'giphy-gif-recents:' + location.origin + ':' + id;
  const metadata = new Map(), receipts = new Set();
  let pullSource;
  function recentItems(id = diskAccount()) {
    if (!hasRecents || !id) return [];
    try { return giphy.recentList(GM_getValue(recentStore(id), [])); } catch { return []; }
  }
  function onReceipt(params) {
    const id = diskAccount();
    const urls = giphy.receiptUrls(params, id);
    if (!urls.length) return;
    const receipt = id + ':' + params.message.id;
    if (receipts.has(receipt)) return;
    const old = recentItems(id), byUrl = new Map(old.map(item => [item.full, item]));
    const added = urls.map(full => metadata.get(full) || byUrl.get(full) || {full});
    try { GM_setValue(recentStore(id), giphy.recentList([...added, ...old])); } catch { return; }
    receipts.add(receipt);
    if (receipts.size > 200) receipts.delete(receipts.values().next().value);
    if (active && !active.query && active.config.hidden) {
      showRecents(active); position(active);
    }
  }
  function watchReceipts() {
    if (!hasRecents) return;
    const pull = page.BX?.PULL;
    if (pull === pullSource || typeof pull?.subscribe !== 'function') return;
    const previous = pullSource;
    pullSource = pull;
    let attached = false;
    for (const command of ['message', 'messageChat', 'messageAdd']) {
      try {
        pull.subscribe({moduleId:'im', command, callback(params) {
          if (pullSource === pull) onReceipt(params);
        }});
        attached = true;
      } catch { /* Older clients may expose only part of the subscription contract. */ }
    }
    if (!attached) pullSource = previous;
  }
  function key() {
    try {
      const id=diskAccount();
      return giphy.cleanKey(id&&GM_getValue(diskStore(id),'')) || giphy.cleanKey(GM_getValue(KEY,''));
    } catch {return '';}
  }
  async function loadDisk(m, userInitiated) {
    const id=diskAccount();
    if(!id){m.status.textContent='Не распознан аккаунт Битрикса. Обновите чат.';return;}
    if(m.diskButton.disabled || (!userInitiated && attempts.has(id)))return;
    attempts.add(id);
    m.diskButton.disabled=true;
    const generation=m.generation;
    m.status.textContent='Читаю файл с Диска через Tampermonkey…';
    try {
      const value=await editorModules.viewerKey.load({origin:location.origin,request:GM_xmlhttpRequest,cleanKey:giphy.cleanKey});
      if(diskAccount()!==id) return;
      try {GM_setValue(diskStore(id),value);} catch {throw Error('Не удалось сохранить общий ключ в Tampermonkey.');}
      if(active!==m || generation!==m.generation)return;
      m.status.textContent='Общий ключ сохранён. Теперь можно искать GIF.';
      configure(m,false);
    } catch(error) {
      if(active===m && generation===m.generation)m.status.textContent=error instanceof Error ? error.message : 'Не удалось прочитать общий ключ.';
    } finally {m.diskButton.disabled=false;}
  }
  function configure(m, visible) {
    m.config.hidden = !visible;
    m.erase.hidden = !key();
    m.searchForm.hidden = visible || !key();
    m.grid.hidden = visible;
    m.recentToggle.hidden = visible || !hasRecents || !m.query;
    m.more.hidden = visible || !m.hasMore;
    m.secret.value = '';
    if (visible) m.secret.focus();
    else if (!m.searchForm.hidden) m.input.focus();
    else m.launch.focus();
    position(m);
  }
  function selectedChat() {
    const rows=[...document.querySelectorAll('.bx-im-list-recent-item__wrap:is(.--selected,[aria-selected="true"])')]
      .filter(node=>node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(rows.length!==1) return null;
    const node=rows[0];
    const id=['data-dialog-id','data-im-dialog-id','data-chat-id','data-id'].map(name=>node.getAttribute(name)).filter(Boolean).join('|');
    const name=node.querySelector('.bx-im-chat-title__text,.bx-im-recent-chat-name');
    const label=name?.getAttribute('title')?.trim() || name?.textContent?.trim();
    return id||label ? {node,signature:JSON.stringify([id,label??''])} : null;
  }
  function nativeHeader(native) {
    const owner=native?.closest('.bx-im-content-chat__container,.bx-im-content-default-chat__container,.bx-im-chat__container');
    if(!owner || composer.composers(owner).length!==1) return null;
    const titles=[...owner.querySelectorAll(':is(.bx-im-chat-header__container,.bx-im-content-chat__header) :is(.bx-im-chat-title__text,.bx-im-chat-header__chat-title)')]
      .filter(node=>node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(titles.length!==1) return null;
    const node=titles[0]; const signature=node.getAttribute('title')?.trim()||node.textContent?.trim();
    return signature ? {node,signature} : null;
  }
  function nativeSendControl(m,native) {
    if(!m.row.isConnected || native.closest(SCOPE)!==m.row.closest(SCOPE)) return null;
    const buttons=[...m.row.querySelectorAll('.bx-im-elements-send-button')].filter(node=>
      node.closest(ROW)===m.row && node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(buttons.length) return buttons.length===1 ? buttons[0] : null;
    const labeled=composer.sendControl(native);
    return labeled && m.row.contains(labeled) ? labeled : null;
  }
  function pendingNativeMode(m) {
    return [...(m.row.closest(SCOPE)?.querySelectorAll('[data-attachment-id],.bx-im-textarea__quote,.bx-im-textarea__edit,.bx-im-textarea__reply,.bx-im-textarea__attachments')??[]),
      ...document.querySelectorAll('#im-chat-upload-preview-popup.--open')].some(element=>element.getClientRects().length);
  }
  function open(m) {
    if (active === m) { close(m, true); return; }
    close(active);
    clearTimeout(noticeTimer);
    for (const mount of mounts.values()) { mount.notice.hidden=true; mount.notice.textContent=''; mount.launch.title='GIF'; }
    const scope = m.editorSelect ? null : m.row.closest(SCOPE);
    const inputs = scope ? composer.composers(scope) : [];
    m.native = inputs.length === 1 ? inputs[0] : null;
    m.dialog = m.native ? composer.context(page, m.native, false) : null;
    m.user = m.native ? diskAccount() : null;
    m.selected = m.native ? selectedChat() : null;
    m.header = nativeHeader(m.native);
    m.launchGeneration = (m.launchGeneration ?? 0)+1;
    m.pageUrl = location.href;
    m.order = 0;
    m.query = '';
    m.input.value = '';
    m.grid.replaceChildren();
    m.more.hidden = true;
    m.hasMore = false;
    watchReceipts();
    const recents = showRecents(m);
    m.panel.showPopover();
    active = m;
    m.launch.setAttribute('aria-expanded', 'true');
    configure(m, !key() && !recents);
    if (!key()) void loadDisk(m,false);
  }
  function send(m, gif) {
    if (active !== m || m.sending) return;
    if (hasRecents) {
      metadata.set(gif.full, gif);
      if (metadata.size > 80) metadata.delete(metadata.keys().next().value);
    }
    if (m.editorSelect) { close(m); m.editorSelect(giphy.messageUrl(gif.full)); return; }
    const {native,dialog,pageUrl,selected,header,user,launchGeneration}=m;
    const matches=(now,was)=>!was || now?.node===was.node && now.signature===was.signature;
    const same=()=>{
      const scope=m.row.closest(SCOPE), fields=scope ? composer.composers(scope) : [];
      return launchGeneration===m.launchGeneration && native?.isConnected && m.slot.isConnected && location.href===pageUrl &&
        diskAccount()===user && fields.length===1 && fields[0]===native && composer.context(page,native,false)===dialog &&
        matches(selectedChat(),selected) && matches(nativeHeader(native),header);
    };
    if (!same()) { m.status.textContent = 'Чат изменился. Откройте GIF заново в нужном чате.'; return; }
    const base = composer.draftText(native);
    if (typeof base !== 'string') { m.status.textContent = 'Не удалось прочитать поле чата.'; return; }
    const message = giphy.messageUrl(gif.full);
    const text = (base ? base + '\n' : '') + message;
    m.sending = true;
    const finish = message => {
      m.sending = false;
      m.launch.title = message ?? 'GIF';
      if (message) {
        m.notice.textContent = message;
        m.notice.hidden = false;
        noticeTimer = setTimeout(() => { m.notice.hidden = true; m.notice.textContent = ''; m.launch.title = 'GIF'; }, 4000);
      }
    };
    close(m);
    try {
      native.focus();
      if (!same() || composer.draftText(native) !== base) {
        finish('Чат или черновик изменился. Откройте панель GIF снова.'); return;
      }
      // Use the isolated script's DOM wrappers and constructors, not the page realm.
      if (native.matches('textarea')) {
        if (native.maxLength >= 0 && text.length > native.maxLength) {
          finish('GIF не помещается в поле чата.'); return;
        }
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(native, text);
      } else {
        // Keep existing mentions and inline formatting in a contenteditable draft.
        if (base) native.append(document.createElement('br'), document.createTextNode(message));
        else native.replaceChildren(document.createTextNode(message));
      }
      native.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
    } catch { finish('Поле чата не приняло GIF.'); return; }
    const identity=dialog || header || (selected && composer.composers(document).length===1);
    if (base || !user || !identity || pendingNativeMode(m)) {
      finish('GIF в поле чата. Отправьте его штатной кнопкой.');return;
    }
    // Bitrix may enable Send after its next render. Recheck the target before each attempt.
    const trySend = (remaining) => {
      if (!same() || composer.draftText(native) !== text) { finish(); return; }
      if(pendingNativeMode(m)){finish('GIF в поле чата. Отправьте его штатной кнопкой.');return;}
      const control = nativeSendControl(m,native);
      if (control && !control.closest(':disabled,[disabled],[aria-disabled="true"],[inert],.--disabled')) {
        control.click(); finish(); return;
      }
      if (remaining > 0) setTimeout(() => trySend(remaining - 1), 60);
      else finish('GIF в поле чата. Отправьте его штатной кнопкой.');
    };
    setTimeout(() => trySend(6), 0);
  }
  function appendTile(m, gif) {
    const tile = button('', 'tile');
    tile.title = gif.title;
    tile.setAttribute('aria-label', 'Выбрать GIF: ' + gif.title);
    const img = el('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.src = gif.still;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      tile.addEventListener('pointerenter', () => { img.src = gif.preview; });
      tile.addEventListener('pointerleave', () => { img.src = gif.still; });
    }
    tile.append(img);
    tile.addEventListener('click', () => send(m, gif));
    m.grid.append(tile);
  }
  function showRecents(m) {
    const items = recentItems();
    m.query = ''; m.hasMore = false; m.more.hidden = true; m.recentToggle.hidden = true;
    m.grid.replaceChildren();
    for (const gif of items) appendTile(m, gif);
    m.status.textContent = items.length ? 'Последние отправленные' : key() ? 'Введите запрос, чтобы найти GIF.' : '';
    return items.length;
  }
  function search(m, query, append = false) {
    if (!query.trim() || !key() || (append && !m.hasMore)) return;
    stop(m);
    const token = m.generation;
    const offset = append ? m.order : 0;
    m.query = query;
    m.recentToggle.hidden = !hasRecents;
    if (!append) m.grid.replaceChildren();
    m.more.hidden = true;
    m.status.textContent = 'Ищу GIF…';
    function done(message) {
      if (active !== m || token !== m.generation) return false;
      m.status.textContent = message;
      m.req = null;
      position(m);
      return true;
    }
    let url;
    try { url = giphy.searchUrl(query, key(), offset); }
    catch { done('Проверьте запрос и ключ GIPHY.'); return; }
    try {
      m.req = GM_xmlhttpRequest({
        method: 'GET', url, anonymous: true, timeout: 10000, responseType: 'json', redirect: 'error',
        onload(res) {
          if (active !== m || token !== m.generation) return;
          if (res.status === 401 || res.status === 403) { done('GIPHY не принял ключ. Его можно заменить через ⚙.'); return; }
          if (res.status === 429) { done('Достигнут лимит GIPHY. Попробуйте позже.'); return; }
          if (res.status !== 200 || !Array.isArray(res.response?.data)) { done('GIPHY не ответил на запрос.'); return; }
          const results = giphy.parse(res.response);
          for (const gif of results) appendTile(m, gif);
          m.order = offset + res.response.data.length;
          m.hasMore = results.length > 0 && m.order <= 499 && m.order < Number(res.response.pagination?.total_count);
          m.more.hidden = !m.hasMore;
          done(m.grid.childElementCount ? '' : 'Ничего не найдено.');
        },
        onerror: () => done('Не удалось подключиться к GIPHY.'),
        ontimeout: () => done('GIPHY не ответил вовремя.'),
      });
    } catch { done('Не удалось запустить запрос к GIPHY.'); }
  }
  function mount(slot, row, editorSelect = null) {
    const host = el('div');
    if (editorSelect) host.dataset.betterbitrixEditorGif = '';
    else host.dataset.betterbitrixGif = '';
    const root = host.attachShadow({mode:'closed'});
    const style = el('style', GIF_PICKER_CSS);
    const launch = editorSelect ? slot : button('', 'launch');
    if (!editorSelect) {
      launch.title = 'GIF';
      launch.setAttribute('aria-label', 'Найти GIF');
      launch.setAttribute('aria-haspopup', 'dialog');
      launch.setAttribute('aria-expanded', 'false');
      launch.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><rect x="2.1" y="4.3" width="19.8" height="15.4" rx="4"/><path d="M8.8 9.5h-2v5h2v-2H8m3.3-3v5m2.8 0v-5h3.1m-3.1 2.4h2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    const panel = el('section', '', 'panel');
    panel.setAttribute('popover','manual');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','Поиск GIF');
    const header = el('header');
    const prefs = button('⚙', 'action secondary');
    prefs.setAttribute('aria-label','Настройки GIPHY');
    header.append(el('strong','GIF'), prefs);
    const recentToggle = button('Недавние','action secondary recent');
    recentToggle.hidden = true;
    header.insertBefore(recentToggle,prefs);
    const searchForm = el('form');
    const input = el('input');
    input.type='search'; input.placeholder='Найти GIF'; input.maxLength=50;
    input.setAttribute('aria-label','Поиск GIF');
    searchForm.append(input, button('Найти','action','submit'));
    const config = el('div', '', 'config');
    const keyForm = el('form');
    const secret = el('input');
    secret.type='password'; secret.placeholder='Ключ GIPHY'; secret.maxLength=128; secret.autocomplete='off';
    secret.setAttribute('aria-label','Ключ GIPHY');
    keyForm.append(secret,button('Сохранить','action','submit'));
    const erase = button('Удалить ключ','action secondary');
    const diskButton=button('Обновить ключ с Диска','action secondary');
    const actions=el('div','','config-actions');actions.append(diskButton,erase);
    config.append(el('p','Общий ключ загружается с Диска. Здесь его можно обновить.'), keyForm, actions);
    const status = el('p','','status');
    status.setAttribute('role','status');
    const grid = el('div','','grid');
    const footer=el('footer');
    const provider=el('a','Powered by GIPHY');
    provider.href='https://giphy.com/'; provider.target='_blank'; provider.rel='noopener noreferrer';
    const more=button('Ещё','action secondary more');
    const attribution = el('img');
    attribution.alt = 'Powered by GIPHY';
    attribution.src = GIF_ATTRIBUTION.light;
    provider.replaceChildren(attribution);
    footer.append(provider,more);
    panel.append(header,searchForm,config,status,grid,footer);
    const notice=el('span','','notice'); notice.hidden=true; notice.setAttribute('role','status');
    root.append(style);
    if (!editorSelect) root.append(launch);
    root.append(panel,notice);
    const m={host,slot,row,launch,panel,editorSelect,config,searchForm,input,recentToggle,secret,erase,diskButton,status,grid,more,notice,attribution,generation:0};
    if (!editorSelect) launch.addEventListener('click', e => { e.stopPropagation(); open(m); });
    panel.addEventListener('pointerdown', e => e.stopPropagation());
    panel.addEventListener('click', e => e.stopPropagation());
    prefs.addEventListener('click', () => {
      if (m.config.hidden) {stop(m); m.status.textContent='';}
      configure(m, m.config.hidden || !key());
    });
    keyForm.addEventListener('submit', e => {
      e.preventDefault();
      const value=giphy.cleanKey(secret.value);
      if (!value) {m.status.textContent='Проверьте формат ключа.'; return;}
      try {GM_setValue(KEY,value);} catch {m.status.textContent='Tampermonkey не сохранил ключ.';return;}
      m.status.textContent='Ключ сохранён. Теперь можно искать GIF.';
      configure(m,false);
    });
    diskButton.addEventListener('click',()=>void loadDisk(m,true));
    erase.addEventListener('click', () => {
      try {const id=diskAccount();if(id)GM_deleteValue(diskStore(id));GM_deleteValue(KEY);} catch {m.status.textContent='Не удалось удалить ключ.';return;}
      stop(m); m.grid.replaceChildren(); m.hasMore=false;
      m.status.textContent='Ключ удалён.';
      configure(m,true);
    });
    const resetRecent = () => {
      stop(m); input.value = ''; showRecents(m); position(m);
    };
    recentToggle.addEventListener('click',()=>{resetRecent();input.focus();});
    input.addEventListener('input',()=>{if (hasRecents && !input.value.trim()) resetRecent();});
    searchForm.addEventListener('submit',e=>{e.preventDefault();search(m,input.value);});
    more.addEventListener('click',()=>search(m,m.query,true));
    if (!editorSelect) slot.classList.add('bb-gif-original');
    slot.after(host);
    return m;
  }
  function scan() {
    frame=0;
    for (const [slot,m] of mounts) {
      if (!slot.isConnected || slot.parentElement !== m.row || !m.host.isConnected || !slot.matches(APPS)) {
        close(m); m.host.remove(); slot.classList.remove('bb-gif-original'); mounts.delete(slot);
      }
    }
    for (const row of document.querySelectorAll(ROW)) {
      const slot = [...row.children].find(node=>node.matches(APPS));
      if (slot && !mounts.has(slot)) mounts.set(slot,mount(slot,row));
    }
    if (active) position(active);
  }
  function start() {
    if (!('showPopover' in HTMLElement.prototype) || document.querySelector('[data-betterbitrix-gif-style]')) return;
    const style=el('style',ROW+' > .bb-gif-original{display:none!important}');
    style.dataset.betterbitrixGifStyle='';
    document.head.append(style);
    const later=()=>{if(!frame) frame=setTimeout(scan,30);};
    new MutationObserver(later).observe(document.body,{childList:true,subtree:true});
    document.addEventListener('pointerdown', e => {
      if (active && !e.composedPath().includes(active.host) && !e.composedPath().includes(active.launch)) close(active);
    },true);
    document.addEventListener('keydown', e => {
      if (e.key==='Escape' && active) { e.preventDefault(); e.stopPropagation(); close(active,true); }
    },true);
    window.addEventListener('resize',()=>{if(active) position(active);});
    window.addEventListener('scroll',()=>{if(active) position(active);},true);
    window.addEventListener('pagehide',()=>close(active));
    scan();
  }
  if ('showPopover' in HTMLElement.prototype) editorModules.gifPicker={
    attach(button, select) {
      const m = mount(button, null, select);
      return {toggle:()=>open(m),close:()=>{if(active===m)close(m);},isOpen:()=>active===m};
    }
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded',start,{once:true});
})();
