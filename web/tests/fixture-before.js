'use strict';

window.requests = [];
window.BX = {
  message: key => key === 'USER_ID' ? '72' : null,
  rest: {
    callMethod(method, params, callback) {
      requests.push({ method, params });
      callback({ data: () => ({ uploadUrl: '/rest/upload.json?auth=fixture', field: 'file' }) });
    }
  }
};
