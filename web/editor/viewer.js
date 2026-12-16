(() => {
  'use strict';

  const { core, disk } = editorModules;
  const origin = location.origin;
  const chatMessage = '[data-message-id], [data-im-message-id], [class*="bx-im-message-"], [class*="bx-im-elements-message"], .bx-messenger-message';
  const messageBoundary = '[data-message-id], [data-im-message-id], .bx-im-message-base__wrap, .bx-im-message-base__content, .bx-im-message-base__body, .bx-im-message-default__content, .bx-im-message-default-content__container, .bx-messenger-message';
  const nativeMedia = '[data-viewer], [class*="bx-im-elements-media-gallery"], [contenteditable="true"]';
  let releaseViewer;
  let gallerySequence = 0;

  function messageFor(node) {
    // Prefer the actual message wrapper over inner body/text blocks. The latter
    // also cover older markup without a message wrapper.
    return node.closest('[data-message-id], [data-im-message-id], .bx-im-message-base__wrap, .bx-messenger-message') ??
      node.closest(messageBoundary);
  }

  function viewerAttributes(file, group) {
    const filename = file.url.searchParams.get('filename') ?? '';
    return {
      'data-viewer': '',
      'data-viewer-type': 'image',
      'data-src': file.url.href,
      'data-title': /^[^<>&"'\u0000-\u001f\u007f]{1,255}$/u.test(filename) ? filename : 'Изображение с Диска',
      ...(group ? { 'data-viewer-group-by': group } : {})
    };
  }

  function galleryFor(image, item, file) {
    const message = messageFor(image);
    const entries = new Map();
    if (message) {
      for (const candidate of message.querySelectorAll('img')) {
        if (candidate.closest(nativeMedia) || messageFor(candidate) !== message) continue;
        const link = candidate.closest('a[href]');
        const node = link ?? candidate;
        if (entries.has(node)) continue;
        const source = node === item ? file : imageFile(candidate, link);
        if (source) entries.set(node, source);
      }
    }
    if (!entries.has(item)) return new Map([[item, file]]);
    return entries;
  }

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

  function handleViewerClick(event, image, item, link, file) {
    const entries = galleryFor(image, item, file);
    const group = entries.size > 1 ? 'betterbitrix-inline-gallery-' + (++gallerySequence) : null;
    const cleanup = Array.from(entries, ([node, source]) => setAttributes(node, viewerAttributes(source, group)));
    const restoreViewer = () => cleanup.forEach(restore => restore());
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
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(chatMessage)) return;
    // Keep the active group intact when clicking the viewer's navigation controls.
    releaseViewer?.();
    releaseViewer = null;
    if (!event.cancelable || event.defaultPrevented || event.button !== 0 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (target.closest(nativeMedia)) return;
    const link = target.closest('a[href]');
    const image = target.matches('img') ? target : link && !link.textContent.trim() ? link.querySelector('img') : null;
    if (!image || image.closest(nativeMedia)) return;

    const file = imageFile(image, link);
    if (file) handleViewerClick(event, image, link ?? image, link, file);
  }, true);
})();
