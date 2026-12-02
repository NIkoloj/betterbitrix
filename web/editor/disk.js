(() => {
  'use strict';

  const core = typeof window === 'undefined' ? require('./core.js') : editorModules.core;
  const validId = value => /^[1-9]\d{0,14}$/.test(String(value ?? ''));
  const imageMime = /^image\/(?:png|jpe?g|gif|webp|avif|bmp|x-ms-bmp)(?:\s*;|$)/i;
  const binaryMime = /^(?:(?:application|binary)\/octet-stream|application\/(?:x-download|download|force-download))(?:\s*;|$)/i;
  const linkRevision = 2;
  let restClient;

  function loadRest(page) {
    if (page.BX?.rest?.callMethod) return Promise.resolve(page.BX.rest);
    if (!page.BX?.message || !validId(page.BX.message('USER_ID'))) {
      return Promise.reject(Error('Войдите на портал, чтобы загрузить файл на Диск.'));
    }
    restClient ??= new Promise((resolve, reject) => {
      const script = page.document.createElement('script');
      script.src = '/bitrix/js/rest/client/rest.client.js';
      const fail = () => { clearTimeout(timeout); script.remove(); reject(Error()); };
      const timeout = setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timeout);
        if (page.BX?.rest?.callMethod) resolve(page.BX.rest);
        else fail();
      };
      script.onerror = fail;
      page.document.head.append(script);
    }).catch(() => {
      restClient = null;
      throw Error('Штатный клиент Диска в этой версии портала недоступен.');
    });
    return restClient;
  }

  async function sessionRest(page, method, params) {
    const rest = await loadRest(page);
    return new Promise((resolve, reject) => {
      const denied = () => Error('Диск не подтвердил запрос. Проверьте сессию и право записи в папку.');
      const timeout = setTimeout(() => reject(denied()), 15000);
      try {
        rest.callMethod(method, params, response => {
          clearTimeout(timeout);
          try {
            if (!response || (typeof response.error === 'function' ? response.error() : response.error)) throw denied();
            const data = typeof response.data === 'function' ? response.data() : response;
            resolve(data?.result ?? data);
          } catch { reject(denied()); }
        });
      } catch {
        clearTimeout(timeout);
        reject(denied());
      }
    });
  }

  function viewUrl(value, id, origin) {
    const href = core.safeUrl(value, origin);
    if (!href || !validId(id)) return null;
    const url = new URL(href);
    return url.origin === origin && new RegExp(`^/disk/(?:showFile|downloadFile)/${id}/?$`, 'i').test(url.pathname) &&
      ![...url.searchParams.keys()].some(key => /^(?:token|key|password)$/i.test(key)) ? href : null;
  }

  function imageHeader(bytes) {
    const text = new TextDecoder('latin1').decode(bytes);
    return (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
      (bytes[0] === 0x89 && text.slice(1, 8) === 'PNG\r\n\x1a\n') || text.startsWith('GIF87a') || text.startsWith('GIF89a') ||
      (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') ||
      (text.slice(4, 8) === 'ftyp' && /^(?:avif|avis)$/.test(text.slice(8, 12))) ||
      (bytes.length >= 14 && text.startsWith('BM') && bytes.slice(6, 10).every(byte => byte === 0));
  }

  async function checkRange(response) {
    const type = response.headers.get('Content-Type') ?? '';
    const reader = response.body?.getReader();
    try {
      if (!response.ok) return false;
      if (imageMime.test(type)) return true;
      if (!reader || (type && !binaryMime.test(type))) return false;
      const sample = new Uint8Array(16);
      let copied = 0;
      while (copied < sample.length) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value.subarray(0, sample.length - copied);
        sample.set(chunk, copied);
        copied += chunk.length;
      }
      return imageHeader(sample.subarray(0, copied));
    } finally { void reader?.cancel().catch(() => {}); }
  }

  async function resolveView(id, filename, origin, fetch) {
    if (!validId(id)) return null;
    // Both URLs are browser-session endpoints exposed by Disk, separate from tokenized REST downloads.
    for (const action of ['showFile', 'downloadFile']) {
      const url = new URL(`/disk/${action}/${id}/`, origin);
      url.searchParams.set('ncc', '1');
      if (filename) url.searchParams.set('filename', filename);
      const options = { credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(7000) };
      try {
        const head = await fetch(url.href, { ...options, method: 'HEAD' });
        if (head.ok && imageMime.test(head.headers.get('Content-Type') ?? '')) return url.href;
      } catch { /* Some portal configurations disallow HEAD. */ }
      try {
        const response = await fetch(url.href, { ...options, method: 'GET', headers: { Range: 'bytes=0-63' } });
        if (await checkRange(response)) return url.href;
      } catch { /* A login redirect or unreadable response is not a usable inline URL. */ }
    }
    return null;
  }

  async function upload(file, folderId, { origin, call, fetch, beforePost }) {
    if (!validId(folderId)) throw Error('Укажите ID папки Диска с доступом для получателей.');
    if (!core.collectImages({ files: [file] }).images.length) throw Error('Этот файл нельзя загрузить как изображение.');
    const ticket = await call('disk.folder.uploadfile', { id: Number(folderId), generateUniqueName: true });
    let dest;
    try { dest = new URL(ticket?.uploadUrl, origin); } catch { /* Invalid ticket. */ }
    if (!ticket?.uploadUrl || !dest || dest.origin !== origin || dest.username || dest.password ||
        !/^\/rest\/upload(?:\.json)?\/?$/i.test(dest.pathname) || !/^[a-z][a-z\d_]{0,40}$/i.test(ticket.field ?? '')) {
      throw Error('Диск вернул неподдерживаемый адрес загрузки.');
    }

    const body = new FormData();
    body.append(ticket.field, file, file.name);
    const uncertain = () => Object.assign(Error('Диск не подтвердил загрузку. Проверьте папку перед повтором.'), { uncertain: true });
    let response, raw;
    await beforePost?.();
    try {
      response = await fetch(dest.href, {
        method: 'POST', credentials: 'same-origin', redirect: 'error', body,
        referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60000)
      });
      raw = await response.json();
    } catch { throw uncertain(); }
    const result = raw?.result;
    const id = String(result?.ID ?? result?.id ?? '');
    if (!response.ok || raw.error || !validId(id)) throw uncertain();

    // REST download links may carry credentials. Use only a server-returned portal view URL.
    const url = [result.urlShow, result.URL_SHOW, result.urlPreview, result.URL_PREVIEW, result.urlDownload, result.DOWNLOAD_URL]
      .map(value => viewUrl(value, id, origin)).find(Boolean) ?? null;
    return { id, url };
  }

  const api = { upload, resolveView, viewUrl, validId, sessionRest, linkRevision };
  if (typeof window === 'undefined') module.exports = api;
  else editorModules.disk = api;
})();
