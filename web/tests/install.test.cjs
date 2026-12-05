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
  assert.match(header, /^\/\/ @grant\s+none$/m);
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
  const page = read('index.html');
  const guide = read('windows/README.md');
  const version = /<Version>([\d.]+)<\/Version>/.exec(read('windows/Directory.Build.props'))?.[1];
  const download = /\[Скачать ZIP\]\((https:\/\/github\.com\/NIkoloj\/betterbitrix\/releases\/download\/[^)]+\.zip)\)/.exec(guide)?.[1];
  assert.ok(version);
  assert.ok(download?.endsWith('/BetterBitrixPortable-' + version + '-win-x64.zip'));
  assert.ok(page.includes('href="' + download + '">Скачать приложение Windows ' + version + '</a>'));
});
