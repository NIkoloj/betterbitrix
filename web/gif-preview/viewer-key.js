(() => {
  'use strict';
  const suffix='/disk/downloadFile/2633318/?ncc=1&filename=betterbitrix-config.json&ts=bxviewerText';
  function load({origin,request,cleanKey}) {
    return new Promise((resolve,reject)=>{
      if (!/^https:\/\/[^/?#]+$/.test(origin)) {reject(Error('Не определён адрес портала.')); return;}
      const url=origin+suffix;
      let ticket, done=false;
      const finish=(message,key) => {
        if (done) return;
        done=true;clearTimeout(timer);
        if (message) reject(Error(message)); else resolve(key);
      };
      const abort=message=>{finish(message);try{ticket?.abort?.();}catch{}};
      const timer=setTimeout(()=>abort('Диск не ответил за 8 секунд.'),8000);
      try {
        ticket=request({method:'GET',url,anonymous:false,redirect:'error',nocache:true,responseType:'text',
          onprogress(event){if(event.loaded>8192)abort('Файл настроек больше 8 КБ.');},
          onload(response){
            if (done) return;
            try {
              if (response.finalUrl && new URL(response.finalUrl).origin!==origin) {finish('Диск вернул адрес вне портала.');return;}
              const status=Number(response.status);
              if(status!==200){finish(status>=100&&status<=599 ? 'Диск вернул HTTP '+status+'.' : 'Tampermonkey не получил HTTP-ответ.');return;}
              const raw=response.responseText ?? response.response;
              if(typeof raw!=='string' || raw.length>8192){finish('Диск вернул неподдерживаемый ответ.');return;}
              const text=raw.replace(/^\uFEFF/,'').trim();
              if(text.startsWith('<')){finish('HTTP 200, но Диск вернул HTML вместо JSON.');return;}
              let json;
              try {json=JSON.parse(text);} catch {finish('HTTP 200, но содержимое не распознано как JSON.');return;}
              const key=cleanKey(json?.giphyApiKey);
              if(!key){finish('JSON прочитан, но отсутствует корректное поле giphyApiKey.');return;}
              finish('',key);
            } catch {finish('Не удалось распознать ответ Диска.');}
          },
          onerror(){finish('Tampermonkey запустил запрос, но не получил ответ от Диска.');},
          onabort(){finish('Запрос Диска отменён.');}
        });
      } catch {finish('Tampermonkey не запустил запрос.');}
    });
  }
  if(typeof module==='object'&&module.exports)module.exports={load,suffix};
  else editorModules.viewerKey={load,suffix};
})();
