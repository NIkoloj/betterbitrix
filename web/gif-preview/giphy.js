(() => {
  'use strict';
  function mediaUrl(raw) {
    try {
      if (typeof raw !== 'string' || /[\s\[\]\\]/.test(raw)) return null;
      const u = new URL(raw);
      return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
        /^(?:media\d*|i)\.giphy\.com$/.test(u.hostname) && /\.gif$/i.test(u.pathname) && !u.hash ? u.href : null;
    } catch { return null; }
  }
  const cleanKey = raw => /^[A-Za-z0-9_-]{16,128}$/.test(String(raw ?? '').trim()) ? String(raw).trim() : '';
  function searchUrl(query, key, offset) {
    if (!cleanKey(key) || !query.trim() || query.trim().length > 50) throw Error('Проверьте запрос и ключ GIPHY.');
    const url = new URL('https://api.giphy.com/v1/gifs/search');
    url.search = new URLSearchParams({ api_key: cleanKey(key), q: query.trim(), limit: '18',
      offset: String(Math.max(0, Math.min(499, Math.floor(offset) || 0))), rating: 'g' });
    return url.href;
  }
  function parse(payload) {
    const seen = new Set();
    return (Array.isArray(payload?.data) ? payload.data : []).slice(0, 18).flatMap(gif => {
      const images = gif?.images;
      const still = mediaUrl(images?.fixed_width_still?.url);
      const full = mediaUrl(images?.downsized?.url) ?? mediaUrl(images?.fixed_width?.url) ?? mediaUrl(images?.original?.url);
      const preview = mediaUrl(images?.fixed_width?.url) ?? full;
      const key = typeof gif?.id === 'string' ? gif.id : full;
      if (!full || seen.has(key)) return [];
      seen.add(key);
      return [{ still: still ?? preview, preview, full, title: typeof gif.title === 'string' && gif.title.trim() ? gif.title.slice(0, 140) : 'GIF' }];
    });
  }
  const messageUrl = url => {
    const valid = mediaUrl(url);
    if (!valid) throw Error('Некорректный адрес GIF.');
    return valid;
  };
  const api = { mediaUrl, cleanKey, searchUrl, parse, messageUrl };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else editorModules.giphy = api;
})();
