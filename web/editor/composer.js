(() => {
  'use strict';

  const nativeSelector = [
    '.bx-im-textarea__input', '.bx-im-textarea__element', '.bx-im-textarea__container textarea',
    '.bx-im-textarea__container [contenteditable="true"]',
    '.bx-im-chat-textarea__container textarea', '.bx-im-content-chat__textarea textarea',
    '.bx-messenger-textarea textarea', 'textarea.bx-messenger-textarea', 'textarea.bx-messenger-textarea-input'
  ].join(',');
  const dialogId = /^(?:[1-9]\d{0,14}|(?:chat|imol\|)[1-9]\d{0,14})$/;
  const accountId = /^[1-9]\d{0,14}$/;
  const contextAttributes = ['data-dialog-id', 'data-im-dialog-id', 'data-dialogid'];
  const roomAttributes = ['data-chat-id', 'data-im-chat-id'];
  const chatScope = '.bx-im-textarea__container, .bx-im-chat-textarea__container, .bx-im-content-chat__textarea';
  const dbName = 'betterbitrix-editor-drafts';
  let database;

  function composers(doc) {
    return [...doc.querySelectorAll(nativeSelector)].filter(node =>
      node.matches('textarea, [contenteditable="true"]') &&
      !node.matches(':disabled, [readonly], [aria-disabled="true"]') &&
      node.getClientRects().length > 0
    );
  }

  function account(page) {
    let user;
    try { user = page.BX?.message?.('USER_ID'); } catch { /* Runtime may still be starting. */ }
    if (!accountId.test(String(user ?? ''))) {
      try { user = page.top.BX?.message?.('USER_ID'); } catch { /* The outer frame can have another origin. */ }
    }
    return accountId.test(String(user ?? '')) ? String(user) : null;
  }

  function mountedComponent(vnode, node, component = null) {
    if (!vnode) return null;
    if (vnode.el === node) return vnode.component ?? component;
    if (vnode.el?.nodeType === 1 && !vnode.el.contains(node)) return null;
    if (vnode.component) return mountedComponent(vnode.component.subTree, node, vnode.component);
    if (Array.isArray(vnode.children)) {
      for (const child of vnode.children) {
        const owner = mountedComponent(child, node, component);
        if (owner) return owner;
      }
    }
    return null;
  }

  function componentDialog(node) {
    let component;
    for (let element = node; element; element = element.parentElement) {
      component = element.__vueParentComponent || element.__vue__;
      if (!component && element._vnode) {
        // Vue production builds may omit component references from individual DOM elements.
        component = mountedComponent(element._vnode, node);
      }
      if (component) break;
    }
    for (let count = 0; component && count < 20; count++, component = component.parent || component.$parent) {
      const props = component.props ?? component.$props;
      if (dialogId.test(String(props?.dialogId ?? ''))) return String(props.dialogId);
      if (accountId.test(String(props?.chatId ?? ''))) return `room:${props.chatId}`;
    }
    return null;
  }

  function context(page, node, useUrl = true) {
    const user = account(page);
    if (!user) return null;
    const owner = node.closest([...contextAttributes, ...roomAttributes].map(attribute => `[${attribute}]`).join(','));
    for (const attribute of contextAttributes) {
      const id = owner?.getAttribute(attribute);
      if (dialogId.test(id ?? '')) return `${user}:${id}`;
    }
    let view;
    try { view = componentDialog(node); } catch { /* A framework internals lookup is optional. */ }
    if (view) return `${user}:${view}`;
    for (const attribute of roomAttributes) {
      const room = owner?.getAttribute(attribute);
      if (accountId.test(room ?? '')) return `${user}:room:${room}`;
    }
    if (!useUrl) return null;

    const url = new URL(page.location.href);
    // URL query parameters can outlive a chat switch in the messenger.
    const id = /\/online\/(?:chat|dialog)\/([^/]+)\/?$/i.exec(url.pathname)?.[1];
    return dialogId.test(id ?? '') ? `${user}:${id}` : null;
  }

  function draftText(node) {
    return node.matches('textarea') ? node.value : node.innerText;
  }

  function sendControl(node) {
    for (let scope = node.closest(chatScope); scope; scope = scope.parentElement?.closest(chatScope)) {
      if (composers(scope).length !== 1) return null;
      const controls = [...scope.querySelectorAll('button, [role="button"], [title]')].filter(control => {
        const label = control.getAttribute('aria-label')?.trim() || control.getAttribute('title')?.trim() || '';
        return /^(?:отправить(?: сообщение)?|send(?: message)?)(?:\s*\([^)]*\))?$/i.test(label) &&
          typeof control.click === 'function' && control.getClientRects().length > 0 &&
          !control.closest('[hidden], [aria-hidden="true"]');
      });
      if (controls.length) return controls.length === 1 ? controls[0] : null;
    }
    return null;
  }

  function verifyHandoff(page, node, key, base, text) {
    if (!node.isConnected || context(page, node) !== key || !composers(page.document).includes(node)) {
      throw Error('Диалог или поле изменились. Откройте редактор из нужного чата или скопируйте BBCode.');
    }
    if (draftText(node) !== base) throw Error('Штатный черновик изменился. Скопируйте BBCode для ручной вставки.');
    if (node.maxLength >= 0 && text.length > node.maxLength) throw Error('Сообщение превышает лимит штатного поля.');
  }

  function handoff(page, node, key, base, text) {
    verifyHandoff(page, node, key, base, text);
    node.focus();
    verifyHandoff(page, node, key, base, text);
    if (node.matches('textarea')) {
      Object.getOwnPropertyDescriptor(page.HTMLTextAreaElement.prototype, 'value').set.call(node, text);
      node.setSelectionRange(text.length, text.length);
    } else {
      const end = page.document.createRange();
      node.replaceChildren(page.document.createTextNode(text));
      end.selectNodeContents(node);
      end.collapse(false);
      const selection = page.getSelection();
      selection.removeAllRanges();
      selection.addRange(end);
    }
    node.dispatchEvent(new page.InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
  }

  function openDb() {
    database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('drafts');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('Хранилище черновиков занято.'));
    }).catch(error => { database = null; throw error; });
    return database;
  }

  async function draftStorage(key, value) {
    const db = await openDb();
    const reading = value === undefined;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', reading ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('drafts');
      const request = reading ? store.get(key) : value ? store.put(value, key) : store.delete(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async function changeDraft(key, revise) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite');
      const store = transaction.objectStore('drafts');
      const request = store.get(key);
      let changed = false;
      request.onsuccess = () => {
        if (!request.result) return;
        const next = revise(request.result);
        if (next === undefined) return;
        changed = true;
        if (next === null) store.delete(key);
        else store.put(next, key);
      };
      transaction.oncomplete = () => resolve(changed);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  const unboundPrefix = account => `unbound:${account}:`;
  async function unboundDrafts(account) {
    const db = await openDb();
    const prefix = unboundPrefix(account);
    return new Promise((resolve, reject) => {
      const store = db.transaction('drafts', 'readonly').objectStore('drafts');
      const request = store.openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      const entries = [];
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(entries); return; }
        entries.push([cursor.key, cursor.value]);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  }

  function sentMessage(params, draft) {
    const message = params?.message;
    const sender = String(message?.senderId ?? message?.authorId ?? message?.author_id ?? params?.senderId ?? '');
    const chat = String(params?.chatId ?? message?.chatId ?? message?.chat_id ?? '');
    const dialog = String(params?.dialogId ?? message?.dialogId ?? '');
    const target = draft.key.slice(draft.account.length + 1);
    const group = /^(?:room:|chat)(\d+)$/.exec(target);
    const outgoing = message?.text;
    const receivedAt = typeof message?.date === 'string' ? Date.parse(message.date) : NaN;
    return accountId.test(String(message?.id ?? '')) && sender === draft.account &&
      (!Number.isFinite(receivedAt) || receivedAt >= draft.notBefore) &&
      (dialog === target || Boolean(group && group[1] === chat)) &&
      typeof outgoing === 'string' && outgoing.replace(/\r\n?/g, '\n').trim() === draft.text.trim();
  }

  function watchSend(page, draft, onReceipt) {
    if (!draft.key || !draft.text.trim()) return;
    const pull = page.BX?.PULL;
    if (typeof pull?.subscribe !== 'function') return;
    const releases = [];
    let active = true;
    const stop = () => {
      if (!active) return;
      active = false;
      for (const release of releases) {
        try { if (typeof release === 'function') release(); } catch { /* The client may already be detached. */ }
      }
    };
    for (const command of ['message', 'messageChat', 'messageAdd']) {
      try {
        releases.push(pull.subscribe({ moduleId: 'im', command, callback(params) {
          if (!active || account(page) !== draft.account || !sentMessage(params, draft)) return;
          stop();
          onReceipt();
        } }));
      } catch { /* Older clients may expose only part of the subscription contract. */ }
    }
    return stop;
  }

  editorModules.composer = { composers, account, context, draftText, sendControl, verifyHandoff, handoff,
    draftStorage, changeDraft, unboundPrefix, unboundDrafts, watchSend };
})();
