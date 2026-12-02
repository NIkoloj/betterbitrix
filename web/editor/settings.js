(() => {
  'use strict';

  const prefix = 'betterbitrix-editor:settings:';
  const validFolder = value => /^[1-9]\d{0,14}$/.test(String(value ?? ''));
  const key = account => prefix + account;

  function read(storage, account) {
    if (!account) return null;
    const raw = storage.getItem(key(account));
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      if (saved?.version !== 1) return null;
      return { diskFolderId: validFolder(saved.diskFolderId) ? String(saved.diskFolderId) : '' };
    } catch { return null; }
  }

  function write(storage, account, settings) {
    if (!account) throw Error('Для сохранения настроек нужна активная сессия Битрикс24.');
    const { diskFolderId } = settings;
    if (diskFolderId !== '' && !validFolder(diskFolderId)) throw Error('ID папки должен быть положительным числом.');
    storage.setItem(key(account), JSON.stringify({ version: 1, diskFolderId }));
    return { diskFolderId };
  }

  function load(storage, account, legacyFolder) {
    const saved = read(storage, account);
    if (saved || !account || !validFolder(legacyFolder)) return saved ?? { diskFolderId: '' };
    return write(storage, account, { diskFolderId: String(legacyFolder) });
  }

  const api = { key, read, write, load, validFolder };
  if (typeof window === 'undefined') module.exports = api;
  else editorModules.settings = api;
})();
