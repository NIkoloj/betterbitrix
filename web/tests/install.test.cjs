'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const userscript = read('BetterBitrix.user.js');
const header = userscript.match(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==/m)?.[0];

test('one install button and update metadata deliver the bundled editor as BetterBitrix', () => {
  assert.equal(header, read('BetterBitrix.meta.js').trimEnd());
  assert.match(header, /^\/\/ @name\s+BetterBitrix$/m);
  assert.match(header, /^\/\/ @namespace\s+local\.bitrix-eight-hours$/m);
  assert.match(header, /^\/\/ @sandbox\s+raw$/m);
  assert.deepEqual([...header.matchAll(/^\/\/ @grant\s+(\S+)$/gm)].map(m=>m[1]), ['unsafeWindow','GM_getValue','GM_setValue','GM_deleteValue','GM_xmlhttpRequest']);
  assert.deepEqual([...header.matchAll(/^\/\/ @connect\s+(\S+)$/gm)].map(m=>m[1]), ['api.giphy.com','self']);
  assert.doesNotMatch(userscript, /GIF_TEAM_KEY|mock-browser-disk-key/);
  assert.match(userscript, /data-betterbitrix-gif-style/);
  assert.match(header, /@downloadURL\s+https:\/\/nikoloj\.github\.io\/betterbitrix\/BetterBitrix\.user\.js/);
  assert.doesNotMatch(header, /@require|@resource/);

  const version = /^\/\/ @version\s+(\S+)/m.exec(header)[1];
  assert.equal(/^Version: (\S+)/m.exec(read('VERSION.txt'))[1], version);
  const page = read('index.html');
  assert.ok(page.includes(`Версия ${version}</div>`));
  assert.match(page, /<a class="install" href="BetterBitrix\.user\.js">Установить BetterBitrix<\/a>/);
  assert.match(userscript, /BEGIN GENERATED CHAT EDITOR[\s\S]*startChatEditor/);
  assert.match(userscript, /document\.addEventListener\('DOMContentLoaded', startChatEditor/);
  execFileSync(process.execPath, [path.join(root, 'web/build.cjs'), '--check']);
});

test('the Portable generator still takes only the shared timer and calendar core', () => {
  const generator = read('windows/scripts/build-runtime.cjs');
  const boundary = /source\.indexOf\('([^']+)'\)/.exec(generator)[1];
  assert.ok(userscript.indexOf(boundary) < userscript.indexOf('BEGIN GENERATED CHAT EDITOR'));
  assert.doesNotMatch(read('windows/companion/BetterBitrixPortable.user.js'), /BEGIN GENERATED CHAT EDITOR|betterbitrix-editor-drafts/);
});


test('the Pages Portable link matches the Windows release guide and package version', () => {
  const page = read('windows/portable.html');
  const guide = read('windows/README.md');
  const version = /<Version>([\d.]+)<\/Version>/.exec(read('windows/Directory.Build.props'))?.[1];
  const download = /\[Скачать ZIP\]\((https:\/\/github\.com\/NIkoloj\/betterbitrix\/releases\/download\/[^)]+\.zip)\)/.exec(guide)?.[1];
  assert.ok(version);
  assert.ok(download?.endsWith('/BetterBitrixPortable-' + version + '-win-x64.zip'));
  assert.ok(page.includes('href="' + download + '">Скачать приложение Windows ' + version + '</a>'));
});

test('the landing shows a direct install route while detailed guides live off-page', () => {
  const page = read('index.html');
  assert.equal((page.match(/href="BetterBitrix\.user\.js"/g) || []).length, 1);
  assert.match(page, /chromewebstore\.google\.com\/detail\/tampermonkey\/dhdgffkkebhmkfjojejmpbldmpobfkfo/);
  assert.doesNotMatch(page, /(?:https?:\/\/)?b24\.entgld\.com|BetterBitrixPortable-.*\.zip/);
  assert.match(page, /aria-label="Шаг 1"[\s\S]*?chromewebstore[\s\S]*?aria-label="Шаг 2"[\s\S]*?Разрешить пользовательские скрипты[\s\S]*?setup\.html#tampermonkey[\s\S]*?aria-label="Шаг 3"[\s\S]*?href="BetterBitrix\.user\.js"[\s\S]*?<\/ol>[\s\S]*?ПО ЖЕЛАНИЮ[\s\S]*?setup\.html#window/);
  for (const href of ['INSTALL.html','web/guide.html','docs/user-guide/BetterBitrix-guide.pdf',
    'windows/portable.html','setup.html#window','setup.html#tampermonkey']) {
    assert.ok(page.includes('href="' + href + '"'), href);
    const [file, fragment] = href.split('#');
    assert.ok(fs.existsSync(path.join(root, file)), file);
    if (fragment) assert.ok(read(file).includes('id="' + fragment + '"'));
  }
  assert.match(read('setup.html'), /href="docs\/user-guide\/assets\/betterbitrix\.ico" download/);
  assert.match(read('windows/portable.html'), /href="companion\/BetterBitrixPortable\.user\.js"/);
});

test('setup screenshots load from the repository without exposing the work address', () => {
  const page = read('index.html');
  const names = [...page.matchAll(/src="(docs\/install-shots\/[^\"]+\.png)"/g)].map(match => match[1]);
  assert.equal(names.length, 4);
  assert.equal(new Set(names).size, 4);
  for (const name of names) assert.ok(fs.statSync(path.join(root, name)).size > 1000, name);
  assert.match(page, /data-disclose="#visual-scripts"/);
  assert.match(page, /<dialog class="zoom-shot"/);
  assert.match(page, /<script defer src="docs\/landing\.js"/);
  assert.doesNotMatch(page + read('docs/landing.js'), /entgld\.com|data:image\/png/);
});
