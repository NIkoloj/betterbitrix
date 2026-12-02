(() => {
  'use strict';

  const { core, disk } = editorModules;
  const origin = location.origin;
  const chatMessage = '[data-message-id], [data-im-message-id], [class*="bx-im-message-"], [class*="bx-im-elements-message"], .bx-messenger-message';
  const nativeMedia = '[data-viewer], [class*="bx-im-elements-media-gallery"], [contenteditable="true"]';
  let releaseViewer;

  function imageFile(image, link) {
    const src = image.currentSrc || image.src;
    const source = disk.portalView(src, origin);
    if (!link) return source;

    const file = disk.portalView(link.href, origin);
    if (!file) return null;
    if (source) return source.id === file.id ? file : null;

    // Bitrix can render a cached preview of a Disk image behind the original link.
    return !link.textContent.trim() && core.mediaLine(file.url.href, origin) ? file : null;
  }

  function setAttributes(item, attributes) {
    const previous = Object.entries(attributes).map(([name, value]) => {
      const old = item.getAttribute(name);
      if (value === null) item.removeAttribute(name);
      else item.setAttribute(name, value);
      return [name, old];
    });
    return () => {
      for (const [name, old] of previous) {
        if (item.getAttribute(name) !== attributes[name]) continue;
        if (old === null) item.removeAttribute(name);
        else item.setAttribute(name, old);
      }
    };
  }

  function openViewer(item) {
    try {
      const viewer = window.BX?.UI?.Viewer?.Instance;
      return typeof viewer?.openByNode === 'function' && viewer.openByNode(item) !== false;
    } catch { return false; }
  }

  function handleViewerClick(event, item, link, file) {
    const filename = file.url.searchParams.get('filename') ?? '';
    const restoreViewer = setAttributes(item, {
      'data-viewer': '',
      'data-viewer-type': 'image',
      'data-src': file.url.href,
      'data-title': /^[^<>&"'\u0000-\u001f\u007f]{1,255}$/u.test(filename) ? filename : 'Изображение с Диска'
    });
    const restoreLink = link && setAttributes(link, { href: null, target: null, download: null });
    const timeout = setTimeout(settle, 0);

    function settle() {
      clearTimeout(timeout);
      window.removeEventListener('click', afterNative);
      restoreLink?.();
      // The viewer may still read its item after the click, while it loads the image.
      if (event.defaultPrevented) releaseViewer = restoreViewer;
      else restoreViewer();
    }

    function afterNative(click) {
      if (click !== event) return;
      if (!click.defaultPrevented && openViewer(item)) click.preventDefault();
      settle();
    }

    window.addEventListener('click', afterNative);
  }

  window.addEventListener('click', event => {
    releaseViewer?.();
    releaseViewer = null;
    if (!event.cancelable || event.defaultPrevented || event.button !== 0 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(chatMessage) || target.closest(nativeMedia)) return;
    const link = target.closest('a[href]');
    const image = target.matches('img') ? target : link && !link.textContent.trim() ? link.querySelector('img') : null;
    if (!image || image.closest(nativeMedia)) return;

    const file = imageFile(image, link);
    if (file) handleViewerClick(event, link ?? image, link, file);
  }, true);
})();
