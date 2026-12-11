(() => {
  'use strict';

  const { core, disk, composer, settings, examples, workEmoji, templateLibrary, sheet, darkSheet } = editorModules;
  const origin = location.origin;
  const mounts = new Map();
  const memory = new Map();
  const uploadJobs = new Map();
  const sendWatchers = new Map();
  const deletingDrafts = new Set();
  let state;
  let scanFrame;
  let mentionPicker;
  let backupTimer;

  const element = (tag, properties = {}) => Object.assign(document.createElement(tag), properties);
  function button(label, action, className = '', title = label) {
    const node = element('button', { type: 'button', textContent: label, className, title });
    node.dataset.action = action;
    node.setAttribute('aria-label', title);
    return node;
  }
  function group(...nodes) {
    const wrapper = element('div', { className: 'group' });
    wrapper.append(...nodes);
    return wrapper;
  }
  function field(tag, label, properties = {}) {
    const node = element(tag, properties);
    node.setAttribute('aria-label', label);
    return node;
  }
  function select(label, options) {
    const node = field('select', label);
    for (const [value, text] of options) node.add(new Option(text, value));
    return node;
  }
  function attachShadow() {
    const host = element('div');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.adoptedStyleSheets = [sheet];
    return { host, shadow };
  }

  const { host, shadow } = attachShadow();
  host.dataset.betterbitrixEditor = 'dialog';
  const themeRoot = document.documentElement;
  const syncEditorTheme = () => {
    shadow.adoptedStyleSheets = themeRoot.getAttribute('data-betterbitrix-chat-theme') === 'dark' ? [sheet, darkSheet] : [sheet];
  };
  syncEditorTheme();
  new MutationObserver(syncEditorTheme).observe(themeRoot, {
    attributes: true, attributeFilter: ['data-betterbitrix-chat-theme']
  });
  const dialog = element('dialog');
  dialog.setAttribute('aria-labelledby', 'editor-title');
  const mentionPortal = element('div', { slot: 'native-mention-picker' });
  mentionPortal.dataset.betterbitrixMentionPortal = '';
  mentionPortal.style.cssText = 'position:fixed;inset:0;z-index:1000;pointer-events:none';
  const mentionAnchor = element('span', { className:'bb-native-mention-anchor' });
  mentionAnchor.style.cssText = 'position:absolute;display:block;width:1px;pointer-events:none';
  mentionAnchor.setAttribute('aria-hidden','true');
  const mentionPortalStyle = element('style', { textContent:
    '[data-betterbitrix-mention-portal] > :not(.bb-native-mention-anchor){pointer-events:auto}' });
  document.head.append(mentionPortalStyle);
  const mentionSlot = element('slot', { name: 'native-mention-picker' });
  host.append(mentionPortal);
  const frame = element('div', { className: 'frame' });
  const header = element('header');
  const settingsToggle = button('Настройки', 'settings');
  settingsToggle.setAttribute('aria-controls', 'editor-settings');
  const headerActions = group(settingsToggle, button('', 'close', 'close', 'Закрыть'));
  header.append(element('h2', { id: 'editor-title', className:'sr-only', textContent: 'Редактор сообщения' }), headerActions);

  const center = element('div', { className: 'center' });
  const nav = element('nav', { className:'mode-switch' });
  const tabs = group(button('Редактор', 'visual', 'tab'), button('Предпросмотр', 'preview', 'tab'), button('BBCode', 'source', 'tab'));
  const widths = group(button('Широкий', 'wide', 'width'), button('Узкий', 'narrow', 'width'));
  const clearEditor = button('Очистить', 'clear-editor', 'clear-editor', 'Очистить поле (можно отменить)');
  nav.append(tabs, widths);
  header.insertBefore(nav, headerActions);

  const toolbar = element('div', { className:'toolbar selection-toolbar', hidden:true });
  toolbar.setAttribute('aria-label', 'Форматирование');
  const styles = [['B', 'bold', 'Жирный'], ['I', 'italic', 'Курсив'], ['U', 'underline', 'Подчёркнутый'], ['S', 'strikeThrough', 'Зачёркнутый']];
  const styleMenu = element('details', { className: 'style-menu' });
  const styleSummary = element('summary', { textContent: 'Стиль' });
  styleSummary.setAttribute('aria-label', 'Стиль абзаца и размер текста');
  const styleOptions = element('div', { className: 'style-options' });
  for (const [value, label, size, bold] of [
    ['normal', 'Обычный текст', 15], ['heading', 'Заголовок', 24, true], ['section', 'Раздел', 18, true], ['caption', 'Подпись', 12]
  ]) {
    const option = button('', 'style', 'style-option', label);
    option.dataset.style = value;
    const sample = element('span', { textContent: label });
    sample.style.fontSize = size + 'px';
    if (bold) sample.style.fontWeight = '700';
    option.append(sample, element('small', { textContent: value === 'normal' ? 'По умолчанию' : size + ' px' }));
    styleOptions.append(option);
  }
  const manualSizes = element('div', { className: 'manual-sizes' });
  for (let size = 8; size <= 30; size++) {
    const option = button('', 'style', 'size-option', size + ' px');
    option.dataset.style = size;
    const sample = element('span', { textContent: 'Аа' });
    sample.style.fontSize = size + 'px';
    option.append(sample, element('small', { textContent: String(size) }));
    manualSizes.append(option);
  }
  styleOptions.append(manualSizes);
  styleMenu.append(styleSummary, styleOptions);
  const hex = field('input', 'Цвет HEX', { className: 'hex', placeholder: '#RRGGBB', maxLength: 7, spellcheck: false });
  const picker = field('input', 'Выбрать цвет на палитре', { type: 'color', value: '#4799dc' });
  const accent = select('Пресет', [['', 'Пресеты']]);
  for (const [prefix, label, entries] of [['callout', 'Информационные блоки', core.callouts], ['template', 'Шаблоны сообщений', core.templates],
    ['example', 'Примеры сообщений', examples]]) {
    const options = element('optgroup', { label });
    for (const [key, { title, symbol }] of Object.entries(entries)) {
      options.append(new Option([symbol, title].filter(Boolean).join(' '), `${prefix}:${key}`));
    }
    accent.append(options);
  }
  const colorToggle = button('Цвет', 'palette');
  const mentionToggle = button('+ Сотрудник', 'mention', '', 'Упомянуть сотрудника');
  mentionToggle.setAttribute('aria-haspopup', 'dialog');
  mentionToggle.setAttribute('aria-expanded', 'false');
  const templateToggle = button('Шаблоны', 'template-library');
  templateToggle.setAttribute('aria-controls', 'editor-template-library');
  templateToggle.setAttribute('aria-expanded', 'false');
  const templatePanel = element('aside', { id:'editor-template-library', className:'template-library', hidden:true });
  templatePanel.setAttribute('aria-label', 'Библиотека шаблонов');
  const categoryChoices = Object.entries(templateLibrary.categories);
  const templateScope = select('Группа шаблонов', [['', 'Все'], ...categoryChoices, ['own', 'Мои']]);
  const templateQuery = field('input', 'Поиск шаблонов', { type:'search', placeholder:'Найти шаблон…', maxLength:60, autocomplete:'off' });
  const templateSave = button('Сохранить', 'template-create', '', 'Сохранить текущий черновик как шаблон');
  const templateList = element('div', { className:'template-list' });
  const templateStatus = element('p', { className:'template-status' });
  templateStatus.setAttribute('role', 'status');
  const templateForm = element('form', { className:'template-form', hidden:true });
  const templateName = field('input', 'Название шаблона', { type:'text', placeholder:'Название шаблона', maxLength:60, required:true, autocomplete:'off' });
  const templateCategory = select('Категория своего шаблона', categoryChoices);
  const templateUseDraft = field('input', 'Обновить текст из редактора', { type:'checkbox' });
  const templateUseDraftLabel = element('label');
  templateUseDraftLabel.append(templateUseDraft, ' Обновить текст из редактора');
  const templateSubmit = button('Сохранить', 'template-submit');
  templateSubmit.type = 'submit';
  const templateRemove = button('Удалить', 'template-remove');
  templateForm.append(templateName, templateCategory, templateUseDraftLabel, templateSubmit, button('Отмена', 'template-cancel'), templateRemove);
  const templateHeading = element('div', { className:'template-heading' });
  templateHeading.append(element('h3', { textContent:'Библиотека' }),
    button('×', 'template-close', 'template-close', 'Скрыть библиотеку'));
  const templateFilters = group(templateQuery, templateScope);
  templateFilters.classList.add('template-filters');
  const templateTools = group(accent, templateSave);
  templateTools.classList.add('template-tools');
  const templateToolbar = element('div', { className:'template-toolbar' });
  templateToolbar.append(templateHeading, templateFilters, templateTools, templateForm, templateStatus);
  templatePanel.append(templateToolbar, templateList);
  headerActions.prepend(templateToggle);
  const workToggle = button('Эмодзи', 'work-emoji', '', 'Рабочие эмодзи');
  workToggle.setAttribute('aria-controls', 'editor-work-emoji');
  workToggle.setAttribute('aria-expanded', 'false');
  const workBar = element('section', { id: 'editor-work-emoji', className: 'work-emoji-bar', hidden: true });
  workBar.setAttribute('aria-label', 'Рабочие эмодзи');
  const workFilter = field('input', 'Поиск рабочих эмодзи', {
    type: 'search', placeholder: 'Jira, созвон, дедлайн…', maxLength: 80, autocomplete: 'off'
  });
  const workGrid = element('div', { className: 'work-emoji-grid' });
  workBar.append(workFilter, workGrid);
  const linkToggle = button('Ссылка', 'link');
  const quoteToggle = button('❞', 'quote', 'icon', 'Цитата');
  toolbar.append(...styles.map(([label, action, title]) => button(label, action, `icon ${action}`, title)), linkToggle, quoteToggle, colorToggle, styleMenu);
  const commandControls = element('div', { hidden:true });
  commandControls.append(button('↶', 'undo', 'icon', 'Отменить'), button('↷', 'redo', 'icon', 'Повторить'),
    clearEditor, button('Изображения', 'media'), mentionToggle, workToggle);
  const commandsToggle = button('Ещё ▾', 'editor-commands', 'commands-toggle', 'Команды редактора');
  commandsToggle.setAttribute('aria-controls', 'editor-command-palette');
  commandsToggle.setAttribute('aria-expanded', 'false');
  // Visible shortcuts and the command palette invoke the same editor actions.
  const quickBar = element('div', { className:'quick-toolbar' });
  quickBar.setAttribute('role','toolbar');
  quickBar.setAttribute('aria-label','Инструменты редактора');
  quickBar.setAttribute('aria-orientation','horizontal');
  const quickIcons = {
    undo:'<path d="M8 5 3 10l5 5M3 10h10a5 5 0 0 1 5 5v2"/>',
    redo:'<path d="m16 5 5 5-5 5m5-5H11a5 5 0 0 0-5 5v2"/>',
    palette:'<path d="m5 17 5-12h2l5 12M7 13h8m-11 7h16"/>',
    link:'<path d="M10 13.9a3.4 3.4 0 0 0 4.8 0l3.6-3.6a3.4 3.4 0 0 0-4.8-4.8l-1.6 1.6m2 3a3.4 3.4 0 0 0-4.8 0l-3.6 3.6a3.4 3.4 0 0 0 4.8 4.8l1.6-1.6"/>',
    media:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/>',
    mention:'<circle cx="11" cy="11.5" r="3.1"/><path d="M14.2 8.4v5a2 2 0 0 0 4 0v-2a7 7 0 1 0-2.9 5.5"/>',
    gif:'<rect x="2.1" y="4.3" width="19.8" height="15.4" rx="4"/><path d="M8.8 9.5h-2v5h2v-2H8m3.3-3v5m2.8 0v-5h3.1m-3.1 2.4h2.3"/>',
    'work-emoji':'<circle cx="12" cy="12" r="8"/><path d="M8.5 13.5c1.8 2.5 5.2 2.5 7 0M9 10h.1m5.8 0h.1"/>',
    quote:'<path d="M6 9h4v4H6zm8 0h4v4h-4zM10 13c0 2-1 3-2.5 4M18 13c0 2-1 3-2.5 4"/>',
    bullet:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
    number:'<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 11a1.5 1.5 0 1 1 2.4 1.2L3.5 14h3M3.5 17h2.7l-1.6 1.5c2.6-.3 2.2 2.8-1 2"/>',
    separator:'<path d="M4 12h16"/>'
  };
  const makeQuick = (action, label, glyph = '') => {
    const node = button(glyph, 'quick-tool', 'quick-button', label);
    node.dataset.quick = action;
    if (quickIcons[action]) node.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + quickIcons[action] + '</svg>';
    if (['bold','italic','underline','strikeThrough'].includes(action)) {
      node.classList.add(action);
      node.setAttribute('aria-pressed','false');
    }
    return node;
  };
  const quickGroup = (label, ...controls) => {
    const node = element('div',{ className:'quick-group' });
    node.setAttribute('role','group');
    node.setAttribute('aria-label',label);
    node.append(...controls);
    return node;
  };
  const quickStyle = select('Стиль абзаца', [
    ['', 'Стиль'], ['normal','Обычный'], ['heading','Заголовок'], ['section','Раздел'], ['caption','Подпись']
  ]);
  quickStyle.className = 'quick-style';
  const quickSize = select('Размер текста', [['','Размер'], ...Array.from({ length:23 }, (_, i) => [String(i+8), String(i+8) + ' px'])]);
  quickSize.className = 'quick-size';
  const quickColor = makeQuick('palette','Цвет текста');
  quickColor.classList.add('quick-labeled');
  quickColor.append(element('span',{ textContent:'Цвет' }));
  const historyTools = quickGroup('История',makeQuick('undo','Отменить'),makeQuick('redo','Повторить'));
  const textTools = quickGroup('Форматирование',quickStyle,quickSize,
    ...styles.map(([glyph,action,label])=>makeQuick(action,label,glyph)),
    quickColor,makeQuick('bullet','Маркированный список'),makeQuick('number','Нумерованный список'),
    makeQuick('quote','Цитата'),makeQuick('separator','Разделитель'));
  const gifButton = editorModules.gifPicker ? makeQuick('gif','Найти GIF') : null;
  if (gifButton) {gifButton.setAttribute('aria-haspopup','dialog');gifButton.setAttribute('aria-expanded','false');}
  let gifDraft, gifMenu;
  const insertTools = quickGroup('Вставка',makeQuick('link','Ссылка'),makeQuick('media','Изображения'),
    makeQuick('mention','Упомянуть сотрудника'),makeQuick('work-emoji','Рабочие эмодзи'),...(gifButton ? [gifButton] : []));
  if (gifButton) gifMenu = editorModules.gifPicker.attach(gifButton, url=>{
    if (gifDraft!==state || !validTemplateSession()) {if(state) say('Диалог изменился. Откройте редактор снова.',true);return;}
    state.history.stopGrouping();
    const inserted = addPictures([{url}], null);
    state.history.stopGrouping();
    if (inserted) say('GIF добавлена в черновик.');
    else say('Не удалось вставить GIF в черновик.',true);
  });
  quickBar.append(historyTools,textTools,insertTools,quickGroup('Другие действия',commandsToggle));
  historyTools.firstElementChild.tabIndex = 0;
  for (const control of [...quickBar.querySelectorAll('button,select')].slice(1)) control.tabIndex = -1;

  function quickAvailability(mode) {
    utilityStrip.hidden = mode === 'preview';
    textTools.hidden = insertTools.hidden = mode !== 'visual';
    if (utilityStrip.hidden) return;
    const available = quickFocusable();
    if (!available.some(node=>node.tabIndex===0)) quickFocusAt(available[0]);
  }
  function quickFocusable() {
    return [...quickBar.querySelectorAll('button,select')].filter(el=>!el.disabled && !el.closest('[hidden]'));
  }
  function quickFocusAt(node, focus = false) {
    if (!node) return;
    for (const el of quickBar.querySelectorAll('button,select')) el.tabIndex = el === node ? 0 : -1;
    if (focus) node.focus();
  }
  function refreshQuickFormatting() {
    const selected = getSelection();
    const available = state?.mode==='visual' && state.ready && !!selected?.anchorNode && canvas.contains(selected.anchorNode);
    for (const node of textTools.querySelectorAll('[aria-pressed]')) {
      let active = false;
      if (available) {
        try { active = document.queryCommandState(node.dataset.quick); } catch { /* Browser-specific formatting state. */ }
      }
      node.setAttribute('aria-pressed',String(active));
    }
  }

  const commandPanel = element('section', { id:'editor-command-palette', className:'command-palette', hidden:true });
  commandPanel.setAttribute('aria-label', 'Команды редактора');
  const commandQuery = field('input', 'Поиск команды', { type:'search', placeholder:'Ссылка, галерея, список…', autocomplete:'off' });
  const commandList = element('div', { className:'command-list' });
  const commandHint = element('small', { textContent:'↑ ↓ выбор · Enter выполнить · Esc закрыть' });
  commandPanel.append(commandQuery, commandList, commandHint);
  const commandGroups = [
    ['Вставить', [['link','Ссылка','url'],['media','Изображения','картинка фото галерея'],['mention','Упомянуть сотрудника','имя тег'],['work-emoji','Рабочие эмодзи','jira miro смайл'],['quote','Цитата','блок']]],
    ['Формат', [['style-heading','Заголовок','стиль h1'],['style-normal','Обычный текст','без размера'],['bullet','Маркированный список','буллет'],['number','Нумерованный список','цифры'],['todo','Пункты задач','чеклист'],['done','Отметить выполненным','чеклист'],['separator','Разделитель','линия'],['code','Блок кода','моноширинный code']]],
    ['Черновик', [['undo','Отменить','ctrl z undo'],['redo','Повторить','redo'],['clear-editor','Очистить поле','удалить текст']]]
  ];
  let commandTrigger = null;
  let commandPositionAnchor = null;
  let activeCommand = 0;
  const paletteBar = element('div', { className: 'inline-form palette', hidden: true });
  for (const { title, color } of core.palette) {
    const swatch = button(title, 'swatch', 'swatch');
    swatch.dataset.color = color;
    swatch.style.setProperty('--swatch', color);
    paletteBar.append(swatch);
  }
  paletteBar.append(picker, hex, button('Применить HEX', 'color'), button('Без цвета', 'clear-color'));

  const urlBar = element('form', { className: 'inline-form', hidden: true });
  const urlField = field('input', 'Адрес ссылки', { type: 'text', inputMode: 'url', placeholder: 'https://…', spellcheck: false, autocomplete: 'off' });
  const urlLabel = field('input', 'Текст ссылки', { type: 'text', placeholder: 'Текст ссылки' });
  const files = field('input', 'Выбрать файлы', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp', hidden: true });
  const chooseFiles = button('Выбрать файлы', 'files');
  const thumbnails = field('input', 'Миниатюры', { type: 'checkbox' });
  const thumbnailsLabel = element('label', { className: 'thumbnail-option' });
  thumbnailsLabel.append(thumbnails, 'Миниатюры');
  const urlOk = button('Вставить', 'url-ok');
  urlOk.type = 'submit';
  const mediaHelp = element('span', { className: 'disk-help', textContent: 'Одна картинка — отдельная строка. Несколько адресов или файлов за раз — галерея.' });
  urlBar.append(urlField, urlLabel, urlOk, chooseFiles, thumbnailsLabel, button('Отмена', 'url-cancel'), files, mediaHelp);

  const diskBar = element('div', { className: 'inline-form', hidden: true });
  const diskFolder = element('span', { className: 'disk-help' });
  const diskSettings = button('Указать папку', 'settings');
  const upload = button('Загрузить на Диск', 'upload');
  diskBar.append(upload, diskSettings, diskFolder);
  const settingsPanel = element('section', { id: 'editor-settings', className: 'settings-panel', hidden: true });
  settingsPanel.setAttribute('aria-labelledby', 'disk-settings-title');
  const settingsForm = element('form', { className: 'settings-form' });
  const folder = field('input', 'ID папки Диска', { id: 'editor-disk-folder', className: 'folder', inputMode: 'numeric', placeholder: 'ID папки', maxLength: 15 });
  const folderHelp = element('p', { id: 'editor-disk-help', textContent: 'Укажите папку с доступом для получателей. Настройка общая для всех чатов этого аккаунта на портале. Пустое поле сбрасывает выбор.' });
  folder.setAttribute('aria-describedby', folderHelp.id);
  const saveSetting = button('Сохранить', 'settings-save', 'primary');
  saveSetting.type = 'submit';
  const settingsMessage = element('p', { className: 'status' });
  settingsMessage.setAttribute('role', 'status');
  settingsForm.append(group(element('label', { htmlFor: folder.id, textContent: 'ID папки Диска' }), folder, saveSetting, button('Отмена', 'settings-close')),
    folderHelp, settingsMessage);
  settingsPanel.append(element('h3', { id: 'disk-settings-title', textContent: 'Диск Битрикс24' }), settingsForm);
  const delivery = element('div', { className: 'inline-form delivery', hidden: true });
  const deliveryNote = element('p', { className: 'disk-help' });
  const confirmDelivery = button('Перенести текст', 'confirm-text');
  const nativeImage = button('Вложение через Ctrl+V', 'native-image');
  const deliveryDownloads = group();
  delivery.append(deliveryNote, confirmDelivery, nativeImage, button('К загрузке на Диск', 'disk-options'), deliveryDownloads);
  const handoffNotice = element('p', { className: 'handoff-notice', hidden: true });
  handoffNotice.setAttribute('role', 'status');

  const workspace = element('div', { className: 'workspace' });
  const canvas = field('div', 'Текст сообщения', { className: 'canvas', contentEditable: 'true', spellcheck: true });
  canvas.setAttribute('role', 'textbox');
  canvas.setAttribute('aria-multiline', 'true');
  canvas.setAttribute('aria-placeholder', 'Напишите сообщение или вставьте изображение');
  const source = field('textarea', 'Исходный BBCode', { className: 'source', spellcheck: false, hidden: true });
  const previewArea = element('div', { className: 'preview-area', hidden: true });
  const preview = element('div', { className: 'canvas preview' });
  previewArea.append(preview, element('p', { className: 'preview-note', textContent: 'Приблизительный вид. Размер превью и перенос изображений зависят от клиента Битрикс24.' }));
  workspace.append(canvas, source, previewArea);
  const editorChrome = element('div', { className: 'editor-chrome' });
  editorChrome.append(toolbar);
  const editorPopups = element('div', { className:'editor-popups' });
  editorPopups.append(workBar, paletteBar, urlBar);
  center.append(diskBar, settingsPanel, workspace);

  const footer = element('footer');
  const status = element('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const apply = button('В поле чата', 'apply', 'primary');
  const send = button('Отправить', 'send', 'primary');
  const recover = button('Восстановить черновик', 'recover');
  recover.hidden = true;
  const draftPicker = element('details', { className: 'draft-picker' });
  const draftSummary = element('summary', { textContent: 'Открыть черновик…' });
  const draftList = element('ul', { className: 'draft-list' });
  draftList.setAttribute('aria-label', 'Сохранённые черновики');
  draftPicker.append(draftSummary, draftList);
  draftPicker.hidden = true;
  footer.append(status, group(recover, draftPicker, apply, send));
  const utilityStrip = element('div', { className:'utility-strip' });
  utilityStrip.append(quickBar, editorPopups);
  const editorMain = element('div', { className:'editor-main' });
  editorMain.append(header, utilityStrip, center, delivery, footer, editorChrome, commandPanel, commandControls);
  frame.append(editorMain, templatePanel);
  dialog.append(frame, mentionSlot);
  shadow.append(dialog, handoffNotice);
  document.body.append(host);

  function say(message = '', error = false) {
    status.textContent = message;
    status.toggleAttribute('data-error', error);
  }

  function pictureRow(row, editable) {
    const wrapper = element('div', { className: 'media-row' });
    wrapper.dataset.images = core.mediaSource(row);
    wrapper.contentEditable = 'false';
    const allIcons = row.every(image => image.icon);
    const list = element('div', { className: `media-list ${allIcons ? 'thumbnails' : row.length === 1 ? 'single' : 'gallery'}` });
    const controls = element('div', { className: 'media-tools' });
    const layout = element('span', { className: 'media-layout', textContent: allIcons ? `Миниатюры · ${row.length}` :
      row.length === 1 ? 'Одиночное изображение' : `Галерея · ${row.length}` });
    for (const [index, image] of row.entries()) {
      const local = state.files.get(image.id);
      const displayUrl = image.url ?? local?.view;
      const objectUrl = local?.objectUrl;
      const href = displayUrl ?? objectUrl;
      const label = local?.file.name ?? image.icon?.title?.replaceAll('_', ' ') ?? 'Изображение';
      const figure = element('figure');
      figure.dataset.position = index;
      if (href) {
        const pic = element('img', { alt: label, draggable: false, referrerPolicy: 'same-origin', src: editable ? objectUrl ?? href : href });
        if (image.icon) {
          pic.style.maxWidth = `min(100%, ${image.icon.width ?? image.icon.size ?? 100}px)`;
          pic.style.maxHeight = `${image.icon.height ?? image.icon.size ?? 100}px`;
          if (image.icon.title) pic.title = label;
        }
        const link = element('a', { href, target: '_blank', rel: 'noopener noreferrer', title: 'Открыть изображение' });
        if (editable) {
          figure.append(pic);
          pic.draggable = true;
        }
        else { link.append(pic); figure.append(link); }
        const fallback = element('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: displayUrl ?? label, className: 'broken', hidden: true });
        figure.append(fallback);
        const status = uploadJobs.has(image.id) ? (local?.diskId ? 'Проверяем ссылку Диска…' : 'Загружаем на Диск…') :
          local?.error || (local?.uncertain ? 'Диск не подтвердил загрузку.' : local && !displayUrl ? 'Локальный файл' : '');
        if (status) figure.append(element('figcaption', { textContent: status }));
      } else {
        figure.append(element('span', { textContent: 'Файл недоступен. Добавьте изображение заново.' }));
      }
      if (editable && row.length > 1) {
        const remove = button('×', 'remove-image', 'remove-image', `Удалить изображение ${index + 1}`);
        figure.append(remove);
      }
      list.append(figure);
      if (editable && local) {
        if (!local.view) {
          const resolve = button(local.diskId ? `Ссылка для файла №${local.diskId}` : 'Указать ссылку', 'resolve');
          resolve.dataset.id = image.id;
          controls.append(resolve);
          if (local.diskId && local.error) {
            const attach = button('Вставить вложение Диска', 'disk-attachment');
            attach.dataset.id = image.id;
            controls.append(attach);
          }
        }
        const save = element('a', { href: objectUrl, download: local.file.name, textContent: 'Скачать оригинал' });
        if (local.view) controls.append(element('a', { href: local.view, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ссылка Диска' }));
        controls.append(save);
      }
    }
    wrapper.append(list);
    if (editable) {
      controls.prepend(layout);
      controls.append(button('Добавить в строку', 'append-row'), button('Подпись', 'caption-row'));
      if (row.length > 1) controls.append(button('Разнести по строкам', 'split-row'));
      controls.append(button('Удалить строку', 'remove-row'));
      wrapper.append(controls);
    }
    return wrapper;
  }

  function workLogo(item, inline = false) {
    const icon = element('img', { alt: '', draggable: false, decoding: 'async', referrerPolicy: 'no-referrer',
      className: inline ? 'work-inline-icon' : 'work-picker-icon', src: item.url });
    if (inline) icon.dataset.workIcon = item.code;
    return icon;
  }

  function renderWorkChoices() {
    const choices = workEmoji.search(workFilter.value).map(item => {
      const tile = button('', 'insert-work-emoji', 'work-emoji-tile', item.title);
      tile.dataset.emoji = item.id;
      const symbol = item.url ? workLogo(item) : element('span', { className: 'work-emoji-glyph', textContent: item.emoji });
      symbol.setAttribute('aria-hidden', 'true');
      tile.append(symbol, element('span', { textContent: item.title }));
      return tile;
    });
    workGrid.replaceChildren(...(choices.length ? choices : [element('span', { textContent: 'Ничего не найдено.' })]));
  }

  function closeCommands(focus = false) {
    if (commandPanel.hidden) return;
    commandPanel.hidden = true;
    commandTrigger = null;
    const anchor = commandPositionAnchor?.button;
    commandPositionAnchor = null;
    commandsToggle.setAttribute('aria-expanded', 'false');
    if (focus) {
      if (anchor?.isConnected) anchor.focus({ preventScroll:true });
      else if (state?.mode === 'source') source.focus();
      else restoreSelection();
    }
  }

  function renderCommands() {
    const words = commandQuery.value.toLocaleLowerCase('ru').replace(/ё/g,'е').trim().split(/\s+/u).filter(Boolean);
    let nextIndex = 0;
    const groups = commandGroups.flatMap(([label, entries]) => {
      if (state?.mode === 'source' && label !== 'Черновик') return [];
      const matches = entries.filter(row => words.every(word => (label + ' ' + row.join(' ')).toLocaleLowerCase('ru').replace(/ё/g,'е').includes(word)));
      if (!matches.length) return [];
      const section = element('div', { className:'command-group' });
      section.append(element('p', { textContent:label }));
      for (const [action, title] of matches) {
        const node = button(title, 'run-command', 'command-item');
        node.dataset.command = action;
        node.setAttribute('aria-current', String(nextIndex++ === activeCommand));
        section.append(node);
      }
      return [section];
    });
    commandList.replaceChildren(...(groups.length ? groups : [element('p', { textContent:'Нет такой команды.' })]));
  }

  function rangeAnchor(range) {
    if (!range || !canvas.contains(range.commonAncestorContainer)) return null;
    const rect = range.getBoundingClientRect();
    return rect.height > 0 ? rect : null;
  }

  function positionCommands() {
    if (commandPanel.hidden || !commandPositionAnchor) return;
    const { button: anchorButton, range, caret } = commandPositionAnchor;
    const area = editorMain.getBoundingClientRect();
    const writing = center.getBoundingClientRect();
    const buttonRect = anchorButton?.getBoundingClientRect();
    const anchor = (buttonRect?.height ? buttonRect : null) ?? rangeAnchor(range) ??
      { left:writing.left + 18, right:writing.left + 18, top:writing.top + 16, bottom:writing.top + 34 };
    const inset = 8, gap = 6;
    const width = Math.min(caret ? 272 : 322, Math.max(100, writing.width - inset * 2));
    const maxHeight = caret ? 180 : 260;
    const belowStart = Math.max(writing.top + 4, anchor.bottom + gap);
    const aboveEnd = Math.min(writing.bottom - 4, anchor.top - gap);
    const below = Math.max(0, writing.bottom - inset - belowStart);
    const above = Math.max(0, aboveEnd - writing.top - inset);
    const flip = caret && below < maxHeight && above > below;
    const room = flip ? above : below;
    const height = Math.min(maxHeight, Math.max(46, room));
    const x = Math.max(writing.left + inset, Math.min(writing.right - width - inset, anchor.left));
    commandPanel.style.width = width + 'px';
    commandPanel.style.maxHeight = height + 'px';
    commandPanel.style.left = x - area.left + 'px';
    const y = flip ? aboveEnd - commandPanel.offsetHeight : belowStart;
    commandPanel.style.top = Math.max(writing.top + 4, Math.min(writing.bottom - commandPanel.offsetHeight - 4, y)) - area.top + 'px';
    commandPanel.dataset.placement = flip ? 'above' : 'below';
  }

  function openCommands(trigger = null, anchorButton = null) {
    if (!state?.ready || state.transferring || state.mode === 'preview') return;
    if (!commandPanel.hidden) { closeCommands(true); return; }
    closeWork();
    closeUrl();
    closeMention();
    paletteBar.hidden = true;
    colorToggle.setAttribute('aria-expanded', 'false');
    styleMenu.open = false;
    commandTrigger = trigger;
    commandPositionAnchor = { button:anchorButton, range:trigger ?? state.range?.cloneRange(), caret:!anchorButton };
    commandPanel.classList.toggle('at-caret', !anchorButton);
    commandQuery.value = '';
    activeCommand = 0;
    commandPanel.hidden = false;
    toolbar.hidden = true;
    commandsToggle.setAttribute('aria-expanded', 'true');
    renderCommands();
    commandList.scrollTop = 0;
    positionCommands();
    commandQuery.focus({ preventScroll:true });
  }

  function runCommand(action) {
    if (commandPanel.hidden || !state?.ready || state.mode === 'preview' ||
        (state.mode === 'source' && !['undo','redo','clear-editor'].includes(action))) return;
    const owner = state;
    if (location.href !== owner.location || composer.context(window, owner.native) !== owner.key ||
        composer.account(window) !== owner.account || !composer.composers(document).includes(owner.native)) {
      closeCommands();
      say('Диалог изменился. Откройте редактор снова.', true);
      return;
    }
    const trigger = commandTrigger;
    closeCommands();
    if (trigger && canvas.contains(trigger.commonAncestorContainer) && trigger.toString() === '/') {
      trigger.deleteContents();
      trigger.collapse(true);
      state.range = trigger;
      restoreSelection();
      record();
    }
    if (action === 'style-heading' || action === 'style-normal') { lineStyle(action.slice(6)); return; }
    if (action === 'code') { lineStyle('code'); return; }
    if (['bullet','number','todo','done','separator'].includes(action)) { lineAction(action); return; }
    const target = [...commandControls.querySelectorAll('button'), linkToggle, quoteToggle].find(button => button.dataset.action === action);
    target?.click();
  }

  let toolbarFrame = 0;
  function syncSelectionToolbar() {
    if (toolbarFrame) return;
    toolbarFrame = requestAnimationFrame(() => {
      toolbarFrame = 0;
      if (!dialog.open || !state?.ready || state.mode !== 'visual' || !commandPanel.hidden) {
        toolbar.hidden = true;
        return;
      }
      if (!toolbar.hidden && (toolbar.contains(shadow.activeElement) || styleMenu.open)) return;
      const selection = getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      if (!range || range.collapsed || !canvas.contains(range.commonAncestorContainer) ||
          shadow.activeElement !== canvas || !range.toString().trim()) {
        toolbar.hidden = true;
        return;
      }
      const text = range.getBoundingClientRect(), within = center.getBoundingClientRect(), area = editorMain.getBoundingClientRect();
      if (!text.width || text.bottom < within.top || text.top > within.bottom) {
        toolbar.hidden = true;
        return;
      }
      toolbar.hidden = false;
      const width = toolbar.offsetWidth, height = toolbar.offsetHeight;
      const x = Math.max(8, Math.min(area.width - width - 8, (text.left + text.right - width) / 2 - area.left));
      const above = text.top - height - 8;
      const y = above >= within.top + 2 ? above : Math.min(within.bottom - height - 4, text.bottom + 8);
      toolbar.style.left = x + 'px';
      toolbar.style.top = Math.max(within.top + 2, y) - area.top + 'px';
    });
  }

  function closeTemplatePanel(focus = false) {
    if (templatePanel.hidden) return;
    templatePanel.hidden = true;
    dialog.removeAttribute('data-library-open');
    if (state) state.templateTrial = null;
    templateToggle.setAttribute('aria-expanded', 'false');
    templateForm.hidden = true;
    templateForm.dataset.templateId = '';
    if (focus) templateToggle.focus({ preventScroll:true });
  }

  function templateNotice(message, error = false) {
    templateStatus.textContent = message;
    templateStatus.toggleAttribute('data-error', error);
  }

  function userTemplates() {
    try { return templateLibrary.load(window.localStorage, state?.account); }
    catch {
      templateNotice('Не удалось прочитать свои шаблоны. Готовые по-прежнему доступны.', true);
      return [];
    }
  }

  function renderTemplates() {
    if (templatePanel.hidden) return;
    const entries = templateLibrary.filter(userTemplates(), templateScope.value, templateQuery.value);
    const children = entries.map(item => {
      const row = element('div', { className:'template-row' });
      const insert = button('', 'template-insert', 'template-open', 'Вставить: ' + item.title);
      insert.dataset.templateId = item.id;
      insert.append(element('strong', { textContent:item.title }),
        element('small', { textContent:item.detail ?? templateLibrary.categories[item.category] }));
      row.append(insert);
      if (item.own) {
        const edit = button('Изменить', 'template-edit', '', 'Изменить: ' + item.title);
        edit.dataset.templateId = item.id;
        row.append(edit);
      }
      return row;
    });
    templateList.replaceChildren(...(children.length ? children : [
      element('p', { textContent:templateScope.value === 'own' && !templateQuery.value ?
        'Здесь будут твои шаблоны. Сохрани текущий черновик, чтобы добавить первый.' : 'Ничего не найдено.' })
    ]));
  }

  function templateEntry(id) {
    return templateLibrary.builtins.find(item => item.id === id) ?? userTemplates().find(item => item.id === id);
  }

  function validTemplateSession() {
    return state?.ready && state.mode === 'visual' && !state.transferring &&
      location.href === state.location && composer.account(window) === state.account &&
      composer.context(window, state.native) === state.key && composer.composers(document).includes(state.native);
  }

  function insertTemplate(item) {
    if (!item || !validTemplateSession()) return;
    const before = value();
    const trial = state.templateTrial;
    const replacing = trial?.inserted === before;
    const original = replacing ? trial.original : before;
    const prefix = original.trim() ? original + '\n\n' : '';
    const combined = prefix + item.text;
    if (combined.length > 20000) {
      templateNotice('Шаблон не влезает в черновик. Сократи текст перед вставкой.', true);
      return;
    }
    state.history.stopGrouping();
    record();
    setVisual(combined);
    canvas.focus();
    if (!item.own) {
      const row = prefix ? prefix.split('\n').length : 1;
      const title = canvas.children[row];
      if (title) {
        const range = document.createRange();
        range.selectNodeContents(title);
        state.range = range;
      }
    }
    restoreSelection();
    record();
    state.history.stopGrouping();
    state.templateTrial = { original, inserted:combined };
    templateNotice(item.title + ': другой шаблон заменит этот пример, пока он не отредактирован.');
    say(replacing ? 'Заменил только вставленный шаблон.' : 'Шаблон вставлен в черновик.');
  }

  function showTemplateForm(item = null) {
    if (!validTemplateSession() || !state.account) {
      templateNotice('Сохранение своих шаблонов доступно после входа в Битрикс.', true);
      return;
    }
    if (!item && !value().trim()) {
      templateNotice('Сначала напиши сообщение или вставь готовый шаблон.', true);
      return;
    }
    templateForm.dataset.templateId = item?.id ?? '';
    templateName.value = item?.title ?? '';
    templateCategory.value = item?.category ?? (Object.hasOwn(templateLibrary.categories, templateScope.value) ? templateScope.value : 'team');
    templateUseDraft.checked = false;
    templateUseDraftLabel.hidden = !item;
    templateRemove.hidden = !item;
    templateRemove.textContent = 'Удалить';
    templateRemove.dataset.confirm = '';
    templateForm.hidden = false;
    templateNotice(item ? 'Можно изменить название и группу или взять текст из редактора.' : 'Сохраняется текст из редактора. Сообщение не отправляется.');
    templateName.focus();
  }

  function templateDraftText() {
    const text = value().trim();
    if (!text || text.length > templateLibrary.bodyLimit) throw Error('Для шаблона нужен текст длиной до 12 000 символов.');
    if (/\[disk=\d+\]/i.test(text)) throw Error('Убери отдельные вложения Диска. В шаблоне можно сохранить ссылки на материалы.');
    return core.outgoing(text, knownAttachments(), origin, state.known);
  }

  function closeWork(focus = false) {
    if (workBar.hidden) return;
    workBar.hidden = true;
    workToggle.setAttribute('aria-expanded', 'false');
    workGrid.replaceChildren();
    if (focus) restoreSelection();
  }

  function insertWork(item) {
    if (!item || workBar.hidden || !state?.ready || state.transferring || state.mode !== 'visual') return;
    if (location.href !== state.location || composer.account(window) !== state.account ||
      composer.context(window, state.native) !== state.key || !composer.composers(document).includes(state.native)) {
      closeWork();
      say('Диалог изменился. Откройте редактор снова.', true);
      return;
    }
    const range = restoreSelection();
    state.history.stopGrouping();
    let inserted;
    if (item.url && !range.startContainer.parentElement?.closest('code')) {
      const frag = document.createDocumentFragment();
      frag.append(workLogo(item, true), document.createTextNode(' ' + item.title));
      inserted = insertFragment(frag, range);
    } else {
      inserted = document.execCommand('insertText', false, item.emoji || item.title);
    }
    state.history.stopGrouping();
    if (!inserted) { say('Не удалось вставить эмодзи.', true); return; }
    closeWork();
    say('Эмодзи вставлено в черновик.');
  }

  function mentionToken(id, name) {
    const chip = element('span', { className: 'mention-chip', textContent: name.replace(/\s+/gu, ' ').trim(),
      contentEditable: 'false' });
    chip.dataset.mentionId = String(id);
    return chip;
  }

  function closeMention(focus = false) {
    const picker = mentionPicker;
    if (!picker) return;
    mentionPicker = null;
    mentionToggle.setAttribute('aria-expanded', 'false');
    try { picker.native?.destroy?.(); } catch { /* The portal may have already closed its popup. */ }
    mentionPortal.replaceChildren();
    if (focus && dialog.open) canvas.focus({ preventScroll: true });
  }

  function mentionContext(owner) {
    return state === owner && owner.ready && !owner.transferring && owner.mode === 'visual' &&
      location.href === owner.location && composer.context(window, owner.native) === owner.key &&
      composer.account(window) === owner.account && composer.composers(document).includes(owner.native);
  }

  async function openMention(triggerRange = null, anchorButton = null) {
    if (!state?.ready || state.transferring || state.mode !== 'visual') return;
    if (mentionPicker) { closeMention(true); return; }
    if (!mentionContext(state) || !state.account) { say('Откройте редактор из нужного чата.', true); return; }
    closeWork();
    const picker = { owner: state, range: triggerRange ?? state.range?.cloneRange(), native: null };
    mentionPicker = picker;
    mentionToggle.setAttribute('aria-expanded', 'true');
    const fail = () => {
      if (mentionPicker !== picker) return;
      closeMention(true);
      say('Штатный поиск сотрудников недоступен. Используйте + в поле чата.', true);
    };
    try {
      if (typeof window.BX?.UI?.EntitySelector?.Dialog !== 'function') {
        if (typeof window.BX?.Runtime?.loadExtension !== 'function') { fail(); return; }
        await window.BX.Runtime.loadExtension('ui.entity-selector');
      }
      const Native = window.BX?.UI?.EntitySelector?.Dialog;
      if (mentionPicker !== picker) return;
      if (typeof Native !== 'function' || !mentionContext(picker.owner)) { fail(); return; }
      const reference = anchorButton?.getBoundingClientRect();
      const bounds = reference?.height ? reference : rangeAnchor(triggerRange ?? picker.range);
      const area = center.getBoundingClientRect();
      mentionPortal.replaceChildren(mentionAnchor);
      const viewport = mentionPortal.getBoundingClientRect();
      const x = bounds?.left ?? area.left + 18;
      const y = bounds?.top ?? area.top + 10;
      mentionAnchor.style.left = Math.max(area.left + 4, Math.min(area.right - 4,x)) - viewport.left + 'px';
      mentionAnchor.style.top = Math.max(8,Math.min(innerHeight - 18,y)) - viewport.top + 'px';
      mentionAnchor.style.height = Math.min(34,Math.max(14,bounds?.height ?? 20)) + 'px';
      picker.native = new Native({
        targetNode: mentionAnchor,
        context: 'BETTERBITRIX_EDITOR_MENTION',
        multiple: false,
        enableSearch: true,
        dropdownMode: true,
        entities: [{ id: 'user', options: { intranetUsersOnly: true } }],
        popupOptions: { targetContainer: mentionPortal },
        events: {
          'Item:onSelect': event => {
            if (mentionPicker !== picker) return;
            const item = event.getData()?.item;
            const id = item?.getId?.(), name = item?.getTitle?.();
            if (item?.getEntityId?.() !== 'user' || !core.mentionSource(id, name)) return;
            if (!mentionContext(picker.owner)) {
              closeMention();
              say('Диалог изменился. Откройте редактор снова.', true);
              return;
            }
            closeMention();
            state.range = picker.range;
            const range = restoreSelection();
            if (range.startContainer.parentElement?.closest('code')) {
              say('Упоминание нельзя вставить внутрь блока кода.', true);
              return;
            }
            const fragment = document.createDocumentFragment();
            const trailingSpace = document.createTextNode(' ');
            fragment.append(mentionToken(id, name), trailingSpace);
            state.history.stopGrouping();
            range.deleteContents();
            range.insertNode(fragment);
            range.setStartAfter(trailingSpace);
            range.collapse(true);
            const selection = getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            rememberSelection();
            record();
            state.history.stopGrouping();
            say('Упоминание вставлено в черновик.');
          },
          onHide: () => queueMicrotask(() => { if (mentionPicker === picker) closeMention(); }),
          onLoadError: fail
        }
      });
      picker.native.show();
    } catch { fail(); }
  }

  function render(text, editable) {
    const fragment = document.createDocumentFragment();
    if (!text) return fragment;
    for (const line of core.inlineLines(text, origin, state.known)) {
      if (line.gallery) {
        fragment.append(pictureRow(line.gallery, editable));
        continue;
      }
      const attachment = !line.quote && line.parts.length === 1 && !line.parts[0].marks.length &&
        /^\[disk=([1-9]\d{0,14})\]$/i.exec(line.parts[0].text.trim());
      if (attachment) {
        const row = element('div', { className: 'disk-attachment', contentEditable: 'false' });
        row.dataset.diskAttachment = attachment[1];
        row.append(element('span', { textContent: `Вложение Диска №${attachment[1]}` }));
        if (editable) row.append(button('Убрать', 'remove-row'));
        fragment.append(row);
        continue;
      }
      const block = element('div', { className: line.quote ? 'quote' : '' });
      if (line.quote) block.dataset.quote = 'true';
      for (const { text: part, marks } of line.parts) {
        let node = document.createDocumentFragment();
        const content = marks.some(mark => mark.tag === 'code') ? [part] : workEmoji.splitInline(part);
        node.append(...content.map(bit => typeof bit === 'string' ? document.createTextNode(bit) : workLogo(bit, true)));
        for (const { tag, value } of [...marks].reverse()) {
          const wrapper = element(({ b: 'b', i: 'i', u: 'u', s: 's', url: 'a', code: 'code' })[tag] ?? 'span');
          if (tag === 'size') wrapper.style.fontSize = value + 'px';
          if (tag === 'user') {
            node = mentionToken(value, part);
            continue;
          }
          if (tag === 'color') wrapper.style.color = value;
          if (tag === 'url') {
            wrapper.href = core.safeUrl(value, origin);
            wrapper.target = '_blank';
            wrapper.rel = 'noopener noreferrer';
          }
          wrapper.append(node);
          node = wrapper;
        }
        block.append(node);
      }
      if (!block.childNodes.length) block.append(element('br'));
      fragment.append(block);
    }
    return fragment;
  }

  function getSelection() {
    return shadow.getSelection?.() ?? document.getSelection();
  }

  function rememberSelection() {
    const selection = getSelection();
    if (state && selection?.rangeCount && canvas.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      state.range = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    canvas.focus();
    const selection = getSelection();
    let range = state.range;
    if (!range || !canvas.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(canvas);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    return range;
  }

  function insertFragment(fragment, range = restoreSelection()) {
    const wrapper = element('div');
    wrapper.append(fragment);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return document.execCommand('insertHTML', false, wrapper.innerHTML);
  }

  function visualValue() {
    const visual = core.visualSource(canvas, origin);
    return visual === state.renderedSource ? state.originalSource : visual;
  }
  function value() {
    return state.editMode === 'source' ? source.value.replace(/\r\n?/g, '\n') : visualValue();
  }
  function setVisual(text) {
    canvas.replaceChildren(render(text, true));
    state.originalSource = text;
    state.renderedSource = core.visualSource(canvas, origin);
    state.range = null;
  }

  const typingEvents = new Set(['insertText', 'deleteContentBackward', 'deleteContentForward']);
  function record(event) {
    if (!state?.ready) return;
    const text = value();
    if (state.handoffId) invalidateHandoff(state, text);
    const range = state.range;
    let cursor = state.editMode === 'source' ? source.selectionStart : null;
    if (state.editMode === 'visual' && range && canvas.contains(range.endContainer)) {
      const location = position(range.endContainer, range.endOffset);
      cursor = { line: location.line, offset: location.offset };
    }
    const group = typingEvents.has(event?.inputType) ? state.editMode + ':' + event.inputType : null;
    state.history.record({ text, cursor }, group);
    delivery.hidden = true;
    update();
  }

  function stepHistory(direction) {
    const entry = state.history.step(direction);
    if (!entry) return;
    if (state.editMode === 'source') {
      source.value = entry.text;
      source.focus();
      const offset = typeof entry.cursor === 'number' ? entry.cursor : source.value.length;
      source.setSelectionRange(offset, offset);
    } else {
      setVisual(entry.text);
      const line = canvas.children[entry.cursor?.line];
      if (line && !line.dataset.images) {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        let remaining = entry.cursor.offset;
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (node.length >= remaining) {
            const range = document.createRange();
            range.setStart(node, remaining);
            range.collapse(true);
            state.range = range;
            break;
          }
          remaining -= node.length;
        }
      }
      restoreSelection();
    }
    update();
  }

  function usedFiles(text) {
    return [...new Set([...text.matchAll(/\[\[local-image:([a-f0-9-]{36})\]\]/gi)].map(match => match[1]))]
      .filter(id => state.files.has(id));
  }

  function save() {
    clearTimeout(backupTimer);
    if (!state?.ready) return;
    const current = state;
    const text = value();
    if (current.handoffId || current.acknowledged != null) {
      const sentContent = invalidateHandoff(current, text);
      if (current.acknowledged === sentContent) return;
    }
    current.acknowledged = null;
    const localIds = usedFiles(text);
    const savedState = JSON.stringify([text, current.handoff, current.handoffId, localIds.map(id => {
      const { view, diskId, diskName, uncertain, error, linkRevision } = current.files.get(id);
      return [id, view, diskId, diskName, uncertain, error, linkRevision];
    })]);
    if (savedState === current.savedState) return current.pendingSave;
    current.savedState = savedState;
    if (text === current.base && !current.hasDraft && !current.handoff) return;
    const draft = text === current.base && !current.handoff ? null : {
      text, base: current.base, handoff: current.handoff, handoffId: current.handoffId, updatedAt: Date.now(), known: [...current.known],
      files: localIds.map(id => {
        const { file, view, diskId, diskName, uncertain, error, linkRevision } = current.files.get(id);
        return [id, { file, view, diskId, diskName, uncertain, error, linkRevision }];
      })
    };
    current.hasDraft = Boolean(draft);
    if (draft) memory.set(current.storageKey, draft);
    else memory.delete(current.storageKey);
    if (!current.account) return;
    current.pendingSave = composer.draftStorage(current.storageKey, draft).catch(() => {
      if (state === current) say('Черновик доступен до обновления страницы. Хранилище браузера недоступно.', true);
    });
    return current.pendingSave;
  }
  function update() {
    if (!state?.ready) return;
    clearTimeout(backupTimer);
    backupTimer = setTimeout(save, 250);
    const text = value();
    clearEditor.hidden = state.mode === 'preview';
    clearEditor.disabled = !text || Boolean(state.transferring);
    const images = usedFiles(text);
    const pending = images.filter(id => !state.files.get(id).view);
    const uploading = images.some(id => uploadJobs.has(id));
    diskBar.hidden = !pending.length || (state.mode === 'preview' && !state.diskOptions);
    const configured = state.settings.diskFolderId;
    upload.hidden = !configured && !pending.some(id => state.files.get(id).diskId);
    upload.textContent = uploading ? 'Диск обрабатывает файлы…' : 'Повторить проверку';
    upload.setAttribute('aria-label', upload.textContent);
    diskSettings.textContent = configured ? 'Изменить папку' : 'Указать папку';
    diskSettings.setAttribute('aria-label', diskSettings.textContent);
    diskFolder.textContent = configured ?
      `Папка №${configured}. Изображения загружаются автоматически.` :
      'Выберите папку Диска один раз, чтобы загружать изображения для показа в тексте.';
    upload.disabled = uploading;
    apply.disabled = Boolean(uploading || state.transferring);
    send.hidden = !state.canSend || Boolean(pending.length);
    send.disabled = apply.disabled;
    apply.classList.toggle('primary', send.hidden);
  }

  function knownAttachments() {
    return new Map([...state.files].filter(([, local]) => local.view).map(([id, local]) => [id, local.view]));
  }

  function invalidateHandoff(current, text) {
    const outgoing = core.serializeMedia(text, knownAttachments(), origin, current.known);
    if (current.handoffId && outgoing !== current.handoff) {
      current.handoffId = null;
      sendWatchers.get(current.storageKey)?.();
      sendWatchers.delete(current.storageKey);
    }
    return outgoing;
  }

  function renderPreview(text) {
    const serialized = core.serializeMedia(text, knownAttachments(), origin, state.known);
    preview.replaceChildren(render(serialized, false));
  }

  function mode(name) {
    const text = value();
    state.history.stopGrouping();
    state.mode = name;
    gifMenu?.close();
    closeTemplatePanel();
    closeMention();
    closeWork();
    canvas.hidden = name !== 'visual';
    closeCommands();
    toolbar.hidden = true;
    quickAvailability(name);
    source.hidden = name !== 'source';
    previewArea.hidden = name !== 'preview';
    paletteBar.hidden = true;
    colorToggle.setAttribute('aria-expanded', 'false');
    delivery.hidden = true;
    settingsPanel.hidden = true;
    settingsToggle.setAttribute('aria-expanded', 'false');
    styleMenu.open = false;
    widths.hidden = name !== 'preview';
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.action === name));
    closeUrl();
    if (name === 'preview') {
      renderPreview(text);
      widths.children[0].setAttribute('aria-pressed', String(!preview.hasAttribute('data-narrow')));
      widths.children[1].setAttribute('aria-pressed', String(preview.hasAttribute('data-narrow')));
    } else if (name === 'source') {
      const editable = core.serializeMedia(text, knownAttachments(), origin, state.known);
      if (source.value !== editable) source.value = editable;
      state.editMode = name;
      source.focus();
    } else {
      if (state.editMode === 'source' && text !== visualValue()) setVisual(text);
      state.editMode = name;
      canvas.focus();
    }
    update();
  }

  async function open(native, launch) {
    if (state) return;
    const key = composer.context(window, native);
    const account = composer.account(window);
    const prefix = composer.unboundPrefix(account ?? 'session');
    const storageKey = key ?? prefix + crypto.randomUUID();
    const canSend = Boolean(key && composer.context(window, native, false) === key && composer.sendControl(native));
    const current = state = { key, storageKey, account, native, launch, canSend, files: new Map(), known: new Set(),
      mode: 'visual', editMode: 'visual', location: location.href };
    const baseline = composer.draftText(native);
    handoffNotice.hidden = true;
    let saved;
    const [bound, unbound] = await Promise.allSettled([
      key ? composer.draftStorage(key) : undefined,
      account ? composer.unboundDrafts(account) : []
    ]);
    saved = bound.status === 'fulfilled' ? bound.value : memory.get(key);
    current.storageOff = bound.status === 'rejected' || unbound.status === 'rejected';
    const entries = unbound.status === 'fulfilled' ? unbound.value : [];
    current.unbound = new Map([...entries, ...[...memory].filter(([id]) => id.startsWith(prefix))]);
    if (state !== current) return;
    if (!native.isConnected || composer.account(window) !== account || composer.context(window, native) !== key || !composer.composers(document).includes(native)) {
      state = null;
      return;
    }
    if (saved?.handoff !== undefined && saved.handoff !== null && saved.handoff !== baseline) {
      current.recovery = saved;
      saved = null;
    }
    recover.hidden = !current.recovery;
    current.base = saved?.handoff ?? saved?.base ?? baseline;
    current.handoff = saved?.handoff ?? null;
    current.handoffId = saved?.handoffId ?? null;
    current.hasDraft = Boolean(saved);
    try { current.settings = settings.load(localStorage, account, (saved ?? current.recovery)?.folder, location.origin); }
    catch { current.settings = settings.defaults(account, location.origin); }
    const text = saved?.text ?? baseline;
    loadFiles(current, saved);
    source.value = text;
    setVisual(text);
    current.history = core.editHistory({ text, cursor: null });
    current.ready = true;
    refreshDraftPicker();
    say(current.storageOff ? 'Хранилище браузера недоступно. Черновик живёт до обновления страницы.' :
      current.base !== baseline ? 'В чате есть другая версия черновика. Код можно скопировать во вкладке BBCode.' :
      saved ? 'Черновик восстановлен.' : '');
    dialog.showModal();
    mode('visual');
    void uploadFiles();
  }

  function loadFiles(current, saved) {
    for (const [id, local] of saved?.files ?? []) {
      if (!core.collectImages({ files: [local.file] }).images.length) continue;
      const diskId = disk.validId(local.diskId) ? local.diskId : null;
      const view = core.safeUrl(local.view, origin);
      const error = (!diskId || local.linkRevision === disk.linkRevision) && typeof local.error === 'string' ? local.error : '';
      current.files.set(id, { file: local.file, view, uncertain: !diskId && local.uncertain === true,
        error, diskId, diskName: local.diskName, linkRevision: local.linkRevision, objectUrl: URL.createObjectURL(local.file) });
      if (view) current.known.add(view);
    }
    for (const url of saved?.known ?? []) {
      const normalized = core.safeUrl(url, origin);
      if (normalized) current.known.add(normalized);
    }
  }

  function showSettings() {
    closeUrl();
    paletteBar.hidden = true;
    colorToggle.setAttribute('aria-expanded', 'false');
    folder.value = state.settings.diskFolderId;
    const ready = state.account && composer.account(window) === state.account;
    folder.disabled = saveSetting.disabled = !ready;
    settingsMessage.textContent = ready ? '' : 'Откройте настройки после входа в Битрикс24.';
    settingsMessage.removeAttribute('data-error');
    settingsPanel.hidden = false;
    settingsToggle.setAttribute('aria-expanded', 'true');
    settingsPanel.scrollIntoView({ block: 'nearest' });
    (ready ? folder : settingsPanel.querySelector('[data-action=settings-close]')).focus();
  }

  function closeSettings() {
    settingsPanel.hidden = true;
    settingsToggle.setAttribute('aria-expanded', 'false');
    if (state.mode === 'visual') restoreSelection();
    else settingsToggle.focus();
  }

  function restoreDraft() {
    const draft = state.recovery;
    state.recovery = null;
    recover.hidden = true;
    loadFiles(state, draft);
    state.handoffId = null;
    state.editMode = 'visual';
    setVisual(draft.text);
    mode('visual');
    record();
    say('Черновик восстановлен.');
    void uploadFiles();
  }

  function refreshDraftPicker() {
    const entries = [...(state.unbound ?? [])].filter(([id]) => id !== state.storageKey)
      .sort(([, left], [, right]) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0));
    draftList.replaceChildren();
    for (const [id, draft] of entries) {
      const known = new Set(draft.known);
      let title = 'Изображения';
      for (const line of draft.text.split('\n')) {
        if (core.mediaLine(line, origin, known) || /^\[disk=\d+\]$/i.test(line.trim())) continue;
        const text = core.plainLine(line, origin).trim();
        if (!text) continue;
        title = text.slice(0, 100);
        break;
      }
      const time = draft.updatedAt ? new Date(draft.updatedAt).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '';
      const row = element('li', { className: 'draft-row' });
      row.dataset.id = id;
      const open = button('', 'pick-draft', 'draft-open', time ? `${title} · ${time}` : title);
      open.append(element('span', { textContent: title }));
      if (time) open.append(element('small', { textContent: time }));
      const remove = button('×', 'delete-draft', 'draft-remove', 'Удалить черновик');
      remove.setAttribute('aria-label', `Удалить черновик «${title}»`);
      row.append(open, remove);
      draftList.append(row);
    }
    updateDraftPickerVisibility();
  }

  function updateDraftPickerVisibility() {
    draftPicker.hidden = !draftList.childElementCount;
    if (draftPicker.hidden) draftPicker.open = false;
  }

  async function deleteDraft(id) {
    const current = state;
    if (!current?.unbound?.has(id) || id === current.storageKey || deletingDrafts.has(id) || current.pickingDraft ||
      current.transferring || composer.account(window) !== current.account ||
      !id.startsWith(composer.unboundPrefix(current.account ?? 'session'))) return;
    deletingDrafts.add(id);
    try {
      if (current.account) await composer.draftStorage(id, null);
      memory.delete(id);
      current.unbound.delete(id);
      sendWatchers.get(id)?.();
      sendWatchers.delete(id);
      if (!state?.ready || state.account !== current.account) return;
      state.unbound.delete(id);
      const row = [...draftList.children].find(entry => entry.dataset.id === id);
      const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
      const focused = row?.contains(shadow.activeElement);
      row?.remove();
      updateDraftPickerVisibility();
      if (focused) (neighbor?.firstElementChild ?? apply).focus();
      say('Черновик удалён.');
    } catch {
      if (state === current) say('Не удалось удалить черновик. Повторите попытку.', true);
    } finally { deletingDrafts.delete(id); }
  }

  async function pickDraft(id) {
    const current = state;
    if (!id || !current?.unbound?.has(id) || id === current.storageKey || current.transferring ||
      current.pickingDraft || deletingDrafts.has(id)) return;
    current.pickingDraft = true;
    save();
    const previous = memory.get(current.storageKey);
    if (previous && current.storageKey.startsWith(composer.unboundPrefix(current.account ?? 'session'))) {
      current.unbound.set(current.storageKey, previous);
    }
    let draft = current.unbound.get(id);
    if (current.account) {
      try { draft = await composer.draftStorage(id) ?? draft; } catch { /* Use the in-memory copy. */ }
    }
    current.pickingDraft = false;
    if (state !== current || composer.account(window) !== current.account || composer.context(window, current.native) !== current.key) return;
    for (const local of current.files.values()) URL.revokeObjectURL(local.objectUrl);
    current.files.clear();
    current.known.clear();
    current.storageKey = id;
    current.base = composer.draftText(current.native);
    current.handoff = draft.handoff ?? null;
    current.savedState = null;
    current.hasDraft = true;
    current.recovery = draft;
    current.history = core.editHistory({ text: draft.text, cursor: null });
    draftPicker.open = false;
    restoreDraft();
    refreshDraftPicker();
  }
  function close(applied = false) {
    if (!state) return;
    save();
    for (const local of state.files.values()) URL.revokeObjectURL(local.objectUrl);
    const focus = applied ? state.native : state.launch;
    closeCommands();
    toolbar.hidden = true;
    closeTemplatePanel();
    closeMention();
    closeWork();
    gifMenu?.close();
    gifDraft = null;
    state = null;
    draftPicker.open = false;
    dialog.close();
    if (focus.isConnected) focus.focus();
  }

  function addPictures(row, target = state.addToLine) {
    if (Number.isInteger(target)) {
      const lines = value().split('\n');
      const current = core.mediaLine(lines[target] ?? '', origin, state.known);
      if (!current) return false;
      lines[target] = core.mediaSource([...current, ...row]);
      replaceVisual(lines, target + 1);
      return true;
    }
    const range = restoreSelection();
    const fragment = document.createDocumentFragment();
    fragment.append(pictureRow(row, true));
    appendTypingLine(fragment, range);
    return insertFragment(fragment, range);
  }

  function appendTypingLine(fragment, range) {
    const rest = document.createRange();
    rest.selectNodeContents(canvas);
    rest.setStart(range.endContainer, range.endOffset);
    if (core.visualSource(rest.cloneContents(), origin).trim()) return;
    const line = element('div');
    line.append(element('br'));
    fragment.append(line);
  }
  function addFiles(transfer, target = state.addToLine) {
    const { images, skipped } = core.collectImages(transfer);
    let bytes = [...state.files.values()].reduce((total, local) => total + local.file.size, 0);
    const row = [];
    for (const file of images) {
      if (bytes + file.size > core.fileLimits.maxDraftFilesSize) continue;
      const id = crypto.randomUUID();
      state.files.set(id, { file, objectUrl: URL.createObjectURL(file) });
      bytes += file.size;
      row.push({ id });
    }
    if (row.length && !addPictures(row, target)) {
      for (const { id } of row) {
        URL.revokeObjectURL(state.files.get(id).objectUrl);
        state.files.delete(id);
      }
      say('Не удалось вставить изображение в текущую позицию.', true);
      return;
    }
    closeUrl();
    if (skipped || row.length !== images.length) {
      say('Часть файлов пропущена. Допустимо до 10 МБ на изображение и до 30 МБ на черновик.', true);
    } else if (row.length) say('Изображения добавлены в черновик.');
    update();
    if (row.length) void uploadFiles();
  }

  function closeUrl() {
    urlBar.hidden = true;
    urlBar.dataset.action = '';
    delete urlBar.dataset.id;
    urlField.value = '';
    urlLabel.value = '';
    thumbnails.checked = false;
    if (state) state.addToLine = null;
  }

  function showUrl(action, id, row) {
    rememberSelection();
    urlBar.hidden = false;
    urlBar.dataset.action = action;
    urlLabel.hidden = action !== 'link';
    chooseFiles.hidden = action !== 'media';
    mediaHelp.hidden = action !== 'media';
    thumbnailsLabel.hidden = action !== 'media';
    state.addToLine = row;
    if (action === 'media') {
      const current = Number.isInteger(row) && core.mediaLine(value().split('\n')[row] ?? '', origin, state.known);
      thumbnails.checked = Boolean(current && current.every(image => image.icon));
      updateMediaForm();
    }
    urlField.placeholder = action === 'media' ? 'URL изображений через пробел' : 'https://…';
    if (id) urlBar.dataset.id = id;
    if (action === 'link') {
      const selected = state.range?.startContainer;
      const link = (selected?.nodeType === 1 ? selected : selected?.parentElement)?.closest('a');
      if (link && canvas.contains(link) && !link.closest('[data-images]')) {
        const range = document.createRange();
        range.selectNode(link);
        state.range = range;
        urlField.value = link.getAttribute('href');
        urlLabel.value = link.textContent;
      } else urlLabel.value = state.range?.toString() ?? '';
    }
    urlField.focus();
  }

  function updateMediaForm() {
    chooseFiles.hidden = thumbnails.checked;
    mediaHelp.textContent = thumbnails.checked ? 'Укажите URL изображений для миниатюр размером до 100 px.' :
      'Одна картинка — отдельная строка. Несколько адресов или файлов за раз — галерея.';
  }

  function refreshRows() {
    for (const node of canvas.querySelectorAll('.media-row')) {
      const row = core.mediaLine(node.dataset.images, origin, state.known);
      if (row) node.replaceChildren(...pictureRow(row, true).childNodes);
    }
    if (state.mode === 'preview') renderPreview(value());
  }

  function submitUrl() {
    const action = urlBar.dataset.action;
    const urls = urlField.value.trim().split(/\s+/u).map(url => core.safeUrl(url, origin));
    if (!urls.every(Boolean) || (action !== 'media' && urls.length !== 1)) {
      say('Укажите корректный адрес HTTP(S). Для строки изображений разделяйте адреса пробелами.', true);
      return;
    }
    if (action === 'resolve') {
      const local = state.files.get(urlBar.dataset.id);
      local.view = urls[0];
      state.known.add(urls[0]);
      refreshRows();
    } else if (action === 'link') {
      const link = element('a', { href: urls[0], textContent: urlLabel.value || urls[0], rel: 'noopener noreferrer' });
      if (!insertFragment(link)) { say('Не удалось вставить ссылку.', true); return; }
    } else {
      for (const url of urls) state.known.add(url);
      const row = urls.map(url => thumbnails.checked ? { url, icon: { size: '100' } } : { url });
      if (!addPictures(row)) { say('Не удалось вставить строку изображений.', true); return; }
    }
    closeUrl();
    say();
    update();
  }

  function rowLine(node) {
    const rows = [...canvas.querySelectorAll('[data-images]')];
    const lines = value().split('\n').flatMap((line, index) => core.mediaLine(line, origin, state.known) ? [index] : []);
    return lines[rows.indexOf(node)];
  }

  function focusLine(index) {
    const range = document.createRange();
    range.selectNodeContents(canvas.children[index] ?? canvas);
    range.collapse(false);
    state.range = range;
    restoreSelection();
  }

  function replaceVisual(lines, index) {
    setVisual(lines.join('\n'));
    focusLine(index);
    record();
  }

  function formatSelection(style, value, heading = false) {
    const range = restoreSelection();
    if (range.collapsed && style === 'color') {
      document.execCommand('foreColor', false, value);
      say();
      return;
    }
    if (range.collapsed || !range.toString().trim() || range.cloneContents().querySelector('[data-images]')) {
      say('Выделите текст, чтобы применить форматирование.', true);
      return;
    }
    const span = element(heading ? 'b' : 'span');
    span.style[style] = value;
    const selected = range.cloneContents();
    for (const node of selected.querySelectorAll('[style]')) node.style[style] = '';
    if (style === 'color') for (const node of selected.querySelectorAll('[color]')) node.removeAttribute('color');
    span.append(selected);
    const length = range.toString().length;
    if (!insertFragment(span, range)) { say('Не удалось применить форматирование.', true); return; }
    // Keep the affected text selected so consecutive toolbar actions target it.
    const selection = getSelection();
    const end = selection.getRangeAt(0).cloneRange();
    const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement.closest('[data-images]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let remaining = length;
    let previous;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (end.comparePoint(node, 0) > 0) break;
      previous = node;
    }
    if (previous) {
      const start = end.cloneRange();
      let offset = end.startContainer === previous ? end.startOffset : previous.length;
      walker.currentNode = previous;
      while (offset < remaining && walker.previousNode()) {
        remaining -= offset;
        offset = walker.currentNode.length;
      }
      start.setStart(walker.currentNode, Math.max(0, offset - remaining));
      selection.removeAllRanges();
      selection.addRange(start);
      rememberSelection();
    }
    say();
    update();
  }

  function position(node, offset) {
    const prefix = document.createRange();
    prefix.selectNodeContents(canvas);
    prefix.setEnd(node, offset);
    const fragment = prefix.cloneContents();
    const before = core.visualSource(fragment, origin);
    const last = fragment.lastChild;
    // A caret immediately after an image belongs to the following line.
    const atNewLine = node === canvas && last?.dataset?.images;
    const lines = before.split('\n');
    const display = atNewLine ? '' : lines.at(-1);
    const [{ parts }] = core.inlineLines(display, origin, state.known);
    return { line: lines.length - 1 + (atNewLine ? 1 : 0), offset: parts.reduce((total, part) => total + workEmoji.plainPart(part).length, 0) };
  }

  function lineAction(action) {
    const range = restoreSelection();
    const from = position(range.startContainer, range.startOffset).line;
    const to = position(range.endContainer, range.endOffset).line;
    const text = core.visualSource(canvas, origin);
    if (text.split('\n').slice(from, to + 1).some(line => core.mediaLine(line, origin, state.known))) {
      say('Выберите текстовую строку.', true);
      return;
    }
    if (action === 'separator') {
      const fragment = document.createDocumentFragment();
      const bar = element('div', { textContent: core.separator });
      fragment.append(bar);
      appendTypingLine(fragment, range);
      insertFragment(fragment, range);
    } else {
      setVisual(core.numberedOrQuoted(text, from, to, action));
      const range = document.createRange();
      range.selectNodeContents(canvas.children[from] ?? canvas);
      range.collapse(false);
      state.range = range;
      restoreSelection();
      record();
    }
    say();
    update();
  }

  function lineStyle(style) {
    const range = restoreSelection();
    const first = position(range.startContainer, range.startOffset).line;
    const last = position(range.endContainer, range.endOffset).line;
    const lines = value().split('\n');
    for (let index = first; index <= last && index < lines.length; index++) {
      const line = lines[index];
      if (!line || core.mediaLine(line, origin, state.known)) continue;
      if (style === 'normal') lines[index] = core.plainLine(line, origin);
      else if (style === 'clear-color') lines[index] = line.replace(/\[color=#[\da-f]{6}\]|\[\/color\]/gi, '');
      else if (style === 'code') {
        const text = core.plainLine(line, origin);
        if (!/\[\/code\]/i.test(text)) lines[index] = `[code]${text}[/code]`;
      } else {
        const match = /^(>> ?)?([\s\S]*)$/.exec(line);
        const content = match[2].replace(/\[size=\d+\]|\[\/size\]/gi, '');
        const size = { heading: 24, section: 18, caption: 12 }[style] ?? style;
        const bold = style === 'heading' || style === 'section';
        lines[index] = (match[1] ?? '') + `[size=${size}]${bold ? `[b]${content}[/b]` : content}[/size]`;
      }
    }
    replaceVisual(lines, last);
    if (style === 'normal') document.execCommand('removeFormat');
    say();
  }

  function preset(type, key) {
    const range = restoreSelection();
    const first = position(range.startContainer, range.startOffset).line;
    const last = position(range.endContainer, range.endOffset).line;
    const lines = value().split('\n');
    let start = Math.min(first, lines.length - 1);
    let remove = Number(!lines[start]);
    let body;
    if (type === 'callout' && /^>>/.test(lines[start])) {
      while (start > 0 && /^>>/.test(lines[start - 1])) start--;
      let end = start;
      while (end < lines.length && /^>>/.test(lines[end])) end++;
      const previous = lines.slice(start, end).map(line => line.replace(/^>> ?/, ''));
      const title = core.plainLine(previous[0], origin).replace(/^[ⓘ⚠✕]\uFE0F?\s*/u, '');
      if (Object.values(core.callouts).some(item => title === item.title.toUpperCase())) previous.shift();
      body = previous.join('\n') || undefined;
      remove = end - start;
    } else if (type === 'callout' && !range.collapsed &&
      !lines.slice(start, last + 1).some(line => core.mediaLine(line, origin, state.known))) {
      remove = last - start + 1;
      body = lines.slice(start, last + 1).join('\n');
    } else if (lines[start]) start++;
    const presetSource = type === 'callout' ? core.calloutSource(key, body) :
      type === 'example' ? examples[key].text : core.templateSource(key);
    const block = presetSource.split('\n');
    lines.splice(start, remove, ...block, '');
    replaceVisual(lines, start + (type === 'callout' ? 1 : 0));
    const selectText = document.createRange();
    selectText.selectNodeContents(canvas.children[start + (type === 'callout' ? 1 : 0)] ?? canvas);
    state.range = selectText;
    restoreSelection();
    say();
  }

  function nextParagraph(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const selection = getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed || !canvas.contains(selection.anchorNode)) return;
    const { line: index, offset } = position(selection.anchorNode, selection.anchorOffset);
    const lines = value().split('\n');
    const raw = lines[index];
    if (!raw || core.mediaLine(raw, origin, state.known)) return;
    const [row] = core.inlineLines(raw, origin);
    const display = row.parts.map(workEmoji.plainPart).join('');
    if (offset < display.length) return;
    const list = /^( *)([•□✓]|\d+\.) +/.exec(display);
    if (!row.quote && !list && !row.parts.some(part => part.marks.length)) return;
    event.preventDefault();
    if ((row.quote && !display.trim()) || (list && !display.slice(list[0].length).trim())) {
      lines[index] = '';
      replaceVisual(lines, index);
      return;
    }
    const next = row.quote ? '>> ' : list ? list[1] +
      (/\d/.test(list[2]) ? (parseInt(list[2], 10) + 1) + '. ' : (list[2] === '✓' ? '□' : list[2]) + ' ') : '';
    lines.splice(index + 1, 0, next);
    replaceVisual(lines, index + 1);
  }

  function chooseColor(color) {
    picker.value = color.toLowerCase();
    hex.value = color.toUpperCase();
    formatSelection('color', color);
  }

  function uploadState(owner, id) {
    return state?.ready && state.storageKey === owner.storageKey && state.account === owner.account && state.files.has(id) ? state : null;
  }

  function saveFileResult(owner, id, local, changes) {
    Object.assign(local, changes);
    const active = uploadState(owner, id);
    if (active) {
      Object.assign(active.files.get(id), changes);
      if (changes.view) active.known.add(changes.view);
      return save();
    }
    const patch = draft => {
      const saved = draft.files?.find(([fileId]) => fileId === id);
      if (!saved) return undefined;
      Object.assign(saved[1], changes);
      return draft;
    };
    const cached = memory.get(owner.storageKey);
    if (cached) patch(cached);
    return composer.changeDraft(owner.storageKey, patch).catch(() => {});
  }

  async function uploadFiles(retry = false) {
    const current = state;
    if (!current?.ready || !current.account || composer.account(window) !== current.account || !current.native.isConnected ||
      composer.context(window, current.native) !== current.key || location.href !== current.location) return;
    const folderId = current.settings.diskFolderId;
    const ids = usedFiles(value());
    if (ids.some(id => uploadJobs.has(id))) return;
    if (retry) {
      for (const id of ids) {
        const local = current.files.get(id);
        local.error = '';
        local.uncertain = false;
      }
    }
    const id = ids.find(id => {
      const local = current.files.get(id);
      return !local.view && !local.error && !local.uncertain && (local.diskId || settings.validFolder(folderId));
    });
    if (!id) return;
    const owner = { storageKey: current.storageKey, account: current.account };
    const local = current.files.get(id);
    const call = (method, params) => {
      if (composer.account(window) !== owner.account) throw Error('Аккаунт портала изменился.');
      return disk.sessionRest(window, method, params);
    };
    uploadJobs.set(id, owner);
    refreshRows();
    update();
    say(local.diskId ? 'Получаем ссылку изображения с Диска…' : 'Загружаем изображение на Диск…');
    let failure;
    try {
      let uploaded = { name: local.diskName };
      if (!local.diskId) {
        uploaded = await disk.upload(local.file, folderId, {
          origin, call, fetch: window.fetch.bind(window),
          async beforePost() {
            if (composer.account(window) !== owner.account) throw Error('Аккаунт изменился до загрузки.');
            await saveFileResult(owner, id, local, { uncertain: true });
            if (composer.account(window) !== owner.account) throw Error('Аккаунт изменился до загрузки.');
          }
        });
        await saveFileResult(owner, id, local, { diskId: uploaded.id, diskName: uploaded.name, uncertain: false });
      }
      const view = await disk.resolveView(local.diskId, {
        origin, uploaded, localName: local.file.name, call,
        loadImage: url => composer.account(window) === owner.account && disk.probeImage(window, url)
      });
      if (composer.account(window) !== owner.account) throw Error('Аккаунт портала изменился.');
      if (uploadState(owner, id)?.files.get(id)?.view || local.view) return;
      if (!view) throw Error(`Файл №${local.diskId} на Диске. Адрес не открылся как изображение. Укажите адрес картинки или вставьте вложение Диска.`);
      await saveFileResult(owner, id, local, { view, error: '', linkRevision: disk.linkRevision });
    } catch (error) {
      failure = error.message;
      await saveFileResult(owner, id, local, { error: failure, uncertain: error.uncertain === true, linkRevision: disk.linkRevision });
    } finally {
      uploadJobs.delete(id);
      const active = uploadState(owner, id);
      if (active) {
        if (!failure && active.editMode === 'source') {
          const next = core.serializeMedia(source.value, knownAttachments(), origin, active.known);
          if (next !== source.value) source.value = next;
          save();
        }
        refreshRows();
        update();
        if (failure) say(failure, true);
        else {
          delivery.hidden = true;
          say('Ссылка Диска добавлена в сообщение.');
        }
      }
      void uploadFiles();
    }
  }

  function trackHandoff(current, text) {
    if (!current.key || !text.trim()) return;
    const id = crypto.randomUUID();
    current.handoffId = id;
    const key = current.storageKey;
    sendWatchers.get(key)?.();
    sendWatchers.delete(key);
    const stop = composer.watchSend(window, { key: current.key, account: current.account, text, notBefore: Date.now() - 5000 }, async () => {
      sendWatchers.delete(key);
      if (state?.storageKey === key && (state.handoffId !== id || invalidateHandoff(state, value()) !== text)) return;
      await current.pendingSave;
      const stored = memory.get(key);
      if (stored?.handoffId === id) memory.delete(key);
      const cleared = await composer.changeDraft(key, draft => draft.handoffId === id ? null : undefined).catch(() => false);
      if (cleared && state?.storageKey === key && state.handoffId === id && invalidateHandoff(state, value()) === text) {
        state.acknowledged = text;
        state.handoffId = null;
        state.handoff = null;
        state.hasDraft = false;
        state.unbound.delete(key);
        refreshDraftPicker();
      }
    });
    if (stop) sendWatchers.set(key, stop);
  }

  function notice(text) {
    handoffNotice.textContent = text;
    handoffNotice.hidden = false;
    setTimeout(() => { if (handoffNotice.textContent === text) handoffNotice.hidden = true; }, 12000);
  }

  function showDelivery(pending) {
    const png = pending.length === 1 && pending[0].file.type.toLowerCase() === 'image/png' && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write;
    deliveryNote.textContent = 'Для отправки файла используйте штатное вложение. Для показа прямо в тексте загрузите изображение на Диск.';
    const text = core.serializeMedia(value(), knownAttachments(), origin, state.known, true);
    confirmDelivery.disabled = !text.trim() && Boolean(png);
    nativeImage.hidden = !png;
    deliveryDownloads.replaceChildren(...pending.map(item => element('a', { textContent: item.file.name, href: item.objectUrl, download: item.file.name })));
    delivery.hidden = false;
    (nativeImage.hidden ? confirmDelivery : nativeImage).focus();
    say('Загрузите изображения или выберите способ переноса.');
  }

  async function transfer(confirm = false, attach = false, sendNow = false) {
    const current = state;
    if (current.transferring) return;
    if (usedFiles(value()).some(id => uploadJobs.has(id))) {
      say('Диск ещё готовит ссылки. Можно закрыть редактор и вернуться к черновику.');
      return;
    }
    let primaryNotice = 'Черновик перенесён. Отправьте его штатной кнопкой Битрикс24.';
    try {
      const pending = usedFiles(value()).map(id => current.files.get(id)).filter(local => !local.view);
      if (!confirm && pending.length) {
        showDelivery(pending);
        return;
      }
      const text = core.outgoing(value(), knownAttachments(), origin, state.known, confirm);
      if (!text.trim() && (sendNow || (!current.base && !attach && !pending.length))) throw Error('Введите текст или добавьте изображение.');
      current.transferring = true;
      update();
      if (composer.account(window) !== current.account || location.href !== current.location) throw Error('Диалог изменился. Откройте редактор из нужного чата.');
      composer.verifyHandoff(window, current.native, current.key, current.base, text);
      if (attach) {
        const [image] = pending;
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.file })]); }
        catch { throw Error('Браузер не записал изображение в буфер. Скачайте оригинал и добавьте его скрепкой в чате.'); }
        if (state !== current) return;
        primaryNotice = 'Изображение в буфере. Нажмите Ctrl+V в поле чата и проверьте подпись в окне вложения.';
      } else if (pending.length) primaryNotice = 'Добавьте скачанные оригиналы через скрепку в чате. Они сохранены в редакторе.';
      if (composer.account(window) !== current.account || location.href !== current.location) throw Error('Диалог изменился. Откройте редактор из нужного чата.');
      // A modal makes the native composer inert until it closes.
      dialog.close();
      try { composer.handoff(window, current.native, current.key, current.base, text); }
      catch (error) { dialog.showModal(); throw error; }
      current.handoff = text;
      if (!pending.length) trackHandoff(current, text);
      close(true);
      if (sendNow && current.canSend) {
        // Let the native composer apply its input update before resolving the send control again.
        await new Promise(resolve => setTimeout(resolve, 0));
        if (state) return;
        if (location.href !== current.location || composer.context(window, current.native, false) !== current.key ||
          !composer.composers(document).includes(current.native)) {
          notice('Диалог изменился. Черновик остался в редакторе.');
          return;
        }
        const control = composer.sendControl(current.native);
        if (control && !control.closest(':disabled, [disabled], [aria-disabled="true"], [inert]') &&
          composer.draftText(current.native) === text) {
          control.click();
          return;
        }
      }
      notice(primaryNotice);
    } catch (error) { if (state === current) say(error.message, true); }
    finally {
      current.transferring = false;
      if (state === current) update();
    }
  }

  const commands = new Set(styles.map(([, action]) => action));
  dialog.addEventListener('click', event => {
    if (event.composedPath().includes(mentionPortal)) return;
    if (!styleMenu.contains(event.target)) styleMenu.open = false;
    if (!commandPanel.contains(event.target) && !commandsToggle.contains(event.target)) closeCommands();
    if (!draftPicker.contains(event.target)) draftPicker.open = false;
    if (!workBar.contains(event.target) && !workToggle.contains(event.target)) closeWork();
    const control = event.target.closest('button[data-action]');
    if (!control || !state?.ready) return;
    const action = control.dataset.action;
    if (commands.has(action)) {
      restoreSelection();
      document.execCommand(action);
      return;
    }
    switch (action) {
      case 'undo': case 'redo': stepHistory(action === 'undo' ? -1 : 1); break;
      case 'clear-editor':
        if (state.mode === 'preview' || state.transferring || !value()) break;
        state.history.stopGrouping();
        record();
        closeUrl();
        if (state.editMode === 'source') {
          source.value = '';
          source.focus();
        } else {
          setVisual('');
          restoreSelection();
        }
        record();
        say('Поле очищено. Можно отменить через Ctrl+Z.');
        break;
      case 'settings': showSettings(); break;
      case 'settings-close': closeSettings(); break;
      case 'style': {
        const choice = control.dataset.style;
        styleMenu.open = false;
        if (/^\d+$/.test(choice) && state.range && !state.range.collapsed) formatSelection('fontSize', choice + 'px');
        else lineStyle(choice);
        break;
      }
      case 'close':
        if (state.transferring) say('Дождитесь переноса текста.');
        else close();
        break;
      case 'visual': case 'source': case 'preview': mode(action); break;
      case 'wide': case 'narrow': preview.toggleAttribute('data-narrow', action === 'narrow'); mode('preview'); break;
      case 'quote': case 'bullet': case 'number': case 'separator': lineAction(action); break;
      case 'link': case 'media': showUrl(action); break;
      case 'quick-tool': {
        const tool = control.dataset.quick;
        if (state.transferring) break;
        if (['bullet','number','separator'].includes(tool)) lineAction(tool);
        else if (tool === 'mention') void openMention(null, control);
        else if (tool === 'gif' && gifMenu && validTemplateSession()) {
          rememberSelection();
          closeCommands();closeMention();closeWork();closeUrl();
          paletteBar.hidden=true;colorToggle.setAttribute('aria-expanded','false');
          gifDraft=state;gifMenu.toggle();
        }
        else {
          const target = [...toolbar.querySelectorAll('button'), ...commandControls.querySelectorAll('button')]
            .find(node=>node.dataset.action===tool);
          target?.click();
        }
        refreshQuickFormatting();
        break;
      }
      case 'editor-commands': openCommands(null, control); break;
      case 'run-command': runCommand(control.dataset.command); break;
      case 'template-library':
        if (!templatePanel.hidden) { closeTemplatePanel(true); break; }
        if (!validTemplateSession()) break;
        closeMention();
        closeWork();
        closeUrl();
        paletteBar.hidden = true;
        colorToggle.setAttribute('aria-expanded', 'false');
        templateQuery.value = '';
        templateScope.value = '';
        templateSave.disabled = !state.account;
        templatePanel.hidden = false;
        dialog.setAttribute('data-library-open', '');
        templateToggle.setAttribute('aria-expanded', 'true');
        templateNotice('Выбери пример. Перед отправкой проверь время, ссылки и контакты.');
        renderTemplates();
        templateQuery.focus({ preventScroll:true });
        break;
      case 'template-close': closeTemplatePanel(true); break;
      case 'template-insert': insertTemplate(templateEntry(control.dataset.templateId)); break;
      case 'template-create': showTemplateForm(); break;
      case 'template-edit': {
        const item = templateEntry(control.dataset.templateId);
        if (item?.own) showTemplateForm(item);
        break;
      }
      case 'template-cancel':
        templateForm.hidden = true;
        templateNotice('');
        templateQuery.focus();
        break;
      case 'template-remove':
        if (!validTemplateSession() || !templateForm.dataset.templateId) break;
        if (!templateRemove.dataset.confirm) {
          templateRemove.dataset.confirm = 'true';
          templateRemove.textContent = 'Подтвердить удаление';
          break;
        }
        try {
          templateLibrary.remove(window.localStorage, state.account, templateForm.dataset.templateId);
          templateForm.hidden = true;
          templateNotice('Шаблон удалён. Черновик не изменился.');
          renderTemplates();
          templateQuery.focus();
        } catch { templateNotice('Не удалось удалить свой шаблон.', true); }
        break;
      case 'mention': void openMention(); break;
      case 'work-emoji':
        if (!workBar.hidden) { closeWork(); break; }
        if (state.transferring || state.mode !== 'visual') break;
        closeUrl();
        paletteBar.hidden = true;
        colorToggle.setAttribute('aria-expanded', 'false');
        workFilter.value = '';
        renderWorkChoices();
        workBar.hidden = false;
        workToggle.setAttribute('aria-expanded', 'true');
        workFilter.focus({ preventScroll: true });
        break;
      case 'insert-work-emoji':
        insertWork(workEmoji.items.find(item => item.id === control.dataset.emoji));
        break;
      case 'resolve': showUrl(action, control.dataset.id); break;
      case 'disk-attachment': {
        const id = control.dataset.id;
        const file = state.files.get(id);
        const index = rowLine(control.closest('[data-images]'));
        const lines = value().split('\n');
        const row = core.mediaLine(lines[index] ?? '', origin, state.known);
        if (!file?.diskId || !row?.some(image => image.id === id)) break;
        const remaining = row.filter(image => image.id !== id);
        lines.splice(index, 1, ...(remaining.length ? [core.mediaSource(remaining)] : []));
        if (!lines.includes(`[disk=${file.diskId}]`)) lines.unshift(`[disk=${file.diskId}]`);
        replaceVisual(lines, index + 1);
        say('Битрикс24 покажет вложение Диска над текстом.');
        break;
      }
      case 'append-row': showUrl('media', null, rowLine(control.closest('[data-images]'))); break;
      case 'url-cancel': closeUrl(); restoreSelection(); break;
      case 'files': files.click(); break;
      case 'upload': {
        const uncertain = usedFiles(value()).some(id => state.files.get(id).uncertain && !uploadJobs.has(id));
        if (!uncertain || window.confirm('Диск не подтвердил прошлую загрузку. Проверьте папку, чтобы не создать дубликат. Повторить?')) {
          void uploadFiles(true);
        }
        break;
      }
      case 'apply': void transfer(); break;
      case 'send': if (!send.hidden) void transfer(false, false, true); break;
      case 'pick-draft': void pickDraft(control.closest('.draft-row').dataset.id); break;
      case 'delete-draft': void deleteDraft(control.closest('.draft-row').dataset.id); break;
      case 'confirm-text': void transfer(true); break;
      case 'native-image': void transfer(true, true); break;
      case 'disk-options':
        state.diskOptions = true;
        if (diskBar.hidden) {
          say('Для уже загруженных файлов укажите ссылку просмотра рядом с изображением.');
          mode('visual');
        } else {
          diskBar.scrollIntoView({ block: 'nearest' });
          (upload.hidden ? diskSettings : upload).focus();
        }
        break;
      case 'recover': restoreDraft(); break;
      case 'palette':
        paletteBar.hidden = !paletteBar.hidden;
        colorToggle.setAttribute('aria-expanded', String(!paletteBar.hidden));
        break;
      case 'swatch': chooseColor(control.dataset.color); break;
      case 'clear-color': lineStyle(action); break;
      case 'color':
        if (/^#[\da-f]{6}$/i.test(hex.value)) chooseColor(hex.value);
        else say('Введите цвет в формате #RRGGBB.', true);
        break;
      case 'split-row': case 'caption-row': case 'remove-image': {
        const index = rowLine(control.closest('[data-images]'));
        const lines = value().split('\n');
        const row = core.mediaLine(lines[index] ?? '', origin, state.known);
        if (!row) break;
        if (action === 'remove-image') {
          row.splice(Number(control.closest('figure').dataset.position), 1);
          lines[index] = core.mediaSource(row);
          replaceVisual(lines, index + 1);
        } else if (action === 'split-row') {
          lines.splice(index, 1, ...row.map(image => core.mediaSource([image])));
          replaceVisual(lines, index + row.length);
        } else {
          lines.splice(index + 1, 0, '[size=12]Подпись[/size]');
          replaceVisual(lines, index + 1);
          const range = document.createRange();
          range.selectNodeContents(canvas.children[index + 1]);
          state.range = range;
          restoreSelection();
        }
        break;
      }
      case 'remove-row': {
        const row = control.closest('[data-images], [data-disk-attachment]');
        const range = document.createRange();
        range.selectNode(row);
        state.range = range;
        restoreSelection();
        document.execCommand('delete');
        update();
        break;
      }
    }
  });
  quickBar.addEventListener('focusin', event => {
    if (quickFocusable().includes(event.target)) quickFocusAt(event.target);
  });
  quickBar.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target.matches('select') && ['Home','End'].includes(event.key))) return;
    const controls = quickFocusable();
    const index = controls.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 :
      (index + (event.key === 'ArrowRight' ? 1 : -1) + controls.length) % controls.length;
    quickFocusAt(controls[next], true);
  });
  quickBar.addEventListener('mousedown', event => {
    if (event.target.closest('button')) event.preventDefault();
  });
  quickStyle.addEventListener('change', () => {
    const style = quickStyle.value;
    quickStyle.value = '';
    if (style && state?.ready && state.mode === 'visual' && !state.transferring) lineStyle(style);
  });
  quickSize.addEventListener('change', () => {
    const size = quickSize.value;
    quickSize.value = '';
    if (!size || !state?.ready || state.mode !== 'visual' || state.transferring) return;
    if (state.range && !state.range.collapsed) formatSelection('fontSize', size + 'px');
    else lineStyle(size);
  });
  toolbar.addEventListener('mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });
  dialog.addEventListener('pointerdown', rememberSelection);
  templateQuery.addEventListener('input', renderTemplates);
  templateScope.addEventListener('change', () => {
    templateForm.hidden = true;
    templateNotice('');
    renderTemplates();
  });
  templateForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!validTemplateSession()) {
      templateNotice('Диалог изменился. Открой редактор снова.', true);
      return;
    }
    const id = templateForm.dataset.templateId || null;
    try {
      const text = !id || templateUseDraft.checked ? templateDraftText() : undefined;
      templateLibrary.save(window.localStorage, state.account, {
        id, title:templateName.value, category:templateCategory.value, text
      });
      templateForm.hidden = true;
      templateScope.value = 'own';
      templateQuery.value = '';
      templateNotice('Шаблон сохранён в «Мои» в этом браузере.');
      renderTemplates();
      templateQuery.focus();
    } catch (error) { templateNotice(error.message || 'Не удалось сохранить шаблон.', true); }
  });
  templatePanel.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeTemplatePanel(true);
  });
  workFilter.addEventListener('input', renderWorkChoices);
  workBar.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeWork(true);
    }
  });
  document.addEventListener('selectionchange', () => { rememberSelection(); refreshQuickFormatting(); syncSelectionToolbar(); });
  center.addEventListener('scroll', () => { syncSelectionToolbar(); positionCommands(); }, { passive:true });
  quickBar.addEventListener('scroll', positionCommands, { passive:true });
  canvas.addEventListener('focus', syncSelectionToolbar);
  canvas.addEventListener('blur', syncSelectionToolbar);
  window.addEventListener('resize', () => { syncSelectionToolbar(); positionCommands(); });
  commandQuery.addEventListener('input', () => { activeCommand = 0; renderCommands(); commandList.scrollTop = 0; positionCommands(); });
  commandPanel.addEventListener('keydown', event => {
    const items = [...commandList.querySelectorAll('[data-command]')];
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeCommands(true);
    } else if (['ArrowDown','ArrowUp'].includes(event.key) && items.length) {
      event.preventDefault();
      activeCommand = (activeCommand + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((item, index) => item.setAttribute('aria-current', String(index === activeCommand)));
      items[activeCommand].scrollIntoView({ block:'nearest' });
    } else if (event.key === 'Enter' && event.target === commandQuery && items[activeCommand]) {
      event.preventDefault();
      runCommand(items[activeCommand].dataset.command);
    }
  });
  dialog.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'p' &&
        state?.mode !== 'preview' && !event.composedPath().includes(mentionPortal)) {
      event.preventDefault();
      openCommands();
    }
  });
  for (const type of ['keydown', 'keyup', 'input', 'paste', 'drop']) {
    dialog.addEventListener(type, event => {
      if (!event.composedPath().includes(mentionPortal)) event.stopPropagation();
    });
  }
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (gifMenu?.isOpen()) {gifMenu.close();gifButton.focus();}
    else if (!commandPanel.hidden) {
      closeCommands(true);
    } else if (mentionPicker) {
      closeMention(true);
    } else if (!templatePanel.hidden) {
      closeTemplatePanel(true);
    } else if (!workBar.hidden) {
      closeWork(true);
    } else if (draftPicker.open) {
      draftPicker.open = false;
      draftSummary.focus();
    } else if (state.transferring) say('Дождитесь переноса текста.');
    else close();
  });
  styleMenu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && styleMenu.open) {
      event.preventDefault();
      event.stopPropagation();
      styleMenu.open = false;
      styleSummary.focus();
    }
  });
  settingsForm.addEventListener('submit', event => {
    event.preventDefault();
    if (state.account !== composer.account(window)) {
      settingsMessage.textContent = 'Аккаунт изменился. Откройте редактор снова.';
      settingsMessage.setAttribute('data-error', '');
      return;
    }
    const id = folder.value.trim();
    try {
      if (id && !settings.validFolder(id)) throw Error('Введите положительный числовой ID папки.');
      state.settings = settings.write(localStorage, state.account, { diskFolderId: id });
    } catch (error) {
      settingsMessage.textContent = error.name === 'Error' ? error.message : 'Браузер не смог сохранить настройки.';
      settingsMessage.setAttribute('data-error', '');
      return;
    }
    closeSettings();
    say(id ? `Папка №${id} сохранена для этого аккаунта.` : 'Настройка папки очищена.');
    update();
    if (id) void uploadFiles();
  });
  accent.addEventListener('change', () => {
    if (!accent.value) return;
    if (validTemplateSession()) {
      state.templateTrial = null;
      preset(...accent.value.split(':'));
    }
    accent.value = '';
  });
  picker.addEventListener('change', () => chooseColor(picker.value));
  thumbnails.addEventListener('change', updateMediaForm);
  urlBar.addEventListener('submit', event => { event.preventDefault(); submitUrl(); });
  files.addEventListener('change', () => { addFiles(files); files.value = ''; });
  canvas.addEventListener('input', event => {
    rememberSelection();
    record(event);
    if (!['+','/'].includes(event.data) || event.isComposing || event.inputType !== 'insertText') return;
    const caret = state?.range;
    const node = caret?.startContainer, offset = caret?.startOffset;
    if (!caret?.collapsed || node?.nodeType !== 3 || offset < 1 ||
        node.data[offset - 1] !== event.data || (offset > 1 && !/\s/u.test(node.data[offset - 2])) ||
        node.parentElement?.closest('code')) return;
    const trigger = caret.cloneRange();
    trigger.setStart(node, offset - 1);
    if (event.data === '/') openCommands(trigger);
    else void openMention(trigger);
  });
  canvas.addEventListener('keydown', event => {
    nextParagraph(event);
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.shiftKey) return;
    const command = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
    if (!command) return;
    event.preventDefault();
    document.execCommand(command);
  });
  source.addEventListener('input', record);
  source.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    const imported = core.importSource(text, origin);
    if (imported === text) return;
    event.preventDefault();
    source.setRangeText(imported, source.selectionStart, source.selectionEnd, 'end');
    record();
  });
  for (const editor of [canvas, source]) {
    editor.addEventListener('keydown', event => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
    });
    editor.addEventListener('beforeinput', event => {
      if (!['historyUndo', 'historyRedo'].includes(event.inputType)) return;
      if (event.cancelable) {
        event.preventDefault();
        stepHistory(event.inputType === 'historyUndo' ? -1 : 1);
      }
    });
  }
  window.addEventListener('storage', event => {
    if (!state?.ready || !state.account || event.key !== settings.key(state.account)) return;
    try { state.settings = settings.read(localStorage, state.account) ?? settings.defaults(state.account, location.origin); }
    catch { return; }
    update();
    void uploadFiles();
  });
  function showImageError(event) {
    if (!event.target.matches?.('img')) return;
    event.target.hidden = true;
    event.target.closest('figure')?.querySelector('.broken')?.removeAttribute('hidden');
  }
  function applyCover(event) {
    const image = event.target;
    const row = image.closest?.('.media-row');
    if (!image.matches?.('img') || !row?.querySelector('.media-list.single') ||
      image.naturalWidth < 2.2 * image.naturalHeight || !image.naturalHeight) return;
    row.classList.add('is-cover');
    const label = row.querySelector('.media-layout');
    if (label) label.textContent = 'Широкая обложка';
  }
  canvas.addEventListener('load', applyCover, true);
  preview.addEventListener('load', applyCover, true);
  canvas.addEventListener('error', showImageError, true);
  preview.addEventListener('error', showImageError, true);
  canvas.addEventListener('click', event => {
    if (event.target.closest('a') && !event.target.closest('[data-images]')) event.preventDefault();
  });
  canvas.addEventListener('paste', event => {
    event.preventDefault();
    const transfer = event.clipboardData;
    const media = core.collectImages(transfer);
    if (media.images.length || media.skipped) { addFiles(transfer); return; }
    const text = transfer?.getData('text/plain')?.replace(/\r\n?/g, '\n');
    if (!text) return;
    rememberSelection();
    if (core.mediaLine(text, origin, state.known) && !text.includes('\n')) {
      addPictures(core.mediaLine(text, origin, state.known));
    } else document.execCommand('insertText', false, text);
  });
  const imageDrag = 'application/x-betterbitrix-image';
  const droppable = event => [...(event.dataTransfer?.types ?? [])].some(type => ['Files', 'text/uri-list', 'text/plain', imageDrag].includes(type));
  canvas.addEventListener('dragstart', event => {
    const figure = event.target.closest('figure[data-position]');
    if (!figure || !event.dataTransfer) return;
    const row = figure.closest('[data-images]');
    state.drag = { line: rowLine(row), index: Number(figure.dataset.position) };
    event.dataTransfer.setData(imageDrag, '1');
    event.dataTransfer.effectAllowed = 'move';
  });
  canvas.addEventListener('dragend', () => { if (state) state.drag = null; });
  canvas.addEventListener('dragover', event => { if (droppable(event)) event.preventDefault(); });
  canvas.addEventListener('drop', event => {
    event.preventDefault();
    if (!droppable(event)) return;
    const target = event.target.closest('.media-row');
    const index = target ? rowLine(target) : null;
    const join = Boolean(target && event.target.closest('.media-list'));
    const at = document.caretPositionFromPoint?.(event.clientX, event.clientY, { shadowRoots: [shadow] });
    if (at && canvas.contains(at.offsetNode) && !at.offsetNode.parentElement?.closest('[data-images]')) {
      const range = document.createRange();
      range.setStart(at.offsetNode, at.offset);
      range.collapse(true);
      state.range = range;
    }
    if (event.dataTransfer.getData(imageDrag) && state.drag) {
      const { line: from, index: oldIndex } = state.drag;
      const lines = value().split('\n');
      const fromRow = core.mediaLine(lines[from] ?? '', origin, state.known);
      if (!fromRow?.[oldIndex]) return;
      const to = index ?? (state.range && canvas.contains(state.range.startContainer) ?
        position(state.range.startContainer, state.range.startOffset).line : lines.length);
      const [image] = fromRow.splice(oldIndex, 1);
      const atFigure = event.target.closest('figure[data-position]');
      let destination = atFigure ? Number(atFigure.dataset.position) +
        Number(event.clientX >= atFigure.getBoundingClientRect().left + atFigure.getBoundingClientRect().width / 2) : Infinity;
      if (from === to && join && destination > oldIndex) destination--;
      lines[from] = fromRow.length ? core.mediaSource(fromRow) : null;
      if (join) {
        const row = to === from ? fromRow : core.mediaLine(lines[to] ?? '', origin, state.known);
        row.splice(destination, 0, image);
        lines[to] = core.mediaSource(row);
      } else lines.splice(Math.min(to + 1, lines.length), 0, core.mediaSource([image]));
      state.drag = null;
      replaceVisual(lines.filter(line => line !== null), Math.min(to + 1, lines.length));
      return;
    }
    if (target && !join) {
      const range = document.createRange();
      range.setStartAfter(target);
      range.collapse(true);
      state.range = range;
    }
    const media = core.collectImages(event.dataTransfer);
    if (media.images.length || media.skipped) { addFiles(event.dataTransfer, join ? index : null); return; }
    const text = event.dataTransfer.getData('text/uri-list').split(/\r?\n/).filter(line => !line.startsWith('#')).join(' ').trim() ||
      event.dataTransfer.getData('text/plain');
    if (!text) return;
    const row = core.mediaLine(text, origin, state.known);
    if (row) addPictures(row, join ? index : null);
    else { restoreSelection(); document.execCommand('insertText', false, text); }
  });

  const launchScope = '.bx-im-textarea__container, .bx-im-chat-textarea__container';
  const launchRow = '.bx-im-textarea__bottom';

  function createLauncher(native, inline) {
    const mount = attachShadow();
    mount.host.dataset.betterbitrixEditor = 'launch';
    if (inline) mount.host.dataset.betterbitrixInline = '';
    const launch = button(inline ? '' : 'Редактор', 'launch', inline ? 'launch-icon' : 'launch',
      'Открыть визуальный редактор сообщения');
    launch.setAttribute('aria-haspopup', 'dialog');
    if (inline) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zm10-12.5 3 3M11 20h9');
      svg.append(path);
      launch.append(svg);
    }
    launch.addEventListener('click', event => { event.stopPropagation(); void open(native, launch); });
    mount.shadow.append(launch);
    return mount.host;
  }

  function scan() {
    scanFrame = 0;
    const visible = new Set(composer.composers(document));
    for (const [native, mount] of mounts) {
      if (!visible.has(native)) { mount.host.remove(); mounts.delete(native); }
    }

    const claimedRows = new Set();
    for (const native of visible) {
      const scope = native.closest(launchScope);
      const anchor = scope ?? native;
      const row = (scope && [...scope.querySelectorAll(launchRow)].find(node =>
        node.closest(launchScope) === scope && node.getClientRects().length > 0)) || null;
      const current = mounts.get(native);
      if (row && claimedRows.has(row)) {
        current?.host.remove();
        mounts.delete(native);
        continue;
      }
      if (row) claimedRows.add(row);
      if (current?.row === row && current.host.parentElement === (row ?? anchor.parentElement)) continue;
      current?.host.remove();
      const host = createLauncher(native, Boolean(row));
      if (row) row.prepend(host);
      else anchor.after(host);
      mounts.set(native, { host, row });
    }
  }
  function scheduleScan() {
    if (!scanFrame) scanFrame = requestAnimationFrame(scan);
  }
  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('focusin', scheduleScan);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  scan();
})();
