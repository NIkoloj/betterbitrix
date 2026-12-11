'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const core = require('../editor/core.js');
const settings = require('../editor/settings.js');
const examples = require('../editor/examples.js');
const disk = require('../editor/disk.js');
const origin = 'https://portal.example';
const a = 'https://images.example/a.png';
const b = 'https://images.example/b.jpg';
const local = '12345678-7805-4555-8666-123456789abc';
const marker = `[[local-image:${local}]]`;
const file = new File(['mock-image'], 'original.png', { type: 'image/png' });

test('Disk settings migrate old drafts once, isolate accounts and preserve an explicit reset', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) };
  assert.deepEqual(settings.load(storage, '72', '317'), { diskFolderId: '317' });
  assert.deepEqual(settings.load(storage, '72', '812'), { diskFolderId: '317' });
  assert.deepEqual(settings.load(storage, '73'), { diskFolderId: '' });
  assert.throws(() => settings.write(storage, '72', { diskFolderId: 'foo' }), /положительным числом/);
  assert.throws(() => settings.write(storage, null, { diskFolderId: '317' }), /активная сессия/);
  settings.write(storage, '72', { diskFolderId: '' });
  assert.deepEqual(settings.load(storage, '72', '317'), { diskFolderId: '' });
});

test('Disk upload default is portal-only and never overrides personal settings', () => {
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  const portal = 'https://b24.entgld.com';
  assert.deepEqual(settings.load(storage, '72', undefined, portal), { diskFolderId: '2619463' });
  assert.deepEqual(settings.load(storage, '72', undefined, origin), { diskFolderId: '' });
  assert.deepEqual(settings.load(storage, null, undefined, portal), { diskFolderId: '' });
  assert.equal(map.size, 0);
  settings.write(storage, '72', { diskFolderId: '317' });
  assert.deepEqual(settings.load(storage, '72', undefined, portal), { diskFolderId: '317' });
  settings.write(storage, '72', { diskFolderId: '' });
  assert.deepEqual(settings.load(storage, '72', undefined, portal), { diskFolderId: '' });
  assert.deepEqual(settings.load(storage, '73', undefined, portal), { diskFolderId: '2619463' });
});

test('native thumbnails keep size and title while checking unsafe attributes and URLs', () => {
  const text = `[icon=${a} size=100 title=Before] [icon=${b} width=70 height=50]`;
  const row = core.mediaLine(text, origin);
  assert.deepEqual(row, [{ url: a, icon: { size: '100', title: 'Before' } }, { url: b, icon: { width: '70', height: '50' } }]);
  assert.equal(core.outgoing(text, new Map(), origin), text);
  assert.throws(() => core.outgoing('[icon=javascript:alert(1)]', new Map(), origin), /миниатюры/);
  assert.equal(core.mediaLine(`[icon=${a} width=101]`, origin), null);
});

test('BBCode import normalizes chat escapes, recognizes Disk image downloads and keeps code literal', () => {
  const slash = String.fromCharCode(92);
  const incoming = [
    '[size=20][b]Заголовок[/b][/size]', '', slash + '>>Цитата', '[URL=https' + slash + '://www' + slash + '.example.test]Ссылка[/URL]',
    '[size=15]\u2003\u2003[/size]https' + slash + '://portal.example/disk/downloadFile/91/?filename=attachment.png', '',
    '[put=Действие]Поддержать идею[/put]', '[code]test' + slash, slash + '>>is literal[/code]'
  ].join(slash + '\n');
  const restored = core.importSource(incoming, origin);
  assert.match(restored, /^\[size=20\].*\n\n>>Цитата\n\[URL=https:\/\/www\.example\.test\]/);
  assert.match(restored, /^https:\/\/portal\.example\/disk\/downloadFile\/91\/\?filename=attachment\.png$/m);
  assert.match(restored, /^Поддержать идею$/m);
  assert.ok(restored.includes('[code]test' + slash.repeat(2) + '\n' + slash + '>>is literal[/code]'));
  assert.deepEqual(core.mediaLine('/disk/downloadFile/91/?filename=attachment.png', origin), [{ url: origin + '/disk/downloadFile/91/?filename=attachment.png' }]);
  assert.equal(core.mediaLine('/disk/downloadFile/91/?filename=document.pdf', origin), null);
});

