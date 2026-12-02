(() => {
  'use strict';

  const { core, disk } = editorModules;
  const origin = location.origin;
  const chatMessage = '[data-message-id], [data-im-message-id], [class*="bx-im-message-"], [class*="bx-im-elements-message"], .bx-messenger-message';
  const nativeMedia = '[data-viewer], [class*="bx-im-elements-media-gallery"], [contenteditable="true"]';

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

  function markViewer(item, file) {
    const filename = file.url.searchParams.get('filename') ?? '';
    const attributes = {
      'data-viewer': '',
      'data-viewer-type': 'image',
      'data-viewer-resized': '',
      'data-src': file.url.href,
      'data-title': /^[^<>&"'\u0000-\u001f\u007f]{1,255}$/u.test(filename) ? filename : 'Изображение с Диска'
    };
    const previous = Object.entries(attributes).map(([name, value]) => {
      const old = item.getAttribute(name);
      item.setAttribute(name, value);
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

  document.addEventListener('click', event => {
    if (!event.cancelable || event.defaultPrevented || event.button !== 0 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(chatMessage) || target.closest(nativeMedia)) return;
    const link = target.closest('a[href]');
    const image = target.matches('img') ? target : link && !link.textContent.trim() ? link.querySelector('img') : null;
    if (!image || image.closest(nativeMedia)) return;

    const file = imageFile(image, link);
    if (!file) return;

    // The native click handler can also use this markup on portals without openByNode.
    const item = link ?? image;
    const restore = markViewer(item, file);
    if (openViewer(item)) {
      event.preventDefault();
      event.stopPropagation();
      restore();
    } else {
      setTimeout(restore, 0);
    }
  }, true);
})();
