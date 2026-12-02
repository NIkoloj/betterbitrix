(() => {
  'use strict';

  const core = typeof window === 'undefined' ? require('./core.js') : editorModules.core;
  const validId = value => /^[1-9]\d{0,14}$/.test(String(value ?? ''));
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
    return url.origin === origin && new RegExp(`^/disk/showFile/${id}/?$`, 'i').test(url.pathname) &&
      ![...url.searchParams.keys()].some(key => /^(?:token|key|password)$/i.test(key)) ? href : null;
  }

  async function resolveView(id, filename, origin, fetch) {
    if (!validId(id)) return null;
    // Bitrix documents this browser route separately from the REST download URL.
    const url = new URL(`/disk/showFile/${id}/`, origin);
    url.searchParams.set('ncc', '1');
    if (filename) url.searchParams.set('filename', filename);
    const options = { credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) };
    try {
      let response = await fetch(url.href, { ...options, method: 'HEAD' });
      if (response.status === 405 || response.status === 501 ||
        (response.ok && !response.headers.get('Content-Type'))) {
        response = await fetch(url.href, { ...options, method: 'GET', headers: { Range: 'bytes=0-63' } });
        await response.body?.cancel().catch(() => {});
      }
      return response.ok && /^image\/(?:png|jpe?g|gif|webp|avif|bmp|x-ms-bmp)(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '') ?
        url.href : null;
    } catch { return null; }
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
    const url = [result.urlShow, result.URL_SHOW, result.urlPreview, result.URL_PREVIEW]
      .map(value => viewUrl(value, id, origin)).find(Boolean) ?? null;
    return { id, url };
  }

  const api = { upload, resolveView, viewUrl, validId, sessionRest };
  if (typeof window === 'undefined') module.exports = api;
  else editorModules.disk = api;
})();