test('both worked examples are valid BBCode with their distinct media rows', () => {
  const comparison = core.inlineLines(examples.comparison.text, origin).filter(row => row.gallery);
  assert.deepEqual(comparison.map(row => row.gallery.length), [1, 2, 1]);
  const product = core.inlineLines(examples.product.text, origin);
  assert.equal(product.filter(row => row.quote).length, 8);
  assert.equal(product.find(row => row.gallery?.some(item => item.icon)).gallery.length, 3);
  for (const example of Object.values(examples)) {
    assert.doesNotMatch(example.text, /b24\.entgld\.com|\[(?:put|send)=/i);
    assert.doesNotThrow(() => core.outgoing(example.text, new Map(), origin));
  }
});

test('paired BBCode supports multiline emphasis, sizes, color, links and quotes', () => {
  const [first, second, third] = core.inlineLines('[b][size=30]Заголовок[/size]\n>> Строка[/b]\n[color=#A1B2C3][url=https://example.com/]Подробнее[/url][/color]', origin);
  assert.deepEqual(first.parts[0], { text: 'Заголовок', marks: [{ tag: 'b', value: undefined }, { tag: 'size', value: '30' }] });
  assert.equal(second.quote, true);
  assert.deepEqual(second.parts[0], { text: 'Строка', marks: [{ tag: 'b', value: undefined }] });
  assert.deepEqual(third.parts[0].marks, [{ tag: 'color', value: '#A1B2C3' }, { tag: 'url', value: 'https://example.com/' }]);
});

test('unpaired and unsupported BBCode stays literal', () => {
  for (const raw of ['[size=31]x[/size]', '[color=#01020304]x[/color]', '[b]x', '[img]x[/img]', '[url=javascript:alert(1)]x[/url]']) {
    assert.deepEqual(core.inlineLines(raw, origin)[0].parts, [{ text: raw, marks: [] }]);
  }
});

test('one image per line and several images grouped by space or EM space', () => {
  const [one, pair, wrapped, ordinary] = core.inlineLines(`${a}\n${a} ${b}\n${b}\nПример ${a}`, origin);
  assert.deepEqual(one.gallery, [{ url: a }]);
  assert.deepEqual(pair.gallery, [{ url: a }, { url: b }]);
  assert.deepEqual(wrapped.gallery, [{ url: b }]);
  assert.equal(ordinary.gallery, null);
  assert.equal(core.outgoing(`${a}\n${a} ${b}\n${b}`, new Map(), origin), `${a}\n${a}\u2003${b}\n${b}`);
  assert.equal(core.mediaLine(`${a}\u2003${b}`, origin).length, 2);
});

test('a shared image address or explicit extensionless image can form a row', () => {
  const url = 'https://images.example/download?id=123';
  assert.equal(core.mediaLine(url, origin), null);
  assert.deepEqual(core.mediaLine(url, origin, new Set([url])), [{ url }]);
  assert.deepEqual(core.mediaLine('/disk/showFile/99/?signature=abc', origin), [{ url: origin + '/disk/showFile/99/?signature=abc' }]);
  assert.equal(core.mediaLine('https://outside.example/disk/showFile/99/', origin), null);
});

test('paste and drop files take precedence over clipboard items and filter unsafe types', () => {
  const svg = new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' });
  const tooLarge = { type: 'image/png', size: core.fileLimits.maxFileSize + 1 };
  assert.deepEqual(core.collectImages({ files: [file, svg, tooLarge], items: [{ kind: 'file', getAsFile: () => file }] }), { images: [file], skipped: 2 });
  assert.deepEqual(core.collectImages({ items: [{ kind: 'string' }, { kind: 'file', getAsFile: () => file }] }), { images: [file], skipped: 0 });
  assert.deepEqual(core.collectImages({}), { images: [], skipped: 0 });
});

test('outgoing BBCode never contains local file placeholders', () => {
  assert.throws(() => core.outgoing(marker, new Map(), origin), /Загрузите изображения/);
  assert.throws(() => core.outgoing(`text ${marker}`, new Map([[local, a]]), origin), /Загрузите изображения/);
  assert.equal(core.outgoing(`${marker} ${b}`, new Map([[local, a]]), origin), `${a}\u2003${b}`);
  assert.throws(() => core.outgoing('x'.repeat(20001), new Map(), origin), /Укоротите/);
});

test('explicit text-only transfer retains resolved images and removes only pending placeholders', () => {
  const source = `Начало\n${marker}\n${a} ${marker}\nКонец`;
  assert.equal(core.outgoing(source, new Map(), origin, undefined, true), `Начало\n${a}\nКонец`);
  assert.equal(core.serializeMedia(source, new Map(), origin), `Начало\n${marker}\n${a}\u2003${marker}\nКонец`);
});

test('semantic presets serialize to supported syntax and can return to plain text', () => {
  assert.equal(core.calloutSource('important', 'Первая\nВторая'), '>>[color=#D49B32][b]⚠ ВАЖНО[/b][/color]\n>>Первая\n>>Вторая');
  assert.match(core.calloutSource('info'), /\[b\]ⓘ ИНФОРМАЦИЯ\[\/b\]/);
  assert.match(core.calloutSource('critical'), /\[b\]✕ КРИТИЧНО\[\/b\]/);
  assert.match(core.templateSource('meeting'), /\[size=24\]\[b\]Итоги встречи\[\/b\]\[\/size\]/);
  assert.equal(core.plainLine('>> [size=24][b]Заголовок[/b][/size]', origin), 'Заголовок');
  assert.equal(core.numberedOrQuoted('  • Файл', 0, 0, 'todo'), '  □ Файл');
});

test('code renders BBCode literally and unsafe links are blocked before handoff', () => {
  const [first, second] = core.inlineLines('[code][b]literal[/b]\n>>text[/code]', origin);
  assert.deepEqual(first.parts[0], { text: '[b]literal[/b]', marks: [{ tag: 'code', value: undefined }] });
  assert.equal(second.quote, false);
  assert.equal(second.parts[0].text, '>>text');
  assert.throws(() => core.outgoing('[url=javascript:alert(1)]text[/url]', new Map(), origin), /небезопасная ссылка/);
  assert.doesNotThrow(() => core.outgoing('[code][url=javascript:alert(1)]text[/url][/code]', new Map(), origin));
});

test('ordinary lists, quotes and separator require no unsupported tags', () => {
  const text = '• Один\nДва\n\nТри';
  assert.equal(core.numberedOrQuoted(text, 0, 3, 'number'), '1. Один\n2. Два\n\n3. Три');
  assert.equal(core.numberedOrQuoted(text, 1, 1, 'quote'), '• Один\n>> Два\n\nТри');
  assert.match(core.separator, /^─+$/);
});

test('history groups consecutive typing, restores source changes, and drops abandoned redo', () => {
  const history = core.editHistory({ text: '' });
  history.record({ text: 'a', cursor: 1 }, 'visual:insertText', 100);
  history.record({ text: 'ab', cursor: 2 }, 'visual:insertText', 200);
  history.record({ text: '[b]ab[/b]', cursor: 9 }, 'source:insertText', 300);
  assert.deepEqual(history.step(-1), { text: 'ab', cursor: 2 });
  assert.deepEqual(history.step(-1), { text: '' });
  assert.equal(history.step(-1), null);
  assert.deepEqual(history.step(1), { text: 'ab', cursor: 2 });
  history.record({ text: 'ac' }, 'visual:insertText', 400);
  assert.equal(history.step(1), null);
  assert.deepEqual(history.step(-1), { text: 'ab', cursor: 2 });
});

test('BBCode URL attributes reject credentials and injection while keeping image signatures', () => {
  for (const url of ['javascript:alert(1)', 'https://user:pass@portal.example/a.png', 'https://portal.example/rest/download.json?auth=abc', a + '?%73essid=abc', a + '?_esd=abc', a + '][send=x]']) {
    assert.equal(core.safeUrl(url, origin), null, url);
  }
  assert.equal(core.safeUrl(a + '?signature=abcdef', origin), a + '?signature=abcdef');
});

test('Disk upload uses a session-provided same-origin form and discards REST download credentials', async () => {
  const id = '94';
  const calls = [];
  const result = await disk.upload(file, '31', {
    origin,
    call(method, params) {
      calls.push([method, params]);
      return { uploadUrl: '/rest/upload.json?auth=fixture', field: 'file' };
    },
    fetch(url, request) {
      assert.equal(url, origin + '/rest/upload.json?auth=fixture');
      assert.equal(request.credentials, 'same-origin');
      assert.equal(request.redirect, 'error');
      assert.equal(request.body.get('file').name, file.name);
      return { ok: true, json: async () => ({ result: { ID: id, NAME: 'Снимок (1).png', DOWNLOAD_URL: origin + '/rest/download.json?auth=fixture' } }) };
    }
  });
  assert.deepEqual(calls, [['disk.folder.uploadfile', { id: 31, generateUniqueName: true }]]);
  assert.deepEqual(result, { id, name: 'Снимок (1).png', urls: [] });
});

test('Disk view URL must come from the portal, match the uploaded ID and omit session tokens', async () => {
  const good = origin + '/disk/showFile/12/?signature=fixture';
  const common = {
    origin, call: () => ({ uploadUrl: '/rest/upload.json', field: 'file' }),
    fetch: async () => ({
      ok: true,
      json: async () => ({ result: { id: 12, urlShow: 'https://outside.example/disk/showFile/12/', urlPreview: good } })
    })
  };
  assert.deepEqual(await disk.upload(file, 8, common), { id: '12', name: null, urls: [good] });
  assert.equal(disk.viewUrl(good, 13, origin), null);
  assert.equal(disk.viewUrl(good + '&sessid=fixture', 12, origin), null);
  assert.equal(disk.viewUrl(good + '&token=fixture', 12, origin), null);
  let uploads = 0;
  for (const target of ['https://outside.example/rest/upload.json', origin + '/rest/im.message.add', origin + '/disk/showFile/12/']) {
    await assert.rejects(disk.upload(file, 8, {
      origin, call: () => ({ uploadUrl: target, field: 'file' }), fetch: () => { uploads++; }
    }), /неподдерживаемый адрес/);
  }
  assert.equal(uploads, 0);
});

test('Disk download address follows the viewer format and uses the name assigned by Disk', async () => {
  const requests = [];
  const resolved = await disk.resolveView('52', {
    origin, localName: 'capture.png', uploaded: { name: 'Screenshot 2026-12-02 163135 (1).png' },
    call: () => assert.fail('upload returned the canonical name'),
    loadImage(url) { requests.push(url); return true; }
  });
  assert.equal(resolved, origin + '/disk/downloadFile/52/?&ncc=1&filename=Screenshot+2026-12-02+163135+%281%29.png');
  assert.deepEqual(requests, [resolved]);
});

test('An already uploaded file resolves via its Disk metadata without a second upload', async () => {
  const requests = [];
  const signed = origin + '/disk/showFile/52/?&ncc=1&width=640&height=640&signature=fixture&ts=1&filename=photo.png';
  const resolved = await disk.resolveView('52', {
    origin, localName: 'capture.png',
    call(method, params) {
      assert.equal(method, 'disk.file.get');
      assert.deepEqual(params, { id: 52 });
      return { ID: 52, NAME: 'photo.png', DOWNLOAD_URL: '/rest/download.json?auth=secret', urlPreview: signed };
    },
    loadImage(url) { requests.push(url); return true; }
  });
  assert.equal(resolved, signed);
  assert.deepEqual(requests, [signed]);
});

test('An unconfirmed Disk address stays unresolved, with retries scoped to the requested file', async () => {
  const attempts = [];
  const resolved = await disk.resolveView('52', {
    origin, localName: 'photo.png', uploaded: { name: 'photo.png' },
    call: () => ({ ID: 64, NAME: 'wrong.png', urlShow: '/disk/showFile/64/' }),
    loadImage(url) { attempts.push(url); return false; }
  });
  assert.equal(resolved, null);
  assert.deepEqual(attempts, [
    origin + '/disk/downloadFile/52/?&ncc=1&filename=photo.png',
    origin + '/disk/showFile/52/?&ncc=1&filename=photo.png'
  ]);
});


test('employee mentions validate the ID and name, preserve BBCode, and stay literal in code', () => {
  const marker = core.mentionSource(47, '  Анна  Лебедева ');
  assert.equal(marker, '[user=47]Анна Лебедева[/user]');
  assert.equal(core.mentionSource('47][send=x', 'Текст'), null);
  assert.equal(core.mentionSource(47, 'Имя[/user]'), null);
  assert.deepEqual(core.inlineLines(marker, origin)[0].parts, [
    { text: 'Анна Лебедева', marks: [{ tag: 'user', value: '47' }] }
  ]);
  assert.equal(core.inlineLines('[code]'+marker+'[/code]', origin)[0].parts[0].text, marker);
  assert.equal(core.outgoing(marker, new Map(), origin), marker);
});
