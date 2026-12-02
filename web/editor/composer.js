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

  function componentDialog(node) {
    let component;
    for (let element = node; element && !component; element = element.parentElement) {
      component = element.__vueParentComponent || element.__vue__;
    }
    for (let count = 0; component && count < 20; count++, component = component.parent || component.$parent) {
      const props = component.props ?? component.$props;
      if (dialogId.test(String(props?.dialogId ?? ''))) return String(props.dialogId);
      if (accountId.test(String(props?.chatId ?? ''))) return `room:${props.chatId}`;
    }
    return null;
  }

  function context(page, node) {
    const user = account(page);
    if (!user) return null;
    const owner = node.closest([...contextAttributes, 'data-chat-id'].map(attribute => `[${attribute}]`).join(','));
    for (const attribute of contextAttributes) {
      const id = owner?.getAttribute(attribute);
      if (dialogId.test(id ?? '')) return `${user}:${id}`;
    }
    const room = owner?.getAttribute('data-chat-id');
    let view;
    try { view = componentDialog(node); } catch { /* A framework internals lookup is optional. */ }
    if (view) return `${user}:${view}`;
    if (accountId.test(room ?? '')) return `${user}:room:${room}`;

    const url = new URL(page.location.href);
    // URL query parameters can outlive a chat switch in the messenger.
    const id = /\/online\/(?:chat|dialog)\/([^/]+)\/?$/i.exec(url.pathname)?.[1];
    return dialogId.test(id ?? '') ? `${user}:${id}` : null;
  }

  function draftText(node) {
    return node.matches('textarea') ? node.value : node.innerText;
  }

  function verifyHandoff(page, node, key, base, text, confirmedField) {
    if ((!key && !confirmedField) || !node.isConnected || context(page, node) !== key || !composers(page.document).includes(node)) {
      throw Error('Диалог или поле изменились. Откройте редактор из нужного чата или скопируйте BBCode.');
    }
    if (draftText(node) !== base) throw Error('Штатный черновик изменился. Скопируйте BBCode для ручной вставки.');
    if (node.maxLength >= 0 && text.length > node.maxLength) throw Error('Сообщение превышает лимит штатного поля.');
  }

  function handoff(page, node, key, base, text, confirmedField) {
    verifyHandoff(page, node, key, base, text, confirmedField);
    node.focus();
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

  editorModules.composer = { composers, account, context, draftText, verifyHandoff, handoff, draftStorage };
})();
