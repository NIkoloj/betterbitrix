(() => {
  'use strict';
  function mediaUrl(raw, image = false) {
    try {
      if (typeof raw !== 'string' || /[\s\[\]\\]/.test(raw)) return null;
      const u = new URL(raw);
      return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash &&
        /^static[12]?\.klipy\.com$/.test(u.hostname) &&
        (image ? /\.(?:gif|webp|jpe?g|png)$/i : /\.gif$/i).test(u.pathname) ? u.href : null;
    } catch { return null; }
  }
  const cleanKey = raw => /^[A-Za-z0-9_~-]{8,128}$/.test(String(raw ?? '').trim()) ? String(raw).trim() : '';
  function searchUrl(query, key, page, customerId) {
    if (!cleanKey(key) || !query.trim() || query.trim().length > 50 || !/^bb-[a-f0-9-]{36}$/i.test(customerId)) throw Error('Invalid search');
    const url = new URL('https://api.klipy.com/api/v1/' + cleanKey(key) + '/gifs/search');
    url.search = new URLSearchParams({q:query.trim(), page:String(Math.max(1,Math.min(28,page||1))), per_page:'18',
      customer_id:customerId, locale:/[а-яё]/iu.test(query)?'ru':'us', content_filter:'high', format_filter:'gif,jpg'});
    return url.href;
  }
  function parse(response) {
    const results=response?.data?.data;
    if(response?.result!==true || !Array.isArray(results)) return null;
    const seen=new Set();
    const gifs=results.slice(0,18).flatMap(item=>{
      if(!item || (item.type && item.type!=='gif')) return [];
      const file=item.file;
      const pick=(size,format)=>{const entry=file?.[size]?.[format]??file?.[format];return mediaUrl(typeof entry==='string'?entry:entry?.url,format!=='gif');};
      const full=pick('hd','gif')??pick('md','gif')??pick('sm','gif')??pick('xs','gif');
      const id=item.slug||full;
      if (!full || seen.has(id)) return [];
      seen.add(id);
      const preview=pick('sm','gif')??pick('xs','gif')??full;
      const still=pick('sm','jpg')??pick('xs','jpg')??pick('md','jpg')??preview;
      return [{full,preview,still,title:typeof item.title==='string' && item.title.trim()?item.title.slice(0,140):'GIF'}];
    });
    return {gifs,hasMore:response.data.has_next===true};
  }
  function messageUrl(raw) {
    const url=mediaUrl(raw);
    if(!url) throw Error('Invalid GIF');
    return url;
  }
  const recentLimit = 12;
  function recentList(items) {
    if (!Array.isArray(items)) return [];
    const found = new Map();
    for (const item of items.slice(0, recentLimit * 2)) {
      const full = mediaUrl(item?.full);
      if (!full || full.length > 700 || found.has(full)) continue;
      found.set(full, {full, preview:mediaUrl(item.preview) || full, still:mediaUrl(item.still,true) || full,
        title: typeof item.title === 'string' ? item.title.trim().slice(0,140) || 'GIF' : 'GIF'});
      if (found.size === recentLimit) break;
    }
    return [...found.values()];
  }
  function receiptUrls(params, account) {
    const message = params?.message;
    const sender = String(message?.senderId ?? message?.authorId ?? message?.author_id ?? params?.senderId ?? '');
    if (!/^[1-9]\d{0,14}$/.test(account ?? '') || sender !== account || !/^[1-9]\d{0,19}$/.test(String(message?.id ?? '')) || typeof message.text !== 'string') return [];
    const urls = message.text.slice(0,30000).match(/https:\/\/[^\s<>"'\\\[\]]+/gi) || [];
    return [...new Set(urls.map(url => mediaUrl(url)).filter(Boolean))].slice(0,recentLimit);
  }
  const api={cleanKey,searchUrl,mediaUrl,messageUrl,parse,recentList,receiptUrls};
  if(typeof module==='object' && module.exports) module.exports=api;
  if(typeof editorModules==='object') editorModules.klipy=api;
})();
