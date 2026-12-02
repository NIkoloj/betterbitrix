(() => {
  'use strict';

  const core = typeof window === 'undefined' ? require('./core.js') : editorModules.core;
  const validId = value => /^[1-9]\d{0,14}$/.test(String(value ?? ''));
  const viewPath = /^\/disk\/(?:showFile|downloadFile)\/([1-9]\d{0,14})\/?$/i;
  const viewParams = /^(?:ncc|filename|signature|ts|width|height|exact)$/i;
  const linkRevision = 3;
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

  function portalView(value, origin) {
    const href = core.safeUrl(value, origin);
    if (!href) return null;
    const url = new URL(href);
    const id = viewPath.exec(url.pathname)?.[1];
    return id && url.origin === origin && !url.hash && [...url.searchParams.keys()].every(key => viewParams.test(key))
      ? { url, id } : null;
  }

  function viewUrl(value, id, origin) {
    const file = portalView(value, origin);
    return file?.id === String(id) ? file.url.href : null;
  }

  function fileName(file) {
    const name = file?.NAME;
    return typeof name === 'string' && name.trim() && name.length <= 255 && !/[/\\\u0000-\u001f]/u.test(name) ? name : null;
  }

  function suppliedViews(file, id, origin) {
    return [file?.urlDownload, file?.URL_DOWNLOAD, file?.DOWNLOAD_URL, file?.urlShow, file?.URL_SHOW, file?.urlPreview, file?.URL_PREVIEW]
      .map(value => viewUrl(value, id, origin)).filter(Boolean);
  }

  function viewerViews(id, name, origin) {
    if (!name) return [];
    const query = new URLSearchParams({ ncc: '1', filename: name });
    return ['downloadFile', 'showFile'].map(action => `${origin}/disk/${action}/${id}/?&${query}`);
  }

  function probeImage(page, url) {
    return new Promise(resolve => {
      const image = new page.Image();
      const finish = loaded => {
        clearTimeout(timeout);
        image.onload = image.onerror = null;
        if (!loaded) image.removeAttribute('src');
        resolve(loaded);
      };
      const timeout = setTimeout(() => finish(false), 7000);
      image.onload = () => finish(image.naturalWidth > 0 && image.naturalHeight > 0);
      image.onerror = () => finish(false);
      image.referrerPolicy = 'same-origin';
      image.src = url;
    });
  }

  async function resolveView(id, { origin, uploaded, localName, call, loadImage }) {
    if (!validId(id)) return null;
    const attempted = new Set();
    const firstLoaded = async urls => {
      for (const url of urls) {
        if (attempted.has(url)) continue;
        attempted.add(url);
        if (await loadImage(url)) return url;
      }
      return null;
    };
    const immediate = await firstLoaded([...(uploaded?.urls ?? []), ...viewerViews(id, fileName({ NAME: uploaded?.name }), origin)]);
    if (immediate) return immediate;

    let metadata;
    try { metadata = await call('disk.file.get', { id: Number(id) }); } catch { /* The session may not support the read method. */ }
    if (String(metadata?.ID ?? '') === String(id)) {
      const native = await firstLoaded([...suppliedViews(metadata, id, origin), ...viewerViews(id, fileName(metadata), origin)]);
      if (native) return native;
    }
    return firstLoaded(viewerViews(id, fileName({ NAME: localName }), origin));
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

    return { id, name: fileName(result), urls: suppliedViews(result, id, origin) };
  }

  const api = { upload, resolveView, probeImage, portalView, viewUrl, validId, sessionRest, linkRevision };
  if (typeof window === 'undefined') module.exports = api;
  else editorModules.disk = api;
})();
