// Read the live messenger model without starting it or looking at message bodies.
function readPortableChatModel(page, uid) {
  function read(frame) {
    try {
      if (frame.location.origin !== page.location.origin) return null;
      const core = frame.BX?.Messenger?.v2?.Application?.Core;
      if (Number(core?.getUserId()) !== uid || core.isOnline?.() === false) return null;
      const store = core.getStore();
      const getters = store?.getters;
      const recent = getters?.['recent/getRecentCollection'];
      const chatFor = getters?.['chats/get'];
      const messageFor = getters?.['messages/getById'];
      if (!Array.isArray(recent) || !recent.length || typeof chatFor !== 'function' || typeof messageFor !== 'function') return null;
      const items = new Map();
      for (const item of recent) {
        const dialogId = item?.dialogId;
        if (typeof dialogId !== 'string' || !dialogId || items.has(dialogId)) continue;
        const chat = chatFor(dialogId, true);
        const chatId = Number(chat?.chatId);
        if (!Number.isSafeInteger(chatId) || chatId <= 0 || !Array.isArray(chat.muteList) ||
            !chat.muteList.every(id => Number.isSafeInteger(Number(id)) && Number(id) > 0) ||
            !Number.isSafeInteger(chat.counter) || chat.counter < 0) continue;
        const id = Number(item.messageId);
        const message = Number.isSafeInteger(id) && id > 0 ? messageFor(id) : null;
        const date = Number(new Date(message?.date));
        const author = Number(message?.authorId);
        const incoming = Number(message?.id) === id && Number(message?.chatId) === chatId &&
            Number.isSafeInteger(author) && author > 0 && author !== uid && Number.isFinite(date) && message.isDeleted !== true;
        items.set(dialogId, { id: Number.isSafeInteger(id) && id > 0 ? id : 0, date, incoming,
          muted: chat.muteList.some(id => Number(id) === uid), count: chat.counter });
      }
      return items.size ? { store, items } : null;
    } catch { return null; }
  }
  const main = read(page);
  if (main) return main;
  for (const frame of Array.from(page.document?.querySelectorAll('iframe.side-panel-iframe') || []).slice(0, 12)) {
    const nested = read(frame.contentWindow);
    if (nested) return nested;
  }
  return null;
}

function createPortableUnreadTracker(source) {
  let previous = null, store = null, baseline = 0, change = 0, changedAt = 0;
  return (snapshot, focused, at) => {
    if (!snapshot) { previous = null; store = null; return null; }
    let count = 0, noticed = false;
    if (store !== snapshot.store) previous = null;
    if (!previous) baseline = at;
    for (const [dialog, row] of snapshot.items) {
      if (row.muted) continue;
      count = Math.min(1000000, count + row.count);
      if (!previous || focused || row.count < 1 || !row.incoming || row.date > at + 15000 || row.date < at - 15000) continue;
      const old = previous.get(dialog);
      if (old ? !old.muted && row.id > old.id && row.date >= baseline - 3000 : row.date > baseline) noticed = true;
    }
    previous = snapshot.items;store = snapshot.store;
    if (noticed) { change++;changedAt = at; }
    return { source, count, change, changedAt, observedAt: at };
  };
}

function validPortableChatSignal(signal, at) {
  return signal && typeof signal.source === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(signal.source) &&
    Number.isSafeInteger(signal.count) && signal.count >= 0 && signal.count <= 1000000 &&
    Number.isSafeInteger(signal.change) && signal.change >= 0 &&
    Number.isSafeInteger(signal.changedAt) && signal.changedAt >= 0 && signal.changedAt <= signal.observedAt &&
    Number.isSafeInteger(signal.observedAt) && signal.observedAt <= at + 3000 && signal.observedAt >= at - 12000;
}
