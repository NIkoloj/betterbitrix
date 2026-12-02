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
  const status = () => root.querySelector('[role=status]').textContent;
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=';
  const image = new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'capture.png', { type: 'image/png' });
  const pictureA = location.origin + '/a.png';
  const pictureB = location.origin + '/b.png';
  const cover = location.origin + '/cover.png';
  const clipboard = { text: null, image: null };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    async writeText(text) { clipboard.text = text; },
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
      function poll() {
        if (fn()) resolve();
        else if (++attempts > 250) reject(Error('Timed out: ' + name + ' | ' + status()));
        else setTimeout(poll, 15);
      }
      poll();
    });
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
  function choose(label, option) {
    const picker = root.querySelector(`select[aria-label="${label}"]`);
    picker.value = option;
    picker.dispatchEvent(new Event('change'));
  }
  function enter() {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    canvas.dispatchEvent(event);
    check(event.defaultPrevented, 'formatted paragraph handles Enter');
  }
  function urlForm(text) {
    root.querySelector('input[aria-label="Адрес ссылки"]').value = text;
    root.querySelector('form').requestSubmit();
  }

  function readStoredDraft(key) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('betterbitrix-editor-drafts', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('drafts', 'readonly');
        const draft = tx.objectStore('drafts').get(key);
        tx.oncomplete = () => { db.close(); resolve(draft.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }

  try {
    check(Boolean(document.querySelector('#b24-eight-hours-panel')), 'the existing BetterBitrix panel mounts with the editor');
    const bridge = await window.__betterBitrixDesktop.execute('state');
    check(bridge.uid === 72, 'the existing Portable browser runtime retains its session');
    check(document.querySelectorAll('[data-betterbitrix-editor="launch"]').length === 1, 'one installed userscript adds one editor button');
    native.value = 'Штатный черновик';
    await open();
    check(canvas.textContent === native.value, 'opens existing native draft');
    setSource('Важное');
    select(textIn(canvas, 'Важное'), 0, 'Важное'.length);
    act('bold');
    check(read() === '[b]Важное[/b]', 'visual bold serializes', canvas.innerHTML);
    act('undo');
    check(read() === 'Важное', 'undo keeps visual edits in history', canvas.innerHTML);
    act('redo');
    check(read() === '[b]Важное[/b]', 'redo restores format', canvas.innerHTML);

    select(textIn(canvas.querySelector('b, strong, [style*="font-weight"]'), 'Важное'), 0, 'Важное'.length);
    const sizes = root.querySelector('select[aria-label="Стиль абзаца и размер текста"]');
    sizes.value = '30';
    sizes.dispatchEvent(new Event('change'));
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
    choose('Стиль абзаца и размер текста', 'normal');
    check(read() === 'Важное\nОбычный абзац', 'ordinary paragraph style clears formatting from the existing line', canvas.innerHTML);

    setSource('>> Строка');
    select(textIn(canvas, 'Строка'), 'Строка'.length);
    enter();
    enter();
    document.execCommand('insertText', false, 'Вне цитаты');
    check(read() === '>> Строка\nВне цитаты', 'second Enter leaves the quote', canvas.innerHTML);
    setSource('');
    choose('Пресет', 'callout:important');
    check(read().includes('>>[color=#D49B32][b]ВАЖНО[/b][/color]\n>>Пояснение'), 'important callout is a native multiline quote with semantic color');
    select(textIn(canvas, 'Пояснение'), 0);
    choose('Пресет', 'callout:decision');
    check(read().includes('>>[color=#36A269][b]РЕШЕНИЕ[/b][/color]\n>>Пояснение'), 'callout type changes while its description stays');
    setSource('');
    choose('Пресет', 'template:review');
    check(read().includes('[size=24][b]Ревью[/b][/size]') && read().includes('Критерии результата'), 'P0 message template is editable BBCode');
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
    await waitFor(() => preview.getBoundingClientRect().width < wide - 200, 'narrow preview width');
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

    setSource('Вложения');
    select(textIn(canvas, 'Вложения'), 8);
    fileEvent('paste');
    check(canvas.querySelectorAll('.media-list img').length === 1, 'paste shows the local original');
    select(canvas, canvas.childNodes.length);
    fileEvent('drop');
    check(canvas.querySelectorAll('.media-list img').length === 2, 'drop inserts a second local file', canvas.innerHTML);
    act('copy');
    act('confirm-text');
    await waitFor(() => clipboard.text?.includes('Вложения'), 'copy text while images are local');
    check(!clipboard.text.includes('local-image') && canvas.querySelectorAll('img').length === 2, 'text-only copy preserves both local originals in the draft');
    act('apply');
    check(modal.open && native.value === 'Штатный черновик' && status().includes('Загрузите'), 'unfinished files cannot enter composer');
    act('close');
    const persisted = await readStoredDraft('72:chat501');
    check(persisted.files.length === 2 && persisted.files.every(([, local]) => local.file instanceof File && local.file.name === 'capture.png'), 'IndexedDB stores the original files in the scoped draft');
    await open();
    check(canvas.querySelectorAll('img').length === 2, 'draft restores original files');

    root.querySelector('.folder').value = '317';
    act('upload');
    await waitFor(() => canvas.querySelectorAll('button[data-action=resolve]').length === 1 && status().includes('вернул ID'), 'mock disk upload');
    check(requests.length === 2 && requests.every(request => request.method === 'disk.folder.uploadfile'), 'session adapter uses only disk upload');
    act('resolve');
    urlForm(location.origin + '/disk/showFile/102/');
    act('close');
    await open();
    check(!canvas.querySelector('button[data-action=resolve]'), 'resolved image URL survives reopening draft');
    act('apply');
    check(!modal.open && inputs === 1 && sends === 0, 'ordinary composer receives input without clicking send');
    check(native.value.includes('/disk/showFile/101/?signature=fixture') && native.value.includes('/disk/showFile/102/') && !native.value.includes('auth='), 'handoff includes only recipient image links', native.value);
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
    act('close');
    document.querySelector('section').removeAttribute('data-dialog-id');
    native.__vueParentComponent = { props: { dialogId: 'chat503' } };
    await open();
    check(root.querySelector('button[data-action="apply"]').textContent === 'В поле чата', 'the native component dialog id identifies a chat without DOM attributes');
    act('close');
    delete native.__vueParentComponent;
    await open();
    check(root.querySelector('button[data-action="apply"]').textContent === 'В текущее поле', 'unknown dialog permits a guarded native handoff');
    setSource('Текст со скриншотом');
    select(textIn(canvas, 'Текст со скриншотом'), 'Текст со скриншотом'.length);
    fileEvent('paste');
    act('apply');
    check(modal.open && inputs === 1, 'unknown chat and local image require explicit handoff');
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

    document.querySelector('#result').textContent = 'PASS\n' + pass.join('\n');
  } catch (error) {
    document.querySelector('#result').textContent = 'FAIL\n' + error.stack + '\n' + canvas.innerHTML + '\n' + pass.join('\n');
  }
})();
