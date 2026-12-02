'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const core = require('../editor/core.js');
const disk = require('../editor/disk.js');
const origin = 'https://portal.example';
const a = 'https://images.example/a.png';
const b = 'https://images.example/b.jpg';
const local = '12345678-7805-4555-8666-123456789abc';
const marker = `[[local-image:${local}]]`;
const file = new File(['mock-image'], 'original.png', { type: 'image/png' });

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
  assert.equal(core.calloutSource('important', 'Первая\nВторая'), '>>[color=#D49B32][b]ВАЖНО[/b][/color]\n>>Первая\n>>Вторая');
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
      return { ok: true, json: async () => ({ result: { ID: id, DOWNLOAD_URL: origin + '/rest/download.json?auth=fixture' } }) };
    }
  });
  assert.deepEqual(calls, [['disk.folder.uploadfile', { id: 31, generateUniqueName: true }]]);
  assert.deepEqual(result, { id, url: null });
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
  assert.deepEqual(await disk.upload(file, 8, common), { id: '12', url: good });
  assert.equal(disk.viewUrl(good, 13, origin), null);
  assert.equal(disk.viewUrl(good + '&sessid=fixture', 12, origin), null);
  let uploads = 0;
  for (const target of ['https://outside.example/rest/upload.json', origin + '/rest/im.message.add', origin + '/disk/showFile/12/']) {
    await assert.rejects(disk.upload(file, 8, {
      origin, call: () => ({ uploadUrl: target, field: 'file' }), fetch: () => { uploads++; }
    }), /неподдерживаемый адрес/);
  }
  assert.equal(uploads, 0);
});
