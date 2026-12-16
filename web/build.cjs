'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { render } = require('./klipy-preview/build.cjs');
const target = path.join(__dirname, 'BetterBitrix.core.js');
const begin = '  // BEGIN GENERATED CHAT EDITOR';
const end = '  // END GENERATED CHAT EDITOR';
const source = fs.readFileSync(target, 'utf8');
const eol = source.includes('\r\n') ? '\r\n' : '\n';
const normalized = source.replace(/\r\n/g, '\n');
const from = normalized.indexOf(begin);
const to = normalized.indexOf(end);

if (from < 0 || to < from || normalized.lastIndexOf(begin) !== from || normalized.lastIndexOf(end) !== to) {
  throw Error('Expected one generated chat editor section in BetterBitrix.core.js');
}

const modules = ['core', 'disk', 'viewer', 'composer', 'folders', 'settings', 'examples', 'work-emoji', 'templates', 'styles', 'editor'].map(name =>
  fs.readFileSync(path.join(__dirname, 'editor', name + '.js'), 'utf8').replace(/\r\n/g, '\n').trimEnd()
);

const editor = [
  begin,
  '  // Run node web/build.cjs after changing the editor modules.',
  '  function startChatEditor() {',
  '    if (!document.body || typeof HTMLDialogElement !== \'function\' ||',
  '        typeof CSSStyleSheet === \'undefined\' || typeof CSSStyleSheet.prototype.replaceSync !== \'function\') return;',
  '    const editorModules = {};',
  '',
  ...modules.map(module => module.split('\n').map(line => line && '    ' + line).join('\n') + '\n'),
  '  }',
  '',
  '  if (document.body) startChatEditor();',
  '  else document.addEventListener(\'DOMContentLoaded\', startChatEditor, { once: true });',
  ''
].join('\n');

const built = (normalized.slice(0, from) + editor + normalized.slice(to)).replace(/\n/g, eol);
if (built !== source) {
  if (process.argv.includes('--check')) throw Error('Run node web/build.cjs to refresh BetterBitrix.core.js');
  fs.writeFileSync(target, built);
}

const releasePath = path.join(__dirname, '../BetterBitrix.user.js');
const releaseHeader = fs.readFileSync(path.join(__dirname, '../BetterBitrix.meta.js'), 'utf8').replace(/\r\n/g, '\n');
const release = render({shared:true,source:built.replace(/\r\n/g, '\n'),releaseHeader});
if (fs.readFileSync(releasePath, 'utf8').replace(/\r\n/g, '\n') !== release) {
  if (process.argv.includes('--check')) throw Error('Run node web/build.cjs to refresh the distribution');
  fs.writeFileSync(releasePath, release);
}
