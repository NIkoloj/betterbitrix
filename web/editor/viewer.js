(() => {
  'use strict';

  const { core, disk } = editorModules;
  const origin = location.origin;
  const chatMessage = '[data-message-id], [data-im-message-id], [class*="bx-im-message-"], .bx-messenger-message';
  const nativeMedia = '[data-viewer], [class*="bx-im-elements-media-gallery"], [contenteditable="true"]';

  function imageFile(image, link) {
    const src = image.currentSrc || image.src;
    const source = disk.portalView(src, origin);
    if (!link) return source;

    const file = disk.portalView(link.href, origin);
    if (!file) return null;
    if (source) return source.id === file.id ? file : null;

    // Bitrix can render a cached preview of a Disk image behind the original link.
    const preview = core.safeUrl(src, origin);
    return !link.textContent.trim() && preview && new URL(preview).origin === origin &&
      core.mediaLine(file.url.href, origin) ? file : null;
  }

  function openViewer(file) {
    try {
      const viewer = window.BX?.UI?.Viewer?.Instance;
      if (typeof viewer?.openByNode !== 'function') return false;
      // Use a dedicated node so the chat link keeps its normal navigation and context menu.
      const item = document.createElement('span');
      const filename = file.url.searchParams.get('filename') ?? '';
      item.hidden = true;
      item.dataset.viewer = '';
      item.dataset.viewerType = 'image';
      item.dataset.viewerResized = '';
      item.dataset.src = file.url.href;
      item.dataset.title = /^[^<>&"'\u0000-\u001f\u007f]{1,255}$/u.test(filename) ? filename : 'Изображение с Диска';
      document.body.append(item);
      try { return viewer.openByNode(item) !== false; }
      finally { item.remove(); }
    } catch { return false; }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(chatMessage) || target.closest(nativeMedia)) return;
    const link = target.closest('a[href]');
    const image = target.matches('img') ? target : event.detail === 0 && link === target && !link.textContent.trim()
      ? link.querySelector('img') : null;
    if (!image || image.closest(nativeMedia)) return;

    const file = imageFile(image, link);
    if (file && openViewer(file)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
})();
