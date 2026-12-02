'use strict';

window.requests = [];
const pullHandlers = new Map();
window.receiveChatMessage = params => {
  for (const listener of [...(pullHandlers.get('messageChat') ?? [])]) listener(params);
};
window.BX = {
  message: key => key === 'USER_ID' ? '72' : null,
  PULL: {
    subscribe({ command, callback }) {
      if (!pullHandlers.has(command)) pullHandlers.set(command, new Set());
      const callbacks = pullHandlers.get(command);
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    }
  },
  rest: {
    callMethod(method, params, callback) {
      requests.push({ method, params });
      callback({ data: () => ({ uploadUrl: '/rest/upload.json?auth=fixture', field: 'file' }) });
    }
  }
};
