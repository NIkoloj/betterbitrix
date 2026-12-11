'use strict';
const fs = require('node:fs');
const path = require('node:path');
const src = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n').trimEnd();
const header = [
  '// ==UserScript==',
  '// @name         BetterBitrix GIF · изолированный тест',
  '// @namespace    local.betterbitrix-gif-isolated-preview',
  '// @version      0.2.1',
  '// @description  Поиск GIF через GIPHY в чате Bitrix. Работает рядом с BetterBitrix.',
  '// @match        https://b24.entgld.com/*',
  '// @run-at       document-idle',
  '// @sandbox      DOM',
  '// @connect      api.giphy.com',
  '// @connect      self',
  '// @grant        unsafeWindow',
  '// @grant        GM_getValue',
  '// @grant        GM_setValue',
  '// @grant        GM_deleteValue',
  '// @grant        GM_xmlhttpRequest',
  '// ==/UserScript=='
].join('\n');
function renderPicker() {
  const sources = ['giphy.js', 'viewer-key.js', 'picker.js', 'editor-addon.js'].map(src).join('\n\n');
  return '  const GIF_PICKER_CSS = ' +
    JSON.stringify(src('picker.css')) + ';\n' + '  const GIF_ATTRIBUTION = ' +
    JSON.stringify(Object.fromEntries(['light','dark'].map(theme => [theme, 'data:image/png;base64,' +
      fs.readFileSync(path.join(__dirname, 'powered-by-giphy-' + theme + '.png')).toString('base64')]))) + ';\n' + sources;
}
function render() {
  return header + '\n\n(() => {\n  const editorModules = {};\n' + src('../editor/composer.js') + '\n\n' + renderPicker() + '\n})();\n';
}
if (require.main === module) {
  if (!process.argv[2]) throw Error('Usage: node web/gif-preview/build.cjs PATH.user.js');
  fs.writeFileSync(process.argv[2], render());
}
module.exports = { render, renderPicker };
