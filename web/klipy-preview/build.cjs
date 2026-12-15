'use strict';
const fs=require('node:fs');
const path=require('node:path');
const src=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r\n/g,'\n').trimEnd();
const {integrated}=require('../gif-preview/integrated.cjs');
const pattern=/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==\n/m;
function render({shared=false,source,releaseHeader}={}){
  if(releaseHeader && !shared)throw Error("Distribution requires shared KLIPY configuration");
  const baseline=integrated(source);
  const previewHeader=baseline.match(pattern)[0]
    .replace(/^\/\/ @name.+$/m,shared?'// @name         BetterBitrix KLIPY Shared Test':'// @name         BetterBitrix KLIPY Test')
    .replace(/^\/\/ @namespace.+$/m,shared?'// @namespace    local.bitrix-eight-hours.klipy-shared-preview':'// @namespace    local.bitrix-eight-hours.klipy-preview')
    .replace(/^\/\/ @version.+$/m,'// @version      0.1.1')
    .replace(/^\/\/ @description.+$/m,'// @description  Private BetterBitrix test with KLIPY GIF search')
    .replace('api.giphy.com','api.klipy.com')
    .replace(/^\/\/ @connect\s+self\n/m,shared?'// @connect      self\n':'');
  let picker=src('../gif-preview/picker.js').replaceAll('giphy','klipy').replaceAll('GIPHY','KLIPY');
  const edit=(old,next)=>{if(!picker.includes(old))throw Error('Missing picker marker '+old);picker=picker.replace(old,next);};
  if(!shared) edit('  const attempts = new Set();\n','');
  edit("    m.attribution.src = GIF_ATTRIBUTION[m.panel.classList.contains('dark') ? 'dark' : 'light'];\n",'');
  if(!shared){
    const from=picker.indexOf('  const diskStore'), to=picker.indexOf('  function configure');
    if(from<0 || to<from) throw Error('Missing credential block');
    picker=picker.slice(0,from)+
      "  function key(){try{return klipy.cleanKey(GM_getValue(KEY,''));}catch{return '';}}\n"+
      picker.slice(to);
    edit('    if (!key()) void loadDisk(m,false);\n','');
  }
  const customerSource="  function customer(){const id=GM_getValue('klipy-local-customer','');if(/^bb-[a-f0-9-]{36}$/i.test(id))return id;const value='bb-'+crypto.randomUUID();GM_setValue('klipy-local-customer',value);return value;}\n";
  edit("  function search(m, query, append = false) {",customerSource+"  function search(m, query, append = false) {");
  edit('const offset = append ? m.order : 0;', 'const offset = append ? m.order : 1;');
  edit('klipy.searchUrl(query, key(), offset)', 'klipy.searchUrl(query, key(), offset, customer())');
  edit("          if (res.status !== 200 || !Array.isArray(res.response?.data)) { done('KLIPY не ответил на запрос.'); return; }\n          const results = klipy.parse(res.response);",
    "          const data = res.status === 200 && klipy.parse(res.response);\n          if (!data) { done('KLIPY не вернул GIF (HTTP '+ Number(res.status||0) +').'); return; }\n          const results = data.gifs;");
  edit('          m.order = offset + res.response.data.length;\n          m.hasMore = results.length > 0 && m.order <= 499 && m.order < Number(res.response.pagination?.total_count);',
    '          m.order = offset + 1;\n          m.hasMore = m.order <= 28 && data.hasMore;');
  edit("input.placeholder='Найти GIF'","input.placeholder='Search KLIPY'");
  edit("header.append(el('strong','GIF'), prefs);","header.append(el('strong','GIF · KLIPY'), prefs);");
  if(!shared) edit("    const diskButton=button('Обновить ключ с Диска','action secondary');\n    const actions=el('div','','config-actions');actions.append(diskButton,erase);\n    config.append(el('p','Общий ключ загружается с Диска. Здесь его можно обновить.'), keyForm, actions);",
    "    const actions=el('div','','config-actions');actions.append(erase);\n    config.append(el('p','Введите ключ KLIPY. Он сохранится только в этой тестовой сборке Tampermonkey.'), keyForm, actions);");
  const attr=picker.indexOf("    const attribution ="), footer=picker.indexOf("    footer.append(provider,more);");
  if(attr<0 || footer<attr) throw Error('Missing attribution block');
  picker=picker.slice(0,attr)+picker.slice(footer);
  edit('more,notice,attribution,generation','more,notice,generation');
  if(!shared) edit('input,recentToggle,secret,erase,diskButton,status','input,recentToggle,secret,erase,status');
  if(!shared) edit("    diskButton.addEventListener('click',()=>void loadDisk(m,true));\n","");
  if(!shared) edit("const id=diskAccount();if(id)GM_deleteValue(diskStore(id));GM_deleteValue(KEY);","GM_deleteValue(KEY);");
  const mark=baseline.lastIndexOf('  const GIF_PICKER_CSS');
  // Preserve the proven core and the existing composer helper; only replace the provider sources.
  const composerStart=baseline.lastIndexOf('  const editorModules = {};',mark);
  if(mark<0 || composerStart<0) throw Error('Missing provider boundary');
  const css='  const GIF_PICKER_CSS = '+JSON.stringify(src('../gif-preview/picker.css'))+';';
  const header=releaseHeader ? releaseHeader.trimEnd()+'\n' : previewHeader;
  return header+baseline.slice(baseline.match(pattern)[0].length,mark)+css+'\n'+
    src('klipy.js')+'\n\n'+(shared?src('../gif-preview/viewer-key.js').replaceAll('giphyApiKey','klipyApiKey')+'\n\n':'')+picker+'\n\n'+src('../gif-preview/editor-addon.js').replace('editorModules.giphy','editorModules.klipy')+'\n})();\n';
}
if(require.main===module){
  if(!process.argv[2])throw Error('Output path required');
  fs.writeFileSync(process.argv[2],render({shared:process.argv.includes('--shared')}));
}
module.exports={render};
