// ==UserScript==
// @name         BetterBitrix
// @namespace    local.bitrix-eight-hours
// @version      2.9.2
// @description  Рабочий таймер, созвоны, GIF и визуальный редактор сообщений Bitrix.
// @homepageURL  https://nikoloj.github.io/betterbitrix/
// @supportURL   https://github.com/NIkoloj/betterbitrix/issues
// @updateURL    https://nikoloj.github.io/betterbitrix/BetterBitrix.meta.js
// @downloadURL  https://nikoloj.github.io/betterbitrix/BetterBitrix.user.js
// @match        https://b24.entgld.com/*
// @run-at       document-start
// @sandbox      raw
// @connect      api.klipy.com
// @connect      self
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// ==/UserScript==

((pageWindow) => {
  const {document,location,navigator,XMLHttpRequest,MutationObserver,Event,CustomEvent,InputEvent,KeyboardEvent,MouseEvent,PointerEvent,ClipboardEvent,ClipboardItem,DataTransfer,DOMParser,HTMLElement,HTMLDialogElement,HTMLTextAreaElement,CSSStyleSheet,Element,Node,Image,File,FileReader,Blob,AbortController,URL,URLSearchParams,FormData,crypto,indexedDB,IDBKeyRange,localStorage,sessionStorage}=pageWindow;
  const window=pageWindow;
  const fetch=(...args)=>window.fetch(...args);
  const getComputedStyle=window.getComputedStyle.bind(window), requestAnimationFrame=window.requestAnimationFrame.bind(window), cancelAnimationFrame=window.cancelAnimationFrame.bind(window);

(() => {
  'use strict';
  const MARKER = 'Работа над проектом';
  const PREFIX = 'b24-eight-hours-v1:';
  const ORIGIN = 'https://b24.entgld.com';
  const clone = value => JSON.parse(JSON.stringify(value));
  const positive = value => /^(?:[1-9]\d*)$/.test(String(value)) && Number.isSafeInteger(Number(value));
  const day = (date = new Date(), timeZone = 'Europe/Moscow') => new Intl.DateTimeFormat('sv-SE', {timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  function isValidTimeZone(value) {
    if(typeof value!=='string' || !value) return false;
    try { new Intl.DateTimeFormat('en',{timeZone:value}).format(); return true; } catch { return false; }
  }
  const token = kind => ({__b24hToken: kind});
  const kind = key => String(key).replace(/[^a-z0-9]/gi, '').toLowerCase();
  function walk(value, visitor, path = []) {
    if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) walk(value[key], visitor, [...path, key]);
    } else visitor(value, path);
  }
  function get(object, path) { return path.reduce((value, key) => value?.[key], object); }
  function set(object, path, value) {
    const parent = get(object, path.slice(0,-1));
    parent[path.at(-1)] = value;
  }
  function decodeValue(value) {
    if (typeof value !== 'string') return value;
    if (/^\s*[\[{]/.test(value)) {
      try { return {__b24hJson: JSON.parse(value)}; } catch { /* plain text */ }
    }
    return value;
  }
  function decodeBody(body, contentType = '') {
    if (typeof body === 'string' && body.length > 150000) throw Error('Слишком большой запрос.');
    if (typeof body === 'string' && /^\s*\{/.test(body)) return {encoding:'json', tree:JSON.parse(body)};
    let pairs;
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      pairs = [...body.entries()];
      if (pairs.some(([,value]) => typeof value !== 'string')) throw Error('Запрос с файлами не поддерживается.');
    } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) pairs = [...body.entries()];
    else if (typeof body === 'string' && (body.includes('=') || /urlencoded/.test(contentType))) pairs = [...new URLSearchParams(body).entries()];
    else throw Error('Неизвестный формат запроса.');
    // Ordered entries preserve duplicate form keys and PHP bracket notation.
    return {encoding: body instanceof FormData ? 'form' : 'urlencoded', tree:pairs.map(([key,value]) => ({key, value:decodeValue(value)}))};
  }
  function leafKey(tree, path) {
    // Flattened forms use the original field name; nested JSON uses its own key.
    if (path.length === 2 && path[1] === 'value' && Array.isArray(tree)) return tree[path[0]].key;
    return path.at(-1);
  }
  function receipt(json) {
    if (!json || typeof json !== 'object') return null;
    const failed = [];
    walk(json, (value, path) => {
      const key = kind(path.at(-1));
      if ((key === 'error' || key === 'errors') && value && value !== '0') failed.push(value);
      if ((key === 'status' || key === 'success') && (value === 'error' || value === false)) failed.push(value);
    });
    // Arrays/objects of errors need a separate check (walk only visits leaves).
    function errors(value) {
      if (!value || typeof value !== 'object') return false;
      return Object.entries(value).some(([key,v]) =>
        (/^errors?$/i.test(key) && Boolean(v) && (typeof v !== 'object' || Object.keys(v).length > 0)) || errors(v));
    }
    if (failed.length || errors(json)) return null;
    const paths = [['result'],['data'],['data','id'],['data','ID'],['data','elapsedTime','id'],['data','elapsedItem','id'],['result','id']];
    for (const path of paths) if (positive(get(json,path))) return {path, id:Number(get(json,path))};
    // Native Tasks dispatcher: one command only, result must be an entry ID.
    for (const root of ['result','data','DATA','RESULT']) {
      const list = json[root];
      if (Array.isArray(list) && list.length === 1) {
        for (const key of ['result','RESULT','data','DATA']) {
          const value = list[0]?.[key];
          if (positive(value)) return {path:[root,'0',key],id:Number(value)};
          if (positive(value?.ID)) return {path:[root,'0',key,'ID'],id:Number(value.ID)};
          if (positive(value?.id)) return {path:[root,'0',key,'id'],id:Number(value.id)};
        }
      }
    }
    return null;
  }
  function definiteError(json) {
    // Only a structured rejection; network failures and HTTP 500 remain uncertain.
    if (!json || typeof json !== 'object') return false;
    let rejected=false;
    const scan=(value,key='')=>{
      const normalized=kind(key);
      if ((normalized === 'status' && String(value).toLowerCase() === 'error') ||
          (normalized === 'success' && value === false) ||
          (/^errors?(?:description|message)?$/.test(normalized) && Boolean(value) &&
            (typeof value !== 'object' || Object.keys(value).length > 0))) rejected=true;
      if(value && typeof value === 'object') for(const [childKey,child] of Object.entries(value)) scan(child,childKey);
    };
    scan(json);
    return rejected && !receipt(json);
  }
  const structuredSuccess=(status,json)=>status >= 200 && status < 300 && json && typeof json === 'object' && Object.keys(json).length > 0 && !definiteError(json);
  function compile(raw, arm, userId) {
    const url = new URL(raw.url, ORIGIN);
    if (url.origin !== ORIGIN || !/^\/(?:bitrix\/|company\/|workgroups\/)/.test(url.pathname) || url.username || url.password) throw Error('Не штатный адрес Bitrix.');
    if (raw.method !== 'POST') throw Error('Поддерживаются только POST-запросы.');
    const parsed = decodeBody(raw.body, raw.contentType);
    const tree = parsed.tree;
    if (!JSON.stringify(tree).includes(MARKER)) return null;
    // Never learn a combined batch that could also post a comment/change a task.
    let actionCount = 0;
    let operation = url.searchParams.get('action') || '';
    walk(tree, (value,path) => {
      const key = kind(leafKey(tree,path));
      if (['action','method','command'].includes(key) && typeof value === 'string') { actionCount++; operation += ' ' + value; }
    });
    if (actionCount > 1) throw Error('Bitrix объединил несколько действий. Такой запрос не повторяется.');
    const allowed = /(?:task\.elapseditem\.add|tasks\.(?:task\.)?(?:elapsedtime|elapseditem|time(?:spent)?)\.add|addelapsed(?:time|item))/i;
    if (!allowed.test(operation)) throw Error('Не распознан отдельный метод добавления трудозатрат.');
    let tasks=0, comments=0, times=0, csrf=raw.csrfHeader ? 1 : 0;
    const fields=[];
    walk(tree, (value,path) => fields.push({value,path,key:kind(leafKey(tree,path))}));
    for (const {value,path,key} of fields) {
      if (['auth','authorization','accesstoken','refreshtoken','password','webhook','token'].includes(key)) throw Error('Запрос содержит постоянный ключ доступа и не будет сохранён.');
      if (key === 'key' && path.length === 2 && Array.isArray(tree)) continue;
      if (key === 'sessid' || key === 'csrftoken' || key === 'bxcsrf') { set(tree,path,token('csrf')); csrf++; continue; }
      if (['taskid','task','itemid'].includes(key) || /(?:taskid|task)\d*$/.test(key)) {
        if (String(value) !== String(arm.taskId)) throw Error('ID задачи не совпадает с задачей настройки.');
        set(tree,path,token(typeof value === 'number' ? 'taskNumber' : 'task')); tasks++; continue;
      }
      // Legacy dispatcher positional argument 0: [taskId, {SECONDS, COMMENT_TEXT}].
      if (path.at(-1) === '0' && Array.isArray(get(tree,path.slice(0,-1))) &&
          /(?:args|arguments|parameters|params)/i.test(path.slice(0,-1).join('.')) && String(value) === String(arm.taskId)) {
        set(tree,path,token(typeof value === 'number' ? 'taskNumber' : 'task')); tasks++; continue;
      }
      if (['seconds','minutes','hours'].includes(key) || /(?:seconds|minutes|hours)$/.test(key)) continue;
      if (['userid','authorid'].includes(key) && positive(value) && Number(value) !== Number(userId)) throw Error('Запись предназначена другому пользователю.');
      if (typeof value === 'string' && value.includes(MARKER)) {
        if (!/comment|description/.test(key)) throw Error('Метка находится не в комментарии к времени.');
        set(tree,path,token('comment')); comments++; continue;
      }
      if (/^(?:createddate|date|datestart|datestop|dateend|startdate|enddate)$/.test(key) && value) {
        // Only an explicit record date, never stale start/stop ranges.
        if (key !== 'createddate' && key !== 'date') throw Error('Запрос содержит интервал дат. Эта форма пока не поддерживается.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) && !/^\d{2}\.\d{2}\.\d{4}$/.test(value)) throw Error('Неизвестный формат даты записи.');
        const capturedDate=value.includes('.') ? value.split('.').reverse().join('-') : value;
        if(arm.date && capturedDate!==arm.date) throw Error('Для настройки нужна сегодняшняя дата записи.');
        set(tree,path,token(value.includes('.') ? 'dateRU' : 'date'));
      }
    }
    const timeFields=fields.filter(({key})=>['seconds','minutes','hours'].includes(key) || /(?:seconds|minutes|hours)$/.test(key));
    const seconds=timeFields.find(({key,value})=>key.endsWith('seconds') && Number(value)===28800);
    const totalMinutes=timeFields.find(({key,value})=>key.endsWith('minutes') && Number(value)===480);
    const hours=timeFields.find(({key,value})=>key.endsWith('hours') && Number(value)===8);
    if(seconds) { set(tree,seconds.path,token('elapsedSeconds')); times=1; }
    else if(totalMinutes) { set(tree,totalMinutes.path,token('elapsedMinutes')); times=1; }
    else if(hours) {
      set(tree,hours.path,token('elapsedHourPart'));
      const minutePart=timeFields.find(({key,value})=>key.endsWith('minutes') && Number(value)===0);
      if(minutePart) set(tree,minutePart.path,token('elapsedMinutePart'));
      times=1;
    }
    if(!times && timeFields.length) throw Error('Для настройки нужно сохранить ровно 8 часов (0 минут).');
    for (const [key,value] of [...url.searchParams]) {
      if (/^(sessid|csrf_token)$/i.test(key)) { url.searchParams.set(key,'__B24H_CSRF__'); csrf++; }
      if (/^(auth|token|access_token)$/i.test(key)) throw Error('Адрес содержит ключ доступа.');
      if (/^(taskId|task_id|TASKID)$/i.test(key)) {
        if (String(value) !== String(arm.taskId)) throw Error('В адресе другая задача.');
        url.searchParams.set(key,'__B24H_TASK__'); tasks++;
      }
    }
    if (tasks < 1 || times < 1 || comments !== 1) throw Error('Не удалось однозначно выделить задачу, 8 часов и комментарий.');
    if (!csrf) throw Error('В запросе не найден штатный sessid. Повтор без проверки сессии запрещён.');
    const taskPath=url.pathname.match(/\/tasks\/task\/view\/(\d+)(?:\/|$)/);
    if (taskPath) {
      if (taskPath[1] !== String(arm.taskId)) throw Error('В адресе запроса другая задача.');
      url.pathname=url.pathname.replace(`/task/view/${arm.taskId}`, '/task/view/__B24H_TASK__');
    }
    return {version:2,userId:Number(userId),encoding:parsed.encoding,tree,url:url.pathname+url.search,operation:operation.trim(),csrfHeader:!!raw.csrfHeader,receiptPath:null};
  }
  function render(profile, taskId, sessid, date = day(), elapsedSeconds = 28800) {
    if (!positive(taskId) || !sessid) throw Error('Нет задачи или активной сессии.');
    if (!positive(elapsedSeconds)) throw Error('Нет отработанного времени.');
    const roundedSeconds=Math.max(1,Math.round(Number(elapsedSeconds)));
    const roundedMinutes=Math.max(1,Math.round(roundedSeconds/60));
    function expand(value) {
      if (value && typeof value === 'object') {
        if (value.__b24hToken) {
          const types = {
            csrf:sessid, task:String(taskId),taskNumber:Number(taskId),comment:MARKER,date,dateRU:date.split('-').reverse().join('.'),
            elapsedSeconds:roundedSeconds,
            elapsedMinutes:roundedMinutes,
            elapsedHourPart:Math.floor(roundedMinutes/60),
            elapsedMinutePart:roundedMinutes%60
          };
          if (!(value.__b24hToken in types)) throw Error('Неизвестное поле профиля.');
          return types[value.__b24hToken];
        }
        if (Object.keys(value).length === 1 && value.__b24hJson) return JSON.stringify(expand(value.__b24hJson));
        if (Array.isArray(value)) return value.map(expand);
        return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,expand(v)]));
      }
      return value;
    }
    const tree=expand(clone(profile.tree));
    let body;
    if (profile.encoding === 'json') body=JSON.stringify(tree);
    else {
      body=profile.encoding === 'form' ? new FormData() : new URLSearchParams();
      for (const entry of tree) body.append(entry.key,String(entry.value));
    }
    const url=profile.url.replaceAll('__B24H_CSRF__',encodeURIComponent(sessid)).replaceAll('__B24H_TASK__',String(taskId));
    return {url,body};
  }
  function migrateProfile(profile) {
    if(!profile || profile.version===2) return profile;
    if(profile.version!==1 || !profile.tree) return null;
    const next=clone(profile), fields=[];
    walk(next.tree,(value,path)=>fields.push({value,path,key:kind(leafKey(next.tree,path))}));
    const timeFields=fields.filter(({key})=>['seconds','minutes','hours'].includes(key) || /(?:seconds|minutes|hours)$/.test(key));
    const seconds=timeFields.find(({key,value})=>key.endsWith('seconds') && Number(value)===28800);
    const totalMinutes=timeFields.find(({key,value})=>key.endsWith('minutes') && Number(value)===480);
    const hours=timeFields.find(({key,value})=>key.endsWith('hours') && Number(value)===8);
    if(seconds) set(next.tree,seconds.path,token('elapsedSeconds'));
    else if(totalMinutes) set(next.tree,totalMinutes.path,token('elapsedMinutes'));
    else if(hours) {
      set(next.tree,hours.path,token('elapsedHourPart'));
      const minutePart=timeFields.find(({key,value})=>key.endsWith('minutes') && Number(value)===0);
      if(minutePart) set(next.tree,minutePart.path,token('elapsedMinutePart'));
    } else return null;
    next.version=2;
    return next;
  }
  function decodeLinkEntities(value) {
    const named={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:'\u00a0',colon:':',sol:'/'};
    return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp|colon|sol);/gi,(entity,name)=>{
      if(name[0]!=='#') return named[name.toLowerCase()];
      const code=name[1].toLowerCase()==='x' ? parseInt(name.slice(2),16) : Number(name.slice(1));
      return code>0 && code<=0x10ffff && !(code>=0xd800 && code<=0xdfff) ? String.fromCodePoint(code) : entity;
    });
  }
  function callUrlInfo(value,depth=0) {
    if(typeof value!=='string') return null;
    const decoded=decodeLinkEntities(value);
    let url; try { url=new URL(decoded); } catch { return null; }
    if(url.protocol!=='https:' || url.username || url.password) return null;
    const host=url.hostname.toLowerCase();
    if(host==='zoom.us' || host.endsWith('.zoom.us')) return {url:url.href,provider:'Zoom'};
    if(host==='teams.microsoft.com' || host==='teams.live.com' || host==='teams.cloud.microsoft') return {url:url.href,provider:'Teams'};
    if(depth<3 && host.endsWith('.safelinks.protection.outlook.com')) {
      const targets=url.searchParams.getAll('url');
      const destination=targets.length===1 && callUrlInfo(targets[0],depth+1);
      // Keep the protected URL for opening; do not bypass Outlook's click-time check.
      if(destination) return {url:url.href,provider:destination.provider};
    }
    return null;
  }
  const safeCallUrl=value=>callUrlInfo(value)?.url || null;
  function callLinks(value) {
    const strings=[];
    const collect=item=>{
      if(typeof item==='string') strings.push(item);
      else if(Array.isArray(item)) item.forEach(collect);
      else if(item && typeof item==='object') Object.values(item).forEach(collect);
    };
    collect(value);
    const links=new Set();
    const add=value=>{ const safe=safeCallUrl(value.trim()); if(safe) links.add(safe); };
    for(const source of strings) {
      // Read hyperlink targets instead of their visible labels. Bitrix may return
      // HTML, escaped HTML or BBCode in either description field.
      const text=decodeLinkEntities(source)
        .replace(/<a\b((?:"[^"]*"|'[^']*'|[^'">])*)>[\s\S]*?<\/a\s*>/gi,(_,attributes)=>{
          const href=[...attributes.matchAll(/(?:^|\s)([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+))/g)]
            .find(attribute=>attribute[1].toLowerCase()==='href');
          if(href) add(href[2] ?? href[3] ?? href[4]);
          return ' ';
        })
        .replace(/\[url(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]([\s\S]*?)\[\/url\]/gi,(_,doubleQuoted,singleQuoted,unquoted,label)=>{
          add(doubleQuoted ?? singleQuoted ?? unquoted ?? label);
          return ' ';
        });
      for(const match of text.matchAll(/https:\/\/[^\s<>"'\[\]]+/gi)) {
        const candidate=match[0].replace(/[),.;\]}]+$/,'');
        add(candidate);
      }
    }
    return [...links];
  }
  function calendarClockInfo(value) {
    const text=String(value || '').trim();
    const match=text.match(/(?:^|[T\s])(\d{1,2}:\d{2})(?::\d{2})?\s*([ap]m)?/i) || text.match(/(\d{1,2}:\d{2})(?::\d{2})?\s*([ap]m)?/i);
    if(!match) return null;
    const [hourText,minuteText]=match[1].split(':');
    let hour=Number(hourText), minute=Number(minuteText);
    const period=match[2]?.toUpperCase() || '';
    if(period==='AM' && hour===12) hour=0;
    if(period==='PM' && hour<12) hour+=12;
    if(hour<0 || hour>23 || minute<0 || minute>59) return null;
    return {label:`${match[1]}${period ? ` ${period}` : ''}`,minutes:hour*60+minute};
  }
  const calendarClock=value=>calendarClockInfo(value)?.label || '';
  function calendarEventMinutes(event) {
    if(String(event?.DT_SKIP_TIME).toUpperCase()==='Y') return -1;
    return (calendarClockInfo(event?.DATE_FROM) || calendarClockInfo(event?.DATE_FROM_FORMATTED))?.minutes ?? 1440;
  }
  function calendarEventTime(event) {
    if(String(event?.DT_SKIP_TIME).toUpperCase()==='Y') return 'Весь день';
    const from=calendarClock(event?.DATE_FROM) || calendarClock(event?.DATE_FROM_FORMATTED);
    const to=calendarClock(event?.DATE_TO) || calendarClock(event?.DATE_TO_FORMATTED);
    if(!from) return 'Время не указано';
    return to && to!==from ? `${from}–${to}` : from;
  }
  function calendarContext(settings={},now=new Date()) {
    const zone=[settings?.timezoneName,settings?.TIMEZONE_NAME,settings?.timezoneDefaultName,settings?.TIMEZONE_DEFAULT_NAME].find(isValidTimeZone) || '';
    const offsetValue=settings?.timezoneOffsetUTC ?? settings?.TIMEZONE_OFFSET_UTC;
    const offsetSeconds=offsetValue==='' || offsetValue==null ? null : Number(offsetValue);
    if(zone) return {date:day(now,zone),zone,offsetSeconds:Number.isFinite(offsetSeconds) ? offsetSeconds : null};
    if(Number.isFinite(offsetSeconds)) return {date:new Date(now.getTime()+offsetSeconds*1000).toISOString().slice(0,10),zone:'',offsetSeconds};
    throw Error('Bitrix не вернул часовой пояс календаря.');
  }
  function calendarEventOnDay(event,expectedDate,context) {
    // Expanded occurrences can retain the series master's UTC timestamp.
    // DATE_FROM is the occurrence date returned for the requested range.
    const recurring=!!event?.RRULE?.FREQ || (typeof event?.RRULE==='string' && !!event.RRULE) || !!event?.ORIGINAL_DATE_FROM || positive(event?.RECURRENCE_ID);
    if(recurring && (event?.DATE_FROM || event?.DATE_FROM_FORMATTED)) return calendarDateMatches(event,expectedDate);
    const rawTimestamp=Number(event?.DATE_FROM_TS_UTC);
    if(Number.isFinite(rawTimestamp) && rawTimestamp>0) {
      const timestamp=rawTimestamp>1e12 ? rawTimestamp : rawTimestamp*1000;
      const instant=new Date(timestamp);
      if(context?.zone && isValidTimeZone(context.zone)) return day(instant,context.zone)===expectedDate;
      if(Number.isFinite(context?.offsetSeconds)) return new Date(timestamp+context.offsetSeconds*1000).toISOString().slice(0,10)===expectedDate;
    }
    return calendarDateMatches(event,expectedDate);
  }
  function calendarDateMatches(event,expectedDate) {
    // Bitrix also supplies strings such as "Mon Oct 19 2026 10:00:00".
    const raw=String(event?.DATE_FROM || event?.DATE_FROM_FORMATTED || '');
    const text=String(event?.DATE_FROM_FORMATTED || raw);
    if(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(text)) {
      const parsed=new Date(text);
      if(Number.isFinite(parsed.getTime())) return `${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`===expectedDate;
    }
    let parts=raw.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:\D|$)/);
    if(parts) return `${parts[1]}-${parts[2].padStart(2,'0')}-${parts[3].padStart(2,'0')}`===expectedDate;
    parts=raw.match(/^(\d{1,2})([-./])(\d{1,2})\2(\d{4})(?:\D|$)/);
    if(!parts) return false;
    // Slash dates in REST use month/day/year; dot dates use day.month.year.
    const monthFirst=parts[2]==='/' && Number(parts[1])<=12;
    const month=monthFirst ? parts[1] : parts[3],date=monthFirst ? parts[3] : parts[1];
    return `${parts[4]}-${month.padStart(2,'0')}-${date.padStart(2,'0')}`===expectedDate;
  }
  const Core={compile,render,migrateProfile,decodeBody,receipt,definiteError,day,positive,get,safeCallUrl,callLinks,calendarClock,calendarEventMinutes,calendarEventTime,calendarContext,calendarEventOnDay,MARKER};
  if (typeof module !== 'undefined' && module.exports && typeof window === 'undefined') { module.exports=Core; return; }
  if (location.origin !== ORIGIN || window.__b24EightHoursInstalled) return;
  window.__b24EightHoursInstalled=true;
  const originalFetch=window.fetch.bind(window);
  const read=key=>{ try { return JSON.parse(localStorage.getItem(PREFIX+key)); } catch { return null; } };
  const write=(key,value)=>{ localStorage.setItem(PREFIX+key,JSON.stringify(value)); refresh(); };
  const remove=key=>{ localStorage.removeItem(PREFIX+key); refresh(); };
  let ui=null, busy=false, taskCache=[], message='', lastIdentity=null;
  let meetingsState={key:'',status:'idle',items:[],error:''};
  let meetingsCheckedAt=0;
  let meetingsContext=null;
  function identity() {
    try {
      const id=window.BX?.message?.('USER_ID');
      if (positive(id)) { lastIdentity=Number(id); return lastIdentity; }
      if (window.top !== window && positive(window.top.BX?.message?.('USER_ID'))) return Number(window.top.BX.message('USER_ID'));
    } catch { /* no same-origin top */ }
    return null; // URL user ID is not proof of the logged-in identity.
  }
  const keyFor=(name,uid=identity())=>`${uid}:${name}`;
  const showAllMeetings=(uid=identity())=>!!uid && read(keyFor('showAllMeetings',uid))===true;
  function validTimeZone(value) {
    return isValidTimeZone(value);
  }
  const browserTimeZone=()=>{
    const value=Intl.DateTimeFormat().resolvedOptions().timeZone;
    return validTimeZone(value) ? value : 'UTC';
  };
  function timeZoneFor(uid=identity()) {
    const saved=uid && read(keyFor('timeZone',uid));
    return saved && saved!=='auto' && validTimeZone(saved) ? saved : browserTimeZone();
  }
  const workDay=(date=new Date(),uid=identity())=>day(date,timeZoneFor(uid));
  let restLoader=null;
  async function ensureRestClient() {
    if(window.BX?.rest?.callMethod) return;
    if(!restLoader) restLoader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='/bitrix/js/rest/client/rest.client.js'; script.async=true;
      script.onload=()=>window.BX?.rest?.callMethod ? resolve() : reject(Error('REST-клиент Bitrix не запустился.'));
      script.onerror=()=>reject(Error('REST-клиент календаря недоступен.'));
      (document.head || document.documentElement).appendChild(script);
    });
    await restLoader;
  }
  async function callBitrix(method,params) {
    await ensureRestClient();
    return new Promise((resolve,reject)=>{
      let settled=false;
      const timeout=setTimeout(()=>{if(!settled){settled=true;reject(Error('Календарь Bitrix не ответил вовремя.'));}},15000);
      const done=result=>{
        if(settled) return; settled=true; clearTimeout(timeout);
        try {
          const error=typeof result?.error==='function' ? result.error() : result?.error;
          if(error) throw Error(typeof result?.error_description==='function' ? result.error_description() : result?.error_description || String(error));
          const data=typeof result?.data==='function' ? result.data() : result;
          resolve(data?.result ?? data);
        } catch(problem) { reject(problem); }
      };
      try { window.BX.rest.callMethod(method,params,done); } catch(problem) { clearTimeout(timeout);settled=true;reject(problem); }
    });
  }
  function renderMeetings() {
    if(!ui) return;
    ui.meetingsList.replaceChildren();
    ui.meetingsStatus.hidden=false;
    if(meetingsState.status==='loading') { ui.meetingsStatus.textContent='Загружаю календарь…'; return; }
    if(meetingsState.status==='error') { ui.meetingsStatus.textContent=meetingsState.error; return; }
    const showAll=showAllMeetings(),items=meetingsState.items.filter(meeting=>meeting.url || showAll);
    if(!items.length) { ui.meetingsStatus.textContent=showAll ? 'На сегодня нет событий в календаре.' : 'На сегодня нет событий со ссылкой Zoom или Teams в описании.'; return; }
    ui.meetingsStatus.hidden=true;
    for(const meeting of items) {
      const button=document.createElement('button'); button.className='meeting-item'; button.type='button';
      const top=document.createElement('span'); top.className='meeting-top';
      const time=document.createElement('span'); time.className='meeting-time'; time.textContent=meeting.time;
      const provider=document.createElement('span'); provider.className='meeting-provider'; provider.textContent=meeting.provider;
      const name=document.createElement('span'); name.className='meeting-name'; name.textContent=meeting.name;
      top.append(time,provider); button.append(top,name);
      button.disabled=!meeting.url;
      button.title=meeting.url ? 'Открыть созвон' : 'В описании нет ссылки Zoom или Teams';
      if(meeting.url) button.onclick=()=>window.open(meeting.url,'_blank','noopener');
      ui.meetingsList.append(button);
    }
  }
  async function loadMeetings(force=false) {
    const uid=identity(); if(!uid) return;
    if(meetingsState.status==='loading') return;
    const previous=meetingsState;
    meetingsState={key:`${uid}:loading`,status:'loading',items:[],error:''}; renderMeetings();
    try {
      const settings=await callBitrix('calendar.user.settings.get',{});
      const context=calendarContext(settings,new Date());
      meetingsContext=context;
      const date=context.date, key=`${uid}:${date}:${context.zone || `UTC${context.offsetSeconds}`}`;
      if(!force && previous.key===key && previous.status==='ready' && Date.now()-meetingsCheckedAt<300000) { meetingsState=previous;renderMeetings();return; }
      const data=await callBitrix('calendar.event.get',{type:'user',ownerId:uid,from:date,to:date});
      const events=Array.isArray(data) ? data : Array.isArray(data?.events) ? data.events : [];
      const items=[];
      for(const event of events) {
        if(String(event?.MEETING_STATUS).toUpperCase()==='N' || String(event?.DELETED).toUpperCase()==='Y') continue;
        if(!calendarEventOnDay(event,date,context)) continue;
        const url=callLinks([event?.DESCRIPTION,event?.['~DESCRIPTION'],event?.LOCATION,event?.['~LOCATION']])[0] || null;
        const start=calendarEventMinutes(event);
        items.push({name:String(event?.NAME || 'Созвон'),time:calendarEventTime(event),provider:callUrlInfo(url)?.provider || 'Без ссылки',url,start});
      }
      items.sort((a,b)=>a.start-b.start || a.name.localeCompare(b.name,'ru'));
      if(identity()!==uid) { meetingsState={key:'',status:'idle',items:[],error:''};return; }
      meetingsCheckedAt=Date.now();
      meetingsState={key,status:'ready',items,error:''}; renderMeetings();
    } catch(problem) {
      meetingsCheckedAt=Date.now();
      meetingsState={key:meetingsState.key,status:'error',items:[],error:`Не удалось загрузить календарь: ${problem?.message || problem}`}; renderMeetings();
    }
  }
  const journal=(uid=identity())=>read(keyFor('journal',uid)) || {};
  function profileFor(uid=identity()) {
    if(!uid) return null;
    const stored=read(keyFor('profile',uid));
    if(stored?.version===2) return stored;
    const migrated=migrateProfile(stored);
    if(migrated) localStorage.setItem(PREFIX+keyFor('profile',uid),JSON.stringify(migrated));
    return migrated;
  }
  function pending(uid=identity()) { return Object.entries(journal(uid)).find(([,r])=>r.status==='pending'); }
  function note(text) { message=text; refresh(); }
  function mark(uid,date,record) {
    const records=journal(uid);
    records[date]=record;
    // Keep all unresolved operations; limit completed history only.
    for (const [old,r] of Object.entries(records)) if (r.status!=='pending' && old < workDay(new Date(Date.now()-90*86400000),uid)) delete records[old];
    write(keyFor('journal',uid),records);
  }
  function currentTask() {
    const contexts=[{path:location.pathname,doc:document}];
    try {
      for(const frame of [...document.querySelectorAll('iframe')].reverse()) {
        if(frame.getBoundingClientRect().height>0 && frame.contentDocument) contexts.push({path:frame.contentWindow.location.pathname,doc:frame.contentDocument});
      }
    } catch { /* cross-origin frames are not inspected */ }
    for(const context of contexts) {
      const id=context.path.match(/\/tasks\/task\/view\/(\d+)(?:\/|$)/)?.[1];
      if(!positive(id)) continue;
      const title=(context.doc.querySelector('.task-detail-title, .tasks-task-title, #pagetitle, h1')?.textContent || `Задача #${id}`).trim();
      return {id:Number(id),title:title.slice(0,180)};
    }
    return null;
  }
  function taskLinks(doc) {
    const results=new Map();
    for (const link of doc.querySelectorAll('a[href*="/tasks/task/view/"]')) {
      const match=link.getAttribute('href').match(/\/tasks\/task\/view\/(\d+)(?:\/|$|\?)/);
      const title=link.textContent.replace(/\s+/g,' ').trim();
      if (match && positive(match[1]) && title && !/^\d+$/.test(title)) results.set(Number(match[1]),{id:Number(match[1]),title:title.slice(0,180)});
    }
    return [...results.values()];
  }
  function discover() {
    const uid=identity();
    if (!uid) return;
    const saved=read(keyFor('tasks')) || [];
    const map=new Map(saved.map(task=>[task.id,task]));
    for (const task of taskLinks(document)) map.set(task.id,task);
    try { for (const frame of document.querySelectorAll('iframe')) for (const task of taskLinks(frame.contentDocument || document)) map.set(task.id,task); } catch { /* cross-origin ignored */ }
    const here=currentTask(); if(here) map.set(here.id,here);
    taskCache=[...map.values()].slice(-300);
    localStorage.setItem(PREFIX+keyFor('tasks'),JSON.stringify(taskCache));
    refreshTasks();
  }
  function selected() { return read(keyFor('selected')); }
  function refreshTasks() {
    if (!ui) return;
    const value=selected();
    const search=ui.search.value.trim().toLowerCase();
    const list=taskCache.filter(task=>!search || `${task.id} ${task.title}`.toLowerCase().includes(search));
    ui.select.replaceChildren(new Option('Выбери задачу', ''));
    if (value && !list.some(task=>task.id===value.id)) list.unshift(value);
    for (const task of list) ui.select.add(new Option(`#${task.id} · ${task.title}`,String(task.id)));
    ui.select.value=value ? String(value.id) : '';
  }
  async function exclusive(uid, fn) {
    if (!navigator.locks?.request) throw Error('Защита вкладок недоступна. Используй актуальный Chrome, Edge или Firefox.');
    return navigator.locks.request(PREFIX+uid, {mode:'exclusive',ifAvailable:true}, lock=>{
      if (!lock) throw Error('Запись или настройка уже выполняется в другой вкладке.');
      return fn();
    });
  }
  function candidate(raw) {
    const arm=read('arm');
    if (!arm || arm.until<Date.now() || arm.claimed || arm.userId!==identity()) return null;
    arm.date=workDay(new Date(),arm.userId); // Reserve the day in this user's selected time zone.
    try {
      const profile=compile(raw,arm,identity());
      if (!profile) return null;
      return {profile,arm};
    } catch(error) {
      // Only candidate requests bearing the marker may surface a compatibility error.
      let body=''; try { body=typeof raw.body==='string' ? decodeURIComponent(raw.body.replaceAll('+',' ')) : JSON.stringify([...raw.body.entries()]); } catch { /* ignored */ }
      if (body.includes(MARKER) && raw.method==='POST' && new URL(raw.url,ORIGIN).origin===ORIGIN) return {profile:null,arm,unsupported:error.message};
      return null;
    }
  }
  const LEARNED_SUCCESS='Настроено. Сегодняшние 8 часов уже записаны вручную. Кнопка доступна со следующего дня.';
  function readLearnMessage(uid, now=Date.now()) {
    const learned=read('learnMessage');
    if(!uid || learned?.uid!==uid || (learned.text===LEARNED_SUCCESS && !(learned.expiresAt>now))) return '';
    return learned.text;
  }
  async function learn(result, rawResponse) {
    const {profile,arm}=result;
    // The manual save happened already. Unknown outcomes are blocked as well.
    let json; try { json=JSON.parse(rawResponse.text); } catch { json=null; }
    const created=rawResponse.status >= 200 && rawResponse.status < 300 ? receipt(json) : null;
    const accepted=structuredSuccess(rawResponse.status,json);
    if (rawResponse.status > 0 && rawResponse.status < 500 && definiteError(json)) {
      const records=journal(arm.userId); delete records[arm.date]; write(keyFor('journal',arm.userId),records);
      remove('arm'); write('learnMessage',{uid:arm.userId,text:'Bitrix отклонил ручную запись. Исправь ошибку в форме и настрой заново.'}); return;
    }
    try {
      await exclusive(arm.userId,async()=>{
        const records=journal(arm.userId);
        if (records[arm.date]?.status==='done') throw Error('За этот день запись уже отмечена.');
        if (accepted && profile && !result.unsupported) {
          profile.receiptPath=created?.path || null;
          profile.successMode=created ? 'entryId' : 'structured2xx';
          write(keyFor('profile',arm.userId),profile);
          const task=(read(keyFor('tasks',arm.userId)) || []).find(t=>t.id===arm.taskId) || {id:arm.taskId,title:`Задача #${arm.taskId}`};
          write(keyFor('selected',arm.userId),task);
          mark(arm.userId,arm.date,{status:'done',taskId:arm.taskId,...(created ? {entryId:created.id} : {}),at:Date.now(),manual:true});
          write('learnMessage',{uid:arm.userId,text:LEARNED_SUCCESS,expiresAt:Date.now()+10000});
        } else {
          mark(arm.userId,arm.date,{status:'pending',taskId:arm.taskId,at:Date.now(),manual:true});
          write('learnMessage',{uid:arm.userId,text:result.unsupported ? `Скрипт не научился: ${result.unsupported} Проверь, что именно записалось в задачу. Повтор заблокирован до проверки.` : 'Не удалось распознать ответ Bitrix. Проверь трудозатраты. Профиль не сохранён, повторная запись заблокирована.'});
        }
      });
    } catch(error) { write('learnMessage',{uid:arm.userId,text:error.message}); }
    remove('arm');
  }
  function claim(result) {
    const arm=read('arm');
    if (!arm || arm.claimed || arm.userId!==result.arm.userId) return false;
    arm.claimed=true; arm.date=result.arm.date;
    // Reserve synchronously before the user's native request leaves this frame.
    localStorage.setItem(PREFIX+'arm',JSON.stringify(arm));
    mark(arm.userId,arm.date,{status:'pending',taskId:arm.taskId,at:Date.now(),manual:true});
    return true;
  }
  // Observe only explicitly armed, same-origin, marker-bearing time saves. Never cancel native requests.
  const xhrOpen=XMLHttpRequest.prototype.open;
  const xhrSend=XMLHttpRequest.prototype.send;
  const xhrHeader=XMLHttpRequest.prototype.setRequestHeader;
  const xhrInfo=new WeakMap();
  XMLHttpRequest.prototype.open=function(method,url,...rest) { xhrInfo.set(this,{method:String(method).toUpperCase(),url:String(url),contentType:'',csrfHeader:false}); return xhrOpen.call(this,method,url,...rest); };
  XMLHttpRequest.prototype.setRequestHeader=function(name,value) { if (xhrInfo.has(this)) {if (String(name).toLowerCase()==='content-type') xhrInfo.get(this).contentType=String(value);if(String(name).toLowerCase()==='x-bitrix-csrf-token') xhrInfo.get(this).csrfHeader=true;} return xhrHeader.call(this,name,value); };
  XMLHttpRequest.prototype.send=function(body) {
    const info=xhrInfo.get(this);
    let result=null; try { if (info) result=candidate({...info,body}); } catch { /* observer never blocks Bitrix */ }
    let claimed=false; try { if(result) claimed=claim(result); } catch { /* storage failure never prevents the native save */ }
    if (claimed) this.addEventListener('loadend',()=>{
      let response=''; try { response=this.responseType==='json' ? JSON.stringify(this.response) : this.responseText; } catch { /* unknown */ }
      void learn(result,{text:response,status:this.status});
    },{once:true});
    return xhrSend.call(this,body);
  };
  window.fetch=async function(input,options) {
    let result=null;
    try {
      if (read('arm') && !(input instanceof Request)) result=candidate({url:String(input),method:String(options?.method || 'GET').toUpperCase(),body:options?.body,csrfHeader:new Headers(options?.headers).has('x-bitrix-csrf-token'),contentType:new Headers(options?.headers).get('content-type') || ''});
      else if (read('arm') && input instanceof Request) {
        const body=options?.body ?? await input.clone().text();
        result=candidate({url:input.url,method:String(options?.method || input.method).toUpperCase(),body,csrfHeader:new Headers(options?.headers || input.headers).has('x-bitrix-csrf-token'),contentType:new Headers(options?.headers || input.headers).get('content-type') || ''});
      }
    } catch { /* untouched native request */ }
    let claimed=false; try { if(result) claimed=claim(result); } catch { /* native fetch still goes ahead */ }
    try {
      const response=await originalFetch(input,options);
      if (claimed) response.clone().text().then(text=>learn(result,{text,status:response.status})).catch(()=>learn(result,{text:'',status:0}));
      return response;
    } catch(error) { if (claimed) void learn(result,{text:'',status:0}); throw error; }
  };
  async function armLearning() {
    const uid=identity(), task=selected();
    if (!uid || !task) throw Error('Сначала выбери задачу.');
    await exclusive(uid,async()=>{
      if (pending(uid) || journal(uid)[workDay(new Date(),uid)]?.status==='done') throw Error('Сегодняшняя запись уже есть или её результат требует проверки.');
      const old=read('arm');
      if (old?.until>Date.now()) throw Error('Настройка уже включена.');
      message='';
      write('arm',{userId:uid,taskId:task.id,date:workDay(new Date(),uid),until:Date.now()+10*60*1000,claimed:false});
      remove('learnMessage');
    });
  }
  const timerState=(uid=identity())=>uid ? read(keyFor('workTimer',uid)) : null;
  const timerElapsedMs=(state,now=Date.now())=>state ? Math.max(0,Number(state.accumulatedMs)||0)+(state.status==='running' ? Math.max(0,now-Number(state.startedAt||now)) : 0) : 0;
  function formatClock(milliseconds) {
    const seconds=Math.max(0,Math.floor(milliseconds/1000));
    const hours=Math.floor(seconds/3600), minutes=Math.floor((seconds%3600)/60), rest=seconds%60;
    return [hours,minutes,rest].map(value=>String(value).padStart(2,'0')).join(':');
  }
  function formatDuration(seconds) {
    const total=Math.max(1,Math.round(Number(seconds)||0));
    const hours=Math.floor(total/3600), minutes=Math.floor((total%3600)/60), rest=total%60;
    return [hours&&`${hours} ч`,minutes&&`${minutes} мин`,rest&&`${rest} сек`].filter(Boolean).join(' ') || '1 сек';
  }
  async function startWorkDay() {
    const uid=identity();
    if(!uid) return note('Не удалось определить пользователя Bitrix.');
    try {
      await exclusive(uid,async()=>{
        const task=read(keyFor('selected',uid)), profile=profileFor(uid), date=workDay(new Date(),uid);
        if(timerState(uid)) throw Error('Рабочий день уже запущен.');
        if(pending(uid)) throw Error('Сначала проверь результат предыдущей записи.');
        if(journal(uid)[date]?.status==='done') throw Error('Сегодняшний рабочий день уже записан.');
        if(!task) throw Error('Сначала выбери задачу в настройках.');
        if(!profile || profile.userId!==uid || profile.version!==2) throw Error('Открой настройки и выполни настройку Bitrix для версии таймера.');
        write(keyFor('workTimer',uid),{version:1,status:'running',date,task:{id:task.id,title:task.title},startedAt:Date.now(),accumulatedMs:0});
        message='';
      });
    } catch(error) { note(error.message); }
    refresh();
  }
  async function togglePause() {
    const uid=identity(); if(!uid) return;
    try {
      await exclusive(uid,async()=>{
        const state=timerState(uid); if(!state || !['running','paused'].includes(state.status)) return;
        if(state.status==='running') {
          state.accumulatedMs=timerElapsedMs(state); state.startedAt=null; state.status='paused';
        } else { state.startedAt=Date.now(); state.status='running'; }
        write(keyFor('workTimer',uid),state); message='';
      });
    } catch(error) { note(error.message); }
  }
  async function finishWorkDay() {
    const uid=identity(); if(!uid || busy) return;
    let snapshot=null;
    try {
      await exclusive(uid,async()=>{
        const state=timerState(uid); if(!state || !['running','paused'].includes(state.status)) return;
        state.accumulatedMs=timerElapsedMs(state); state.startedAt=null; state.status='submitting';
        write(keyFor('workTimer',uid),state); snapshot=clone(state);
      });
      if(!snapshot) return;
      const seconds=Math.max(1,Math.round(snapshot.accumulatedMs/1000));
      await addDay(seconds,snapshot.task,snapshot.date);
      const record=journal(uid)[snapshot.date], current=timerState(uid);
      if(record?.status==='done') remove(keyFor('workTimer',uid));
      else if(current) {
        current.status=record?.status==='pending' ? 'pending' : 'paused';
        write(keyFor('workTimer',uid),current);
      }
    } catch(error) {
      const current=timerState(uid); if(current?.status==='submitting'){current.status='paused';write(keyFor('workTimer',uid),current);}
      note(error.message);
    }
  }
  async function addDay(elapsedSeconds=28800, taskOverride=null, dateOverride=null) {
    if (busy) return;
    busy=true; refresh();
    try {
      const uid=identity();
      if (!uid) throw Error('Не удалось определить пользователя. Открой авторизованный Bitrix.');
      await exclusive(uid,async()=>{
        const date=dateOverride || workDay(new Date(),uid), task=taskOverride || read(keyFor('selected',uid)), profile=profileFor(uid);
        if(!taskOverride && timerState(uid)) throw Error('Сначала заверши активный таймер рабочего дня.');
        if (pending(uid)) throw Error('Сначала проверь результат предыдущей записи.');
        if (journal(uid)[date]?.status==='done') throw Error('Этот рабочий день уже записан.');
        if (read('arm')?.until>Date.now()) throw Error('Заверши или отмени настройку.');
        if (!task || !profile || profile.userId!==uid || profile.version!==2) throw Error('Сначала выбери задачу и заново выполни настройку для таймера.');
        const sessid=window.BX?.bitrix_sessid?.();
        const request=render(profile,task.id,sessid,date,elapsedSeconds);
        const url=new URL(request.url,ORIGIN);
        if (url.origin!==ORIGIN || !/^\/(?:bitrix\/|company\/|workgroups\/)/.test(url.pathname)) throw Error('Некорректный адрес профиля. Настрой заново.');
        // Validate local storage is writable before any mutation request.
        mark(uid,date,{status:'pending',taskId:task.id,at:Date.now()});
        const headers={'X-Requested-With':'XMLHttpRequest'};
        if(profile.csrfHeader) headers['X-Bitrix-Csrf-Token']=sessid;
        if (profile.encoding==='json') headers['Content-Type']='application/json';
        if (profile.encoding==='urlencoded') headers['Content-Type']='application/x-www-form-urlencoded;charset=UTF-8';
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),25000);
        let response,json;
        try {
          response=await originalFetch(url.href,{method:'POST',body:request.body,headers,credentials:'same-origin',redirect:'error',signal:controller.signal});
          try { json=await response.json(); } catch { throw Error('Неизвестный ответ сервера.'); }
        } catch {
          throw Error('Результат неизвестен. Проверь трудозатраты в задаче; повтор заблокирован.');
        } finally { clearTimeout(timeout); }
        const created=receipt(json);
        const entryConfirmed=profile.receiptPath && created && positive(get(json,profile.receiptPath));
        const responseConfirmed=profile.successMode==='structured2xx' && structuredSuccess(response.status,json);
        if (response.ok && (entryConfirmed || responseConfirmed)) {
          mark(uid,date,{status:'done',taskId:task.id,...(entryConfirmed ? {entryId:Number(get(json,profile.receiptPath))} : {}),at:Date.now()});
          note(`В задачу #${task.id} записано ${formatDuration(elapsedSeconds)}. Обнови карточку, чтобы увидеть запись.`);
        } else if (response.status<500 && definiteError(json)) {
          const records=journal(uid); delete records[date]; write(keyFor('journal',uid),records);
          throw Error('Bitrix отклонил запись. Обнови страницу и проверь право добавлять время в эту задачу.');
        } else throw Error('Ответ не подтверждает запись. Проверь трудозатраты; повтор заблокирован.');
      });
    } catch(error) { note(error.message); }
    finally { busy=false; refresh(); }
  }
  function resolvePending(exists) {
    const uid=identity();
    const item=pending(uid); if(!item) return;
    // Keep confirmation in the original click event. Browsers may suppress dialogs
    // opened only after an asynchronous Web Locks callback starts.
    if(!exists && !window.confirm(`Проверь трудозатраты задачи #${item[1].taskId}. Подтверждаешь, что запись за ${item[0]} НЕ появилась? Только после проверки разрешается повтор.`)) return;
    void exclusive(uid,async()=>{
      const current=pending(uid); if(!current || current[0]!==item[0]) return;
      const records=journal(uid);
      if(exists) records[item[0]]={...item[1],status:'done',verifiedManually:true};
      else delete records[item[0]];
      write(keyFor('journal',uid),records);
      const state=timerState(uid);
      if(state && state.date===item[0] && state.task?.id===item[1].taskId) {
        if(exists) remove(keyFor('workTimer',uid));
        else { state.status='paused'; state.startedAt=null; write(keyFor('workTimer',uid),state); }
      }
      remove('learnMessage'); note(exists ? 'Запись отмечена как подтверждённая.' : 'Результат проверен. Можно повторить запись или настройку.');
    }).catch(error=>note(error.message));
  }
  function refresh() {
    if(!ui) return;
    ui.syncCleanChatHeader?.();
    ui.syncCompactChatList?.();
    const uid=identity(), profile=uid && profileFor(uid), today=uid && journal(uid)[workDay(new Date(),uid)], unresolved=uid && pending(uid), arm=read('arm');
    const active=arm?.userId===uid && arm.until>Date.now();
    const task=uid && selected(), state=uid && timerState(uid), stateStatus=state?.status || 'idle';
    const isPaused=stateStatus==='paused', isSubmitting=['submitting','pending'].includes(stateStatus);
    const clock=formatClock(timerElapsedMs(state));
    const blocked=busy || !uid || !!unresolved || !!active || isSubmitting || !profile || !task || today?.status==='done';
    ui.primary.disabled=busy || !uid || !!unresolved || !!active || isSubmitting || (!state && (!profile || !task || today?.status==='done'));
    const saving=state && (busy || stateStatus==='submitting');
    const done=!state && today?.status==='done';
    const action=saving ? 'Сохраняю время' : state ? 'Завершить рабочий день' : done ? 'Рабочий день завершён' : 'Начать рабочий день';
    const primaryIcon=saving ? '…' : state ? '■' : done ? '✓' : '▶';
    if(ui.primaryIcon.textContent!==primaryIcon) ui.primaryIcon.textContent=primaryIcon;
    const label=state ? clock : done ? 'День завершён' : 'Начать день';
    if(ui.primaryText.textContent!==label) ui.primaryText.textContent=label;
    if(ui.primary.title!==action) { ui.primary.title=action;ui.primary.setAttribute('aria-label',action); }
    ui.panel.dataset.state=stateStatus;
    ui.panel.dataset.done=String(done);
    ui.quickAdd.disabled=blocked || !!state;
    ui.pause.hidden=!state || !['running','paused'].includes(stateStatus);
    ui.pause.disabled=busy;
    const pauseLabel=isPaused ? 'Продолжить' : 'Пауза';
    const pauseIcon=isPaused ? '▶' : 'Ⅱ';
    if(ui.pause.textContent!==pauseIcon) ui.pause.textContent=pauseIcon;
    if(ui.pause.title!==pauseLabel) { ui.pause.title=pauseLabel;ui.pause.setAttribute('aria-label',pauseLabel); }
    const workTask=state?.task || task;
    ui.taskLine.textContent=workTask ? `${state ? 'Сейчас' : 'По умолчанию'}: #${workTask.id} · ${workTask.title}` : 'Выбери задачу в настройках';
    ui.selected.textContent=task ? `По умолчанию: #${task.id} · ${task.title}` : 'Задача по умолчанию не выбрана';
    ui.resolve.hidden=!unresolved;
    ui.hideTimer.disabled=busy || !!unresolved || !!active || isSubmitting;
    if(unresolved) {
      ui.setTimerHidden(false,false);
      ui.settingsPane.hidden=false;
      ui.meetingsPane.hidden=true;
    }
    const settingsOpen=!ui.settingsPane.hidden, meetingsOpen=!ui.meetingsPane.hidden;
    const needsSetup=!profile || !task;
    const learned=readLearnMessage(uid);
    if(!learned) ui.dismissedLearn='';
    const status=(learned!==ui.dismissedLearn ? learned : '') || message ||
      (unresolved ? 'Нужно проверить результат записи в задаче.' :
       active ? `Открой задачу #${arm.taskId}. В её учёте времени вручную сохрани 8 часов, 0 минут, комментарий «${MARKER}». Это уже будет сегодняшняя запись.` :
       settingsOpen && needsSetup ? (profile ? 'Выбери задачу по умолчанию.' : 'Первый запуск: выбери задачу и выполни настройку Bitrix.') : '');
    if(ui.status.textContent!==status) ui.status.textContent=status;
    ui.statusBox.hidden=!status;
    ui.dismissNotice.hidden=!!active || !!unresolved || !(message || (learned && learned!==ui.dismissedLearn));
    ui.details.hidden=!status && !settingsOpen && !meetingsOpen;
    ui.taskLine.hidden=!settingsOpen;
    const settingsLabel=settingsOpen ? 'Скрыть настройки' : needsSetup ? 'Настроить таймер' : 'Настройки';
    ui.settingsToggle.title=settingsLabel;
    ui.settingsToggle.setAttribute('aria-label',settingsLabel);
    ui.settingsToggle.setAttribute('aria-expanded',String(settingsOpen));
    ui.settingsToggle.classList.toggle('active',settingsOpen);
    ui.settingsToggle.classList.toggle('needs-setup',needsSetup && !!uid);
    ui.meetingsToggle.setAttribute('aria-expanded',String(meetingsOpen));
    ui.configure.disabled=busy || !uid || !!unresolved || today?.status==='done' || !!active || !!state;
    ui.cancel.hidden=!active || arm.claimed;
    ui.open.disabled=!task;
    ui.current.disabled=!currentTask() || !!state;
    ui.select.disabled=!!state;
    const storedZone=uid && read(keyFor('timeZone',uid)) || 'auto';
    ui.timeZone.value=[...ui.timeZone.options].some(option=>option.value===storedZone) ? storedZone : 'auto';
    ui.timeZone.disabled=busy || !uid || !!state || !!unresolved || today?.status==='done' || !!active;
    ui.zoneHint.textContent=uid ? `Новый день начинается в 00:00 · ${timeZoneFor(uid)}` : 'Часовой пояс определится после входа в Bitrix.';
    const dailyUrl=uid && safeCallUrl(read(keyFor('dailyUrl',uid)) || '');
    if(ui.dailyUrl.dataset.uid!==String(uid || '')) { ui.dailyUrl.dataset.uid=String(uid || '');ui.dailyUrl.value=dailyUrl || ''; }
    ui.daily.disabled=!uid;
    ui.daily.title=dailyUrl ? 'Открыть дейлик' : 'Настроить ссылку на дейлик';
    ui.daily.classList.toggle('active',!!dailyUrl);
    ui.showAllMeetings.checked=showAllMeetings(uid);
    ui.showAllMeetings.disabled=!uid;
    ui.meetingsToggle.classList.toggle('active',!ui.meetingsPane.hidden);
  }
  // Paint native ReactionsSelect glyphs only. Leave its click/touch targets and reaction IDs intact.
  function installChatReactionStyle() {
    if (document.getElementById('b24-chat-reaction-style')) return;
    const chat='body:has(:is(.bx-im-dialog-chat__block,.bx-im-content-chat__container,.bx-im-reaction-list__item_icon))';
    const picker=chat+' .reaction-select_container';
    const dark='[data-betterbitrix-chat-theme="dark"] ';
    const popup=chat+' :is(.reaction-select-popup,.popup-window[id^="reactions-list-"]:has(.reaction-select_container))';
    const emoji={like:'👍',kiss:'❤️',laugh:'😄',wonder:'👀',cry:'😢',angry:'👎',facepalm:'🤡'};
    const menuIcons=[], messageIcons=[], glyphs=[];
    for(const [id,glyph] of Object.entries(emoji)) {
      const item=picker+' [data-reaction="'+id+'"] .reaction-select_reaction-icon';
      const badge=chat+' .bx-im-reaction-list__item_icon.reaction-icon_'+id;
      menuIcons.push(item);messageIcons.push(badge);
      glyphs.push(item+'::after, '+badge+'::after {content:'+JSON.stringify(glyph)+';}');
    }
    // The native reaction SVG exists only during animation playback.
    const playingBadges=messageIcons.map(selector=>selector+':has(> svg)');
    const joined=[...menuIcons,...messageIcons].join(', ');
    const pseudo=list=>list.map(selector=>selector+'::after').join(', ');
    const iconCss=joined+' {display:inline-grid!important;place-items:center;background-image:none!important;}\n'+
      pseudo([...menuIcons,...messageIcons])+' {display:block;grid-area:1/1;line-height:1;font-family:"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif;font-weight:400;font-style:normal;pointer-events:none;}\n'+
      pseudo(menuIcons)+' {font-size:28px;}\n'+
      pseudo(messageIcons)+' {font-size:16px;}\n'+
      [...menuIcons,...messageIcons].map(selector=>selector+' > :is(svg,canvas)').join(', ')+' {grid-area:1/1;visibility:hidden!important;pointer-events:none;}\n'+
      '@keyframes b24-reaction-pop {0%{transform:scale(.7);}40%{transform:scale(1.32);}70%{transform:scale(.94);}100%{transform:scale(1);}}\n'+
      '@media (prefers-reduced-motion: no-preference) {'+pseudo(playingBadges)+' {animation:b24-reaction-pop .42s ease-out;}}\n'+
      glyphs.join('\n');
    const style=document.createElement('style'); style.id='b24-chat-reaction-style';
    style.textContent=iconCss+'\n'+
      dark+popup+', '+dark+popup+' > .popup-window-content, '+dark+picker+' {background-color:var(--bb-chat-panel)!important;background-image:none!important;border-radius:25px;}\n'+
      dark+popup+' {box-shadow:0 6px 20px #0007,inset 0 0 0 1px var(--bb-chat-border)!important;}';
    (document.head || document.documentElement).append(style);
  }
  if (document.body) installChatReactionStyle();
  else document.addEventListener('DOMContentLoaded',installChatReactionStyle,{once:true});

  // Theme the Bitrix messenger without changing its layout or media.
  const chatThemeAttr='data-betterbitrix-chat-theme';
  const chatThemeStore='chatTheme';
  const chatPaletteStore='chatPalette';
  const chatPaletteAttr='data-betterbitrix-chat-palette';
  const normalizeChatPalette=value=>{
    return value==='graphite' || value==='discord' || value==='mint' ? value : 'classic';
  };
  const readChatPalette=()=>normalizeChatPalette(read(chatPaletteStore));
  let darkChatEnabled=read(chatThemeStore)==='dark';
  let chatPalette=readChatPalette();
  // Shared by the top document, shadow-root controls and separate poll sliders.
  // Alternative palettes share the base dark selectors and only supply color tokens.
  const graphitePaletteCss=`
    --bb-chat-bg:#15171c;--bb-chat-panel:#202329;--bb-chat-raised:#292e37;--bb-chat-hover:#333b48;
    --bb-chat-in:#2c313a;--bb-chat-out:#34425b;--bb-chat-selected:#38465d;
    --bb-chat-text:#edf0f6;--bb-chat-muted:#b7c0d0;--bb-chat-border:#626d80;--bb-chat-link:#bcccf3;
    --bb-chat-accent:#435775;--bb-chat-in-line:#48525f;--bb-chat-out-line:#536582;
    --bb-chat-quote-in:#363e4b;--bb-chat-quote-out:#3e4c65;--bb-chat-quote-line:#8c9fc3;
    --bb-chat-quote-author:#d0daf4;--bb-chat-scrim:#0b0c10b8;
    --bb-alt-action:#b0c0e4;--bb-alt-action-hover:#c9d6f3;--bb-alt-ink:#1b2639;
    --bb-alt-editor-muted:var(--bb-chat-muted);--bb-alt-editor-edge:var(--bb-chat-border);
    --bb-alt-vote-track-in:#252932;--bb-alt-vote-track-out:#2c374b;
    --bb-alt-vote-fill:#3d4b61;--bb-alt-vote-selected:#485b79;--bb-alt-vote-selection:#3c4d66;
    --bb-gif-border:var(--bb-chat-border);--bb-gif-text:var(--bb-chat-text);
    --bb-alt-muted-counter:#495265;--bb-alt-muted-counter-ink:#edf0f6;
  `;

  const discordPaletteCss=`
    --bb-chat-bg:#313338;--bb-chat-panel:#2b2d31;--bb-chat-raised:#383a40;--bb-chat-hover:#41444d;
    --bb-chat-in:#383a40;--bb-chat-out:#3b4055;--bb-chat-selected:#434967;
    --bb-chat-text:#f2f3f5;--bb-chat-muted:#c0c3cc;--bb-chat-border:#686d7c;--bb-chat-link:#c2c9ff;
    --bb-chat-accent:#4552d5;--bb-chat-in-line:#494c57;--bb-chat-out-line:#565c79;
    --bb-chat-quote-in:#2b2d31;--bb-chat-quote-out:#30354b;--bb-chat-quote-line:#929cff;
    --bb-chat-quote-author:#e0e3ff;--bb-chat-scrim:#14151bb8;--bb-poll-check-ink:#222646;
    --bb-alt-action:#5865f2;--bb-alt-action-hover:#4552d5;--bb-alt-ink:#fff;
    --bb-alt-editor-muted:var(--bb-chat-muted);--bb-alt-editor-edge:var(--bb-chat-border);
    --bb-alt-vote-track-in:#2b2d31;--bb-alt-vote-track-out:#30354b;
    --bb-alt-vote-fill:#454c72;--bb-alt-vote-selected:#4c5695;--bb-alt-vote-selection:#41486b;
    --bb-gif-border:var(--bb-chat-border);--bb-gif-text:var(--bb-chat-text);
    --bb-alt-muted-counter:#4b4e5a;--bb-alt-muted-counter-ink:#f2f3f5;
  `;
  const mintPaletteCss=`
    --bb-chat-bg:#0d141b;--bb-chat-panel:#192e31;--bb-chat-raised:#223b3e;--bb-chat-hover:#2b484a;
    --bb-chat-in:#22343d;--bb-chat-out:#27534e;--bb-chat-selected:#2d5652;
    --bb-chat-text:#f2f6f7;--bb-chat-muted:#b8ccd0;--bb-chat-border:#4c857c;--bb-chat-link:#8ff0d6;
    --bb-chat-accent:#30665b;--bb-chat-in-line:#354b54;--bb-chat-out-line:#387064;
    --bb-chat-quote-in:#2c444b;--bb-chat-quote-out:#34625b;--bb-chat-quote-line:#72cfba;
    --bb-chat-quote-author:#b7f5e6;--bb-chat-scrim:#091518b8;
    --bb-alt-action:#8ff0d6;--bb-alt-action-hover:#b1ffe9;--bb-alt-ink:#102926;
    --bb-alt-editor-muted:var(--bb-chat-muted);--bb-alt-editor-edge:var(--bb-chat-border);
    --bb-alt-vote-track-in:#17282f;--bb-alt-vote-track-out:#1f423e;
    --bb-alt-vote-fill:#365851;--bb-alt-vote-selected:#3b6b60;--bb-alt-vote-selection:#294c45;
    --bb-gif-border:var(--bb-chat-border);--bb-gif-text:var(--bb-chat-text);
    --bb-alt-muted-counter:#3a5055;--bb-alt-muted-counter-ink:#f2f6f7;
  `;
  const chatPalettes={graphite:graphitePaletteCss,discord:discordPaletteCss,mint:mintPaletteCss};
  const discordRoot=`html[${chatPaletteAttr}="discord"]`;
  const darkRoot=`html[${chatThemeAttr}="dark"]`;
  const nativeChatScope=':is(.bx-im-content-chat__container,.bx-im-content-chat__textarea,.bx-im-textarea__container,.bx-im-chat-textarea__container,.bx-im-messenger__scope,.bx-im-sidebar__container,#im-chat-upload-preview-popup)';
  const chatButtonScope=`${discordRoot} ${nativeChatScope}`;
  const enabledChatButton=':not(:disabled,.--disabled,.ui-btn-disabled,[disabled],[aria-disabled="true"])';
  const chatSendButton=`${chatButtonScope} .bx-im-elements-send-button${enabledChatButton}`;
  const chatAccentButton=`${chatButtonScope} :is(.ui-btn-primary,.ui-btn-primary-dark,.bx-im-button__container:is(.--color-primary,.--color-primary-light))${enabledChatButton}`;
  const disabledChatSend=`${darkRoot} ${nativeChatScope} .bx-im-elements-send-button:is(:disabled,.--disabled,[disabled],[aria-disabled="true"])`;
  const createChat=`${darkRoot} .bx-im-list-container-recent__create-chat_icon${enabledChatButton}:has(> .bx-im-list-container-recent__create-chat_icon_status.--default)`;
  // Repaint the icon only, leaving the platform's split click targets and timings intact.
  const nativeIcon=(path,ink)=>`url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`
  )}")`;
  const sendPath='M21 3 3 10l8 3 3 8 7-18ZM21 3 11 13';
  const sendGlyph=nativeIcon(sendPath,'#fff');
  const disabledSendGlyph=nativeIcon(sendPath,'#aeb8c8');
  const nativeGlyphs=ink=>`
    --bb-chat-new-glyph:${nativeIcon('M12 5v14M5 12h14',ink)};
  `;

  // Poll creation lives in its own same-origin side-panel document.
  const pollEditorPath='/bitrix/components/bitrix/voting.im.edit/slider.php';
  const pollEditorStyleId='b24-poll-editor-dark-style';
  const pollEditorCss=`
      :root{color-scheme:dark;--bb-poll-bg:var(--bb-chat-bg,#0e1621);--bb-poll-card:var(--bb-chat-panel,#1a2836);--bb-poll-field:var(--bb-chat-raised,#24374a);--bb-poll-text:var(--bb-chat-text,#f2f7fc);--bb-poll-muted:var(--bb-chat-muted,#bdcfdf);--bb-poll-border:var(--bb-chat-border,#526a81);--bb-poll-link:var(--bb-chat-link,#88cbff);}
      html:has(> body.vote-creation-form-sidepanel),
      body.vote-creation-form-sidepanel, .vote-creation-form-sidepanel :is(.ui-slider-page,.ui-side-panel-content,.ui-side-panel-header,.ui-side-panel-toolbar,.ui-toolbar,.ui-page-slider-workarea,.ui-side-panel-wrap-workarea,.vote-creation-form) {
        background-color:var(--bb-poll-bg)!important;background-image:none!important;color:var(--bb-poll-text)!important;
      }
      .vote-creation-form-sidepanel :is(.ui-toolbar-title-item,.vote-creation-form__question_label,.vote-creation-form__question_answer-options,.vote-creation-form__question_multiple-answers,.vote-creation-form__settings_title,.vote-creation-form__settings_setting) {
        color:var(--bb-poll-text)!important;-webkit-text-fill-color:currentColor!important;
      }
      .vote-creation-form-sidepanel :is(.vote-creation-form__questions,.vote-creation-form__settings,.ui-button-panel-wrapper,.ui-button-panel) {
        background-color:var(--bb-poll-card)!important;background-image:none!important;border-color:var(--bb-poll-border)!important;
      }
      .vote-creation-form-sidepanel .vote-creation-form__question {background-color:transparent!important;background-image:none!important;}
      .vote-creation-form-sidepanel .vote-creation-form .ui-ctl-element {
        background-color:var(--bb-poll-field)!important;background-image:none!important;color:var(--bb-poll-text)!important;
        border-color:var(--bb-poll-border)!important;caret-color:var(--bb-poll-link);
      }
      .vote-creation-form-sidepanel .ui-ctl-element::placeholder {color:var(--bb-poll-muted)!important;opacity:1;}
      .vote-creation-form-sidepanel .ui-ctl-element:focus {border-color:var(--bb-poll-link)!important;}
      .vote-creation-form-sidepanel .ui-btn:focus-visible {outline:2px solid var(--bb-poll-link)!important;outline-offset:2px;}
      .vote-creation-form-sidepanel :is(.vote-creation-form__question_add-answer,.vote-creation-form__question_plus,.vote-creation-form__answer_dnd-icon,.vote-creation-form__answer_delete) {
        color:var(--bb-poll-link)!important;--ui-icon-set__icon-color:var(--bb-poll-link);
      }
      .vote-creation-form-sidepanel :is(.vote-creation-form__question_plus,.vote-creation-form__answer_delete)::before,
      .vote-creation-form-sidepanel :is(.vote-creation-form__question_plus,.vote-creation-form__answer_delete)::after {background-color:currentColor;}
      .vote-creation-form-sidepanel .ui-switcher {background-color:var(--bb-chat-accent,#32628b)!important;}
      .vote-creation-form-sidepanel .ui-switcher.ui-switcher-off {background-color:var(--bb-alt-muted-counter,#40566d)!important;}
      .vote-creation-form-sidepanel .ui-switcher-cursor {background-color:var(--bb-poll-text)!important;}
      .vote-creation-form-sidepanel :is(.ui-switcher-enabled,.ui-switcher-disabled) {-webkit-text-fill-color:currentColor!important;}
      .vote-creation-form-sidepanel .ui-switcher .ui-switcher-enabled {background-color:var(--bb-chat-accent,#32628b)!important;background-image:none!important;color:#fff!important;}
      .vote-creation-form-sidepanel .ui-switcher .ui-switcher-disabled {background-color:var(--bb-alt-muted-counter,#40566d)!important;background-image:none!important;color:#fff!important;}
      .vote-creation-form-sidepanel .ui-switcher.ui-switcher-off .ui-switcher-disabled {opacity:1!important;}
      .vote-creation-form-sidepanel .ui-button-panel .ui-btn {
        --ui-btn-color:var(--bb-poll-text);--ui-btn-background:var(--bb-poll-field);--ui-btn-border-color:var(--bb-poll-border);
        background-color:var(--bb-poll-field)!important;color:var(--bb-poll-text)!important;border-color:var(--bb-poll-border)!important;
      }
      .vote-creation-form-sidepanel .ui-button-panel .ui-btn-success:not(:disabled,.ui-btn-disabled,[aria-disabled=true]) {background-color:var(--bb-alt-action,#32628b)!important;color:var(--bb-alt-ink,var(--bb-poll-text))!important;border-color:var(--bb-chat-border,#6597bf)!important;}
      .vote-creation-form-sidepanel .ui-button-panel .ui-btn-success:not(:disabled,.ui-btn-disabled,[aria-disabled=true]) .ui-btn-text {color:inherit!important;}
      .vote-creation-form-sidepanel .ui-button-panel .ui-btn:is(:disabled,.ui-btn-disabled,[aria-disabled=true]) {color:var(--bb-poll-muted)!important;opacity:.75;}
`;
  const pollResultCss=`
    :root:has(.vote-result__wrapper){
      color-scheme:dark;--bb-result-bg:var(--bb-chat-bg,#0e1621);--bb-result-panel:var(--bb-chat-panel,#1a2836);--bb-result-track:var(--bb-chat-in,#253647);
      --bb-result-fill:var(--bb-alt-vote-fill,#365775);--bb-result-selected:var(--bb-alt-vote-selected,#426b90);--bb-result-text:var(--bb-chat-text,#f2f7fc);
      --bb-result-muted:var(--bb-chat-muted,#bdcfdf);--bb-result-link:var(--bb-chat-link,#88cbff);--bb-result-border:var(--bb-chat-border,#41586d);
    }
    :root:has(.vote-result__wrapper),body:has(.vote-result__wrapper),
    body:has(.vote-result__wrapper) :is(.ui-slider-page,.ui-side-panel-content,.ui-side-panel-header,.ui-side-panel-toolbar,.ui-toolbar,.ui-page-slider-workarea,.ui-side-panel-wrap-workarea){
      background-color:var(--bb-result-bg)!important;background-image:none!important;color:var(--bb-result-text)!important;
    }
    body:has(.vote-result__wrapper) .ui-toolbar-title-item,.vote-result__wrapper :is(.vote-result__title,.vote-result__answer-text,.vote-result__answer-percent,.vote-result__answer-percent span){
      color:var(--bb-result-text)!important;-webkit-text-fill-color:currentColor!important;opacity:1!important;
    }
    .vote-result__wrapper,body:has(.vote-result__wrapper) :is(.ui-button-panel-wrapper,.ui-button-panel){
      background-color:var(--bb-result-panel)!important;background-image:none!important;border-color:var(--bb-result-border)!important;color:var(--bb-result-text)!important;
    }
    .vote-result__wrapper :is(.vote-result__info,.vote-result__info span,.vote-result__summary,.vote-result__users){
      color:var(--bb-result-muted)!important;-webkit-text-fill-color:currentColor!important;
    }
    .vote-result__wrapper .vote-result__answer-inner {background-color:var(--bb-result-track)!important;background-image:none!important;}
    .vote-result__wrapper .vote-result__answer-fill {background-color:var(--bb-result-fill)!important;background-image:none!important;}
    .vote-result__wrapper .vote-result__answer-inner.--selected .vote-result__answer-fill {background-color:var(--bb-result-selected)!important;}
    .vote-result__wrapper .vote-result__users-more {color:var(--bb-result-link)!important;border-color:currentColor!important;-webkit-text-fill-color:currentColor!important;}
    .vote-result__wrapper .vote-result__avatar {border-color:var(--bb-result-panel)!important;}
    body:has(.vote-result__wrapper) .vote-result__btn {
      --ui-btn-background:var(--bb-chat-accent,#32628b);--ui-btn-color:var(--bb-result-text);
      background-color:var(--bb-alt-action,#32628b)!important;border-color:var(--bb-chat-border,#6597bf)!important;color:var(--bb-alt-ink,var(--bb-result-text))!important;
    }
    body:has(.vote-result__wrapper) .vote-result__btn .ui-btn-text {color:var(--bb-alt-ink,var(--bb-result-text))!important;}
    body:has(.vote-result__wrapper) .vote-result__btn:is(:hover,:focus-visible) {background-color:var(--bb-alt-action-hover,#3a6a94)!important;}
`;
  const pollResultPath=/^\/vote-result\/[a-z0-9_-]+\/?$/i;
  function themePollFrame(frame) {
    if (!(frame instanceof HTMLIFrameElement) || !frame.matches('.side-panel-iframe[src]')) return;
    try {
      const target=new URL(frame.src,location.href);
      if(target.origin!==location.origin) return;
      const result=pollResultPath.test(target.pathname);
      if(!result && target.pathname!==pollEditorPath) return;
      const doc=frame.contentDocument;
      if(!doc?.documentElement) return;
      const loaded=new URL(doc.URL);
      if(loaded.origin!==location.origin || loaded.pathname.replace(/\/$/,'')!==target.pathname.replace(/\/$/,'')) return;
      let style=doc.getElementById(pollEditorStyleId);
      if(!darkChatEnabled){style?.remove();return;}
      const palette=chatPalettes[chatPalette];
      const css=(result ? pollResultCss : pollEditorCss)+(palette ? `\n:root{${palette}}` : '');
      if(!style){
        style=doc.createElement('style');style.id=pollEditorStyleId;style.textContent=css;
        (doc.head || doc.documentElement).append(style);
      } else if(style.textContent!==css) style.textContent=css;
    } catch { /* An inaccessible or navigating frame is not themed. */ }
  }
  document.addEventListener('load',event=>{
    if(darkChatEnabled) themePollFrame(event.target);
  },true);
  function applyChatTheme() {
    const root=document.documentElement;
    if(!root) return;
    if(darkChatEnabled && !document.getElementById('b24-chat-dark-style')) {
      const style=document.createElement('style'); style.id='b24-chat-dark-style';
      style.textContent=`
        [data-betterbitrix-chat-theme="dark"] {
          --bb-chat-bg:#0e1621;--bb-chat-panel:#1a2836;--bb-chat-raised:#24374a;--bb-chat-hover:#30475e;
          --bb-chat-in:#253647;--bb-chat-out:#2b5278;--bb-chat-selected:#315a80;
          --bb-chat-text:#f2f7fc;--bb-chat-muted:#bdcfdf;--bb-chat-border:#41586d;--bb-chat-link:#88cbff;
          --bb-chat-accent:#32628b;--bb-chat-accent-hover:#3c6b95;
          --bb-chat-in-line:#344b60;--bb-chat-out-line:#39648a;
          --bb-chat-quote-in:#2e455a;--bb-chat-quote-out:#325e87;--bb-chat-quote-line:#64afe5;
          --bb-chat-quote-author:#b5dfff;
          --bb-chat-error:#552f40;--bb-chat-error-text:#ffa9ba;--bb-chat-warn:#ffd394;
          --bb-chat-scrim:#09111bb8;
          --bb-gif-scheme:dark;--bb-gif-border:#3a4b60;--bb-gif-text:#eef6ff;--bb-gif-shadow:#06101a70;
          ${nativeGlyphs('#fff')}
        }
        ${Object.entries(chatPalettes).map(([name,css])=>`html[${chatThemeAttr}="dark"][${chatPaletteAttr}="${name}"] {${css}}`).join('\n')}
        ${darkRoot}[${chatPaletteAttr}="graphite"] {${nativeGlyphs('#1b2639')}}
        ${darkRoot}[${chatPaletteAttr}="mint"] {${nativeGlyphs('#102926')}}
        /* Recolor native accent actions only inside the chat or a chat popup.
           No hit areas, event handlers or disabled states are replaced. */
        ${chatAccentButton},${chatSendButton} {
          --ui-btn-background:var(--bb-alt-action);
          --ui-btn-color:var(--bb-alt-ink);
          --ui-btn-border-color:var(--bb-alt-action);
          --ui-btn-background-hover:var(--bb-alt-action-hover);
          --ui-icon-set__icon-color:var(--bb-alt-ink);
          background-color:var(--bb-alt-action)!important;
          border-color:var(--bb-alt-action)!important;
          color:var(--bb-alt-ink)!important;
        }
        ${chatAccentButton} {
          background-image:none!important;
        }
        ${chatAccentButton} :is(.ui-btn-text,.bx-im-button__text,.bx-im-button__icon) {
          color:var(--bb-alt-ink)!important;
          -webkit-text-fill-color:currentColor!important;
        }
        ${chatSendButton} {
          background-image:${sendGlyph}!important;
          background-position:center!important;
          background-repeat:no-repeat!important;
          background-size:min(64%,19px) auto!important;
        }
        ${chatSendButton}::before,${chatSendButton}::after {
          /* Some on-premise builds render the blue icon in the pseudo-element. */
          visibility:hidden!important;
        }
        ${chatAccentButton}:is(:hover,:active),${chatSendButton}:is(:hover,:active) {
          background-color:var(--bb-alt-action-hover)!important;
          border-color:var(--bb-alt-action-hover)!important;
        }
        ${chatAccentButton}:focus-visible,${chatSendButton}:focus-visible {
          outline:2px solid var(--bb-chat-link)!important;outline-offset:2px;
        }
        /* Use the palette for the remaining native controls, including disabled Send.
           Keep compact-list visibility and non-default create states native. */
        ${disabledChatSend} {
          background-color:var(--bb-chat-raised)!important;
          border-color:var(--bb-chat-border)!important;
          background-image:${disabledSendGlyph}!important;
          background-position:center!important;background-repeat:no-repeat!important;
          background-size:min(64%,19px) auto!important;
          color:var(--bb-chat-muted)!important;
          opacity:1!important;
        }
        ${disabledChatSend}::before,${disabledChatSend}::after {visibility:hidden!important;}
        ${createChat} {
          --ui-icon-set__icon-color:var(--bb-alt-ink,#fff);
          background-color:var(--bb-alt-action,var(--bb-chat-accent))!important;
          border-color:var(--bb-alt-action,var(--bb-chat-accent))!important;
          color:var(--bb-alt-ink,#fff)!important;
        }
        ${createChat}:hover {
          background-color:var(--bb-alt-action-hover,var(--bb-chat-accent-hover))!important;
          border-color:var(--bb-alt-action-hover,var(--bb-chat-accent-hover))!important;
        }
        ${createChat}:focus-visible {
          outline:2px solid var(--bb-chat-link)!important;outline-offset:2px;
        }
        ${createChat} {
          background-image:var(--bb-chat-new-glyph)!important;background-size:min(68%,18px) auto!important;
          background-position:center!important;background-repeat:no-repeat!important;
        }
        ${createChat} > .bx-im-list-container-recent__create-chat_icon_status.--default {
          background:transparent!important;
        }
        ${createChat}::before,${createChat}::after,
        ${createChat} > .bx-im-list-container-recent__create-chat_icon_status.--default::before,
        ${createChat} > .bx-im-list-container-recent__create-chat_icon_status.--default::after {
          visibility:hidden!important;
        }
        ${discordRoot} .bx-im-dialog-chat__float-button_icon {
          color:var(--bb-chat-link)!important;
        }
        html[${chatPaletteAttr}] .app__header .air-header#header:has(#chat-menu) {
          background:var(--bb-chat-panel)!important;
          color:var(--bb-chat-text);
        }
        html[${chatPaletteAttr}] .bx-im-list-recent-item__counters_wrap:not(.--muted) .bx-im-list-recent-item__counter_number {
          background-color:var(--bb-alt-action)!important;color:var(--bb-alt-ink)!important;
        }
        html[${chatPaletteAttr}] .bx-im-list-recent-item__counters_wrap.--muted .bx-im-list-recent-item__counter_number {
          background-color:var(--bb-alt-muted-counter)!important;color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-content-chat__container,.bx-im-content-chat__content,.bx-im-content-default-chat__container,.bx-im-dialog-chat__block,.bx-im-dialog-chat__scroll-container,.bx-im-content-chat__background,.bx-im-background__container,.bx-im-chat-background,.bx-im-messenger__background) {
          background-color:var(--bb-chat-bg)!important;background-image:none!important;
          color:var(--bb-chat-text);color-scheme:dark;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-embedded-chat-start__container,[class^="bx-im-embedded-chat__"]:has(> .bx-im-embedded-chat-start__container),[class*=" bx-im-embedded-chat__"]:has(> .bx-im-embedded-chat-start__container)) {
          background-color:var(--bb-chat-bg)!important;background-image:none!important;
          color:var(--bb-chat-text);color-scheme:dark;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-embedded-chat-start__container .bx-im-embedded-chat-start__title {
          color:var(--bb-chat-muted)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-embedded-chat-start__container .bx-im-embedded-chat-start__image {
          filter:brightness(.88) saturate(.78);
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-content-chat__container,.bx-im-content-chat__content,.bx-im-dialog-chat__block,.bx-im-content-chat__background,.bx-im-background__container)::before {
          background-image:none!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-list-container-recent__container,.bx-im-list-container-recent__header_container,.bx-im-list-container-recent__elements,.bx-im-list-recent__container,.bx-im-list-recent__scroll-container,.bx-im-chat-header__container,.bx-im-content-chat__header,.bx-im-textarea__container,.bx-im-chat-textarea__container) {
          background-color:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text);color-scheme:dark;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-list-container-recent__scope,.bx-im-list-recent__container) {
          --im-list-container-recent__background-color:var(--bb-chat-panel);
          --im-list-recent__background-color:var(--bb-chat-panel);
          --im-list-recent__background-color_separator:var(--bb-chat-border);
          --im-list-recent__background-color_pinned-section:var(--bb-chat-raised);
          --im-list-recent__background-color_pinned-item:var(--bb-chat-raised);
          --im-list-recent__background-color_pinned-item_hover:var(--bb-chat-hover);
          --im-list-recent__border-color_pinned-section:var(--bb-chat-border);
          --im-list-recent__background-color_selected:var(--bb-chat-selected);
          --im-list-recent__font-color_date:var(--bb-chat-muted);
          --im-list-recent__font-color_message:var(--bb-chat-muted);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-list-recent-item__wrap {
          --im-list-recent-item__background-color:var(--bb-chat-panel);
          --im-list-recent-item__background-color_hover:var(--bb-chat-hover);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-list-recent-item__wrap:is(.--selected,[aria-selected="true"]) {
          background-color:var(--bb-chat-selected)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-list-container-recent__container,.bx-im-list-recent__container,.bx-im-chat-header__container) :is(.bx-im-chat-title__text,.bx-im-chat-header__title,.bx-im-recent-chat-name) {
          color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-list-recent-item__date,.bx-im-list-recent-item__message_container,.bx-im-chat-header__subtitle_content,.bx-im-chat-header__user-status) {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-search-input__container {
          background-color:var(--bb-chat-raised)!important;
          --im-search-input__background-color_input-active:var(--bb-chat-hover);
          --im-search-input__border-color_active-input:var(--bb-chat-link);
          --im-search-input__font-color_placeholder:var(--bb-chat-muted);
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-search-input__element,.bx-im-textarea__element,.bx-im-textarea__input,.bx-im-textarea__container textarea,.bx-im-textarea__container [contenteditable="true"],.bx-im-chat-textarea__container textarea) {
          background-color:transparent!important;color:var(--bb-chat-text)!important;caret-color:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-search-input__element,.bx-im-textarea__element,.bx-im-textarea__input,.bx-im-chat-textarea__container textarea)::placeholder {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-chat-header__icon,.bx-im-textarea__icon,.bx-im-search-input__search-icon,.bx-im-list-container-recent__header-menu_icon) {
          --ui-icon-set__icon-color:var(--bb-chat-muted);color:var(--bb-chat-muted);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-send-panel__scope {
          --im-textarea__background-color:var(--bb-chat-panel);
          --im-textarea__font-color_primary:var(--bb-chat-text);
          --im-textarea__font-color_placeholder:var(--bb-chat-muted);
          --im-textarea__font-color_edit-text:var(--bb-chat-muted);
          --im-textarea__font-color_edit-title:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__scope {
          --im-message-base__background-color:var(--bb-chat-in);
          --im-message-base__background-color_self:var(--bb-chat-out);
          --im-message-base__background-color_error:var(--bb-chat-error);
          --im-message-base__background-color_message-highlight:var(--bb-chat-selected);
          --im-message-base__background-color_message-select-highlight:var(--bb-chat-selected);
          --im-message-base__font-color_date:var(--bb-chat-muted);
          --im-message-base__font-color_time:var(--bb-chat-muted);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body:not(.--transparent) {
          background-color:var(--bb-chat-in)!important;color:var(--bb-chat-text)!important;
          box-shadow:inset 0 0 0 1px var(--bb-chat-in-line)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__wrap.--self .bx-im-message-base__body:not(.--transparent) {
          background-color:var(--bb-chat-out)!important;
          box-shadow:inset 0 0 0 1px var(--bb-chat-out-line)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__wrap.--has-error .bx-im-message-base__body:not(.--transparent) {
          background-color:var(--bb-chat-error)!important;
          box-shadow:inset 0 0 0 1px var(--bb-chat-error-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body::before { background-image:none!important; }

        /* Native chat poll cards have their own light surfaces, including transparent message wrappers. */
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body:has(> .bx-im-chat__vote-container) {
          --bb-vote-surface:var(--bb-chat-in);--bb-vote-edge:var(--bb-chat-in-line);--bb-vote-track:var(--bb-alt-vote-track-in,#1b2d3e);
          background-color:var(--bb-vote-surface)!important;background-image:none!important;
          box-shadow:inset 0 0 0 1px var(--bb-vote-edge)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__wrap.--self .bx-im-message-base__body:has(> .bx-im-chat__vote-container) {
          --bb-vote-surface:var(--bb-chat-out);--bb-vote-edge:var(--bb-chat-out-line);--bb-vote-track:var(--bb-alt-vote-track-out,#223e5a);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body:has(> .bx-im-chat__vote-container) :is(.bx-im-chat__vote-container,.vote-display,.vote-display-inner,.vote-display-bottom-container,.vote__question,.vote__answers,.vote__answer) {
          background-color:transparent!important;background-image:none!important;color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container :is(.vote__question-text,.vote__answer-text,.vote__answer-percent,.vote__answer-percent span) {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;opacity:1!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .bx-im-chat-title__text {
          color:var(--bb-chat-link)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .bx-im-chat-title__vote-icon { filter:grayscale(1) brightness(1.15); }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__progress-bar {
          background-color:var(--bb-vote-track,var(--bb-chat-raised))!important;background-image:none!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__progress-bar-fill {
          background-color:var(--bb-alt-vote-fill,#365775)!important;background-image:none!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__answer.--selected .vote__progress-bar-fill {
          background-color:var(--bb-alt-vote-selected,#426b90)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__answer-select { accent-color:var(--bb-chat-link); }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote-display-btn {
          color:var(--bb-chat-link)!important;-webkit-text-fill-color:currentColor!important;
          background-color:transparent!important;background-image:none!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote-display-btn:not(.--disable,:disabled):is(:hover,:focus-visible) {
          background-color:var(--bb-chat-bg)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container :is(.vote__notice-text,.vote-display-btn.--disable,.vote-display-btn:disabled) {
          color:var(--bb-chat-muted)!important;-webkit-text-fill-color:currentColor!important;opacity:1!important;
        }

        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__answers.--voted .vote__answer.--selected .vote__progress-bar {
          background-color:var(--bb-alt-vote-selection,#27435c)!important;box-shadow:inset 0 0 0 2px var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat__vote-container .vote__answers.--voted .vote__answer.--selected .vote__answer-text::before {
          content:"✓" / "";display:inline-grid;place-items:center;vertical-align:middle;
          width:1.2em;height:1.2em;margin-inline-end:.5em;border-radius:50%;
          color:var(--bb-poll-check-ink,var(--bb-alt-ink,#0e1621))!important;background-color:var(--bb-chat-link);font-weight:700;line-height:1;
        }
        /* Bitrix assigns its own foreground to message wrappers, not just the bubble itself. */
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default__container,.bx-im-message-default__content,.bx-im-message-default__text,.bx-im-message-base__text) {
          --im-message-default__font-color:var(--bb-chat-text);
          --im-message-default__font-color_text:var(--bb-chat-text);
          color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default-content__text,.bx-im-message-base__body .bx-im-message-default-content__text) {
          color:var(--bb-chat-text)!important;
          -webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default__content,.bx-im-message-default-content__text) :where(p,div,span,b,strong,i,em,s,u,ul,ol,li,blockquote,code,pre,font):not([style*="color:" i],[color]) {
          color:inherit!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-default-content__text :where(p,div,span,b,strong,i,em,s,u,ul,ol,li,blockquote,code,pre,font,a) {
          -webkit-text-fill-color:currentColor;
        }
        /* Native message links and BBCode actions may use their own inline
           foreground or dotted border, including colors meant for light mode. */
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default__content,.bx-im-message-default__text,.bx-im-message-base__text,.bx-im-message-default-content__text) :is(a,.bx-im-mention,[role="link"]) {
          color:var(--bb-chat-link)!important;
          -webkit-text-fill-color:currentColor!important;
          text-decoration-line:underline!important;
          text-decoration-color:currentColor!important;
          text-underline-offset:.18em;
          border-bottom-color:transparent!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default__content,.bx-im-message-default__text,.bx-im-message-base__text,.bx-im-message-default-content__text) :is(.bx-im-mention,[role="link"]) {
          text-decoration-style:dotted;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-default__content,.bx-im-message-default__text,.bx-im-message-base__text,.bx-im-message-default-content__text) :is(a,.bx-im-mention,[role="link"]) :where(span,b,strong,i,em,s,u,font) {
          color:inherit!important;
          -webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-base__body,.bx-im-message-default-content__text) .bx-im-message-command:is([data-entity="put"],[data-entity="send"]) {
          color:var(--bb-chat-link)!important;
          -webkit-text-fill-color:currentColor!important;
          text-decoration:underline dotted currentColor!important;
          text-underline-offset:.18em;
          border-bottom-color:transparent!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-base__body,.bx-im-message-default-content__text) .bx-im-message-content-code {
          color:var(--bb-chat-text)!important;
          -webkit-text-fill-color:currentColor!important;
          background-color:var(--bb-chat-bg)!important;
          background-image:none!important;
          border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-base__date,.bx-im-message-base__date-text,.bx-im-message-base__time,.bx-im-message-base__status,.bx-im-message-default__date,.bx-im-message-default__time) {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-status__date,.bx-im-message-base__body .bx-im-message-status__date) {
          color:var(--bb-chat-muted)!important;
          -webkit-text-fill-color:currentColor!important;
          opacity:1!important;
        }
        /* Sent (one check) remains distinguishable from read, pending and error. */
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-message-status__icon.--sent,.bx-im-message-status__status.--sent,.bx-im-message-status__icon.--delivered,.bx-im-message-status__status.--delivered,.bx-im-message-status__icon.--unread,.bx-im-message-status__status.--unread,.bx-im-message-status__icon-sent,.bx-im-message-status__icon_delivered),
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-status__date + :is(.bx-im-message-status__icon,.bx-im-message-status__status):not(:is([class*=" --"],[data-status])) {
          opacity:1!important;filter:brightness(0) invert(.9)!important;
        }
        /* Reply and forwarded-message previews use native layout and click targets. */
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body {
          --bb-chat-quote:var(--bb-chat-quote-in);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__wrap.--self .bx-im-message-base__body {
          --bb-chat-quote:var(--bb-chat-quote-out);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body :is(.bx-im-message-quote__container,.bx-im-message-quote__wrap):not(:has(:is(.bx-im-message-quote__container,.bx-im-message-quote__wrap))),
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body :has(> .bx-im-message-quote__text):not(:is(.bx-im-message-quote__container,.bx-im-message-quote__wrap,.bx-im-message-quote__container *,.bx-im-message-quote__wrap *)) {
          background-color:var(--bb-chat-quote)!important;
          border-inline-start-color:var(--bb-chat-quote-line)!important;
          border-radius:5px;
          box-shadow:inset 3px 0 0 var(--bb-chat-quote-line);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body :is(.bx-im-message-quote__container,.bx-im-message-quote__wrap)::before {
          background-color:var(--bb-chat-quote-line);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body .bx-im-message-quote__text {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-message-base__body :is(.bx-im-message-quote__title,.bx-im-message-quote__author,.bx-im-message-quote__name) {
          color:var(--bb-chat-quote-author)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-dialog-chat__float-button:has(.bx-im-dialog-chat__float-button_icon),:is(button,[role="button"],[class*="bx-im-dialog-chat__float-button"]):has(> .bx-im-dialog-chat__float-button_icon)) {
          background-color:var(--bb-chat-raised)!important;background-image:none!important;
          border-color:var(--bb-chat-border)!important;
          box-shadow:0 2px 6px #0005,inset 0 0 0 1px var(--bb-chat-border);
        }
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-dialog-chat__float-button:has(.bx-im-dialog-chat__float-button_icon),:is(button,[role="button"],[class*="bx-im-dialog-chat__float-button"]):has(> .bx-im-dialog-chat__float-button_icon)):hover {
          background-color:var(--bb-chat-hover)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-dialog-chat__float-button_icon {
          position:relative;background:transparent!important;
          color:var(--bb-chat-link)!important;
          --ui-icon-set__icon-color:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-dialog-chat__float-button_icon::after {
          content:'';position:absolute;inset:50% auto auto 50%;width:9px;height:9px;
          border:solid currentColor;border-width:0 2px 2px 0;
          transform:translate(-50%,-68%) rotate(45deg);pointer-events:none;
        }
        /* The employee search replaces the recent list with its own native surface. */
        [data-betterbitrix-chat-theme="dark"] :is(.bx-im-chat-search__container,.bx-im-scroll-with-gradient__content:has(> .bx-im-chat-search__container)) {
          background:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text);color-scheme:dark;
          scrollbar-color:var(--bb-chat-border) var(--bb-chat-panel);
          --im-scroll-with-gradient__background-color:var(--bb-chat-panel);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container :is(.bx-im-recent-users-carousel__container,.bx-im-recent-users-carousel__users-container,.bx-im-search-item__container,.bx-im-search-item__content-container,.bx-im-search-my-notes__container,.bx-im-carousel-user__container) {
          background-color:transparent!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container :is(.bx-im-recent-users-carousel__section-title,.bx-im-chat-search__title,.bx-im-search-item__item-text) {
          color:var(--bb-chat-muted)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container :is(.bx-im-search-my-notes__title,.bx-im-carousel-user__title,.bx-im-search-item__content_header,.bx-im-chat-title__text) {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container :is(.bx-im-search-item__container,.bx-im-carousel-user__container,.bx-im-search-my-notes__container):is(:hover,:focus-visible,:focus-within) {
          background-color:var(--bb-chat-hover)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container .bx-im-search-item__container:is(.--selected,.--active,[aria-selected="true"]) {
          background-color:var(--bb-chat-selected)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-chat-search__container :is(mark,.bx-im-search-item__highlight) {
          background-color:var(--bb-chat-raised)!important;color:var(--bb-chat-link)!important;
          -webkit-text-fill-color:currentColor!important;
        }
        /* Detail panels slide over the main panel and must keep an opaque backdrop. */
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container {
          background:var(--bb-chat-bg)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text);color-scheme:dark;
          scrollbar-color:var(--bb-chat-border) var(--bb-chat-bg);
          --ui-icon-set__icon-color:var(--bb-chat-muted);
          --im-sidebar__background-color:var(--bb-chat-bg);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-panel__container,.bx-im-sidebar-panel__component,.bx-im-sidebar-main-panel__blocks,[secondlevel="true"]) {
          background:var(--bb-chat-bg)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-header__container,.bx-im-sidebar-main-panel__block,.bx-im-elements-tabs__container,[class*="bx-im-sidebar-"][class*="__header-container"],[class*="bx-im-sidebar-"][class*="__header_container"]) {
          background-color:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :where([class*="bx-im-sidebar-"]:is([class$="__title"],[class$="__title-text"],[class$="__text"],[class$="__file-name"])) {
          color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-header__title,.bx-im-chat-title__text,.bx-im-sidebar-chat-description__text,.bx-im-sidebar-file-preview__title-text,.bx-im-sidebar-file-preview-item__text,.bx-im-sidebar-mute-chat__title-text,.bx-im-sidebar-auto-delete__title-text,.bx-im-sidebar-chat-shared__title-text,.bx-im-sidebar-detail-empty-state__text) {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-notes-preview__description,.bx-im-sidebar-main-preview-personal-chat__user-position,.bx-im-sidebar-auto-delete__title,[class*="bx-im-sidebar-"][class*="__description"],[class*="bx-im-sidebar-"][class*="__subtitle"],[class*="bx-im-sidebar-"][class*="__size"],.bx-im-elements-tabs__item-title) {
          color:var(--bb-chat-muted)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container .bx-im-sidebar-auto-delete__title > :not(.bx-im-sidebar-auto-delete__title-text):not([class*="__icon"]) {
          color:var(--bb-chat-muted)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container .bx-im-sidebar-main-preview-personal-chat__invite-button-container {
          background-color:var(--bb-chat-raised)!important;border-color:var(--bb-chat-border)!important;color:var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container .bx-im-sidebar-main-preview-personal-chat__invite-button-container :is(.bx-im-button__text,.bx-im-button__icon) {
          color:var(--bb-chat-link)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(a,.bx-im-sidebar-chat-favourites__title-text,.bx-im-sidebar-chat-links__title-text) {
          color:var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-chat-favourites__counter-container,.bx-im-sidebar-chat-links__counter-container,[class*="bx-im-"][class$="__date-label"],[class*="bx-im-"][class$="__date-title"],[class*="bx-im-sidebar-"][class$="__date"]) {
          background-color:var(--bb-chat-raised)!important;color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-chat-favourites__counter,.bx-im-sidebar-chat-links__counter) {
          background-color:var(--bb-chat-raised)!important;
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-header__cross-icon,.bx-im-sidebar-header__context-menu-icon,.bx-im-sidebar__forward-icon,.bx-im-sidebar-chat-shared__arrow,[class*="bx-im-sidebar-"][class*="__search-icon"],[class*="bx-im-sidebar-"][class*="__back-icon"],.bx-im-sidebar-header__container [class*="__icon"]) {
          color:var(--bb-chat-muted)!important;
          --ui-icon-set__icon-color:var(--bb-chat-muted);
          opacity:1!important;filter:brightness(1.55);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-file-preview-item__preview-box,.bx-im-elements-media-gallery__item-inner,.bx-im-sidebar-detail-empty-state__icon) {
          background-color:var(--bb-chat-raised)!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is([class*="bx-im-sidebar-link-item__"],[class*="bx-im-sidebar-links-item__"],[class*="bx-im-sidebar-link-preview__"],[class*="bx-im-elements-link-preview__"]):is([class*="__container"],[class*="__content"],[class*="__card"]) {
          background-color:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is([class*="bx-im-sidebar-link-item__"],[class*="bx-im-sidebar-links-item__"],[class*="bx-im-sidebar-link-preview__"],[class*="bx-im-elements-link-preview__"]):is([class*="__domain"],[class*="__description"],[class*="__author"]) {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is([class*="bx-im-sidebar-link-item__"],[class*="bx-im-sidebar-links-item__"],[class*="bx-im-sidebar-link-preview__"],[class*="bx-im-elements-link-preview__"]):is([class*="__title"],[class*="__url"]) {
          color:var(--bb-chat-link)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container .bx-im-elements-tabs__item:is(.--selected,[aria-selected="true"]) :is(.bx-im-elements-tabs__item-title,.bx-im-elements-tabs__item-text) {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container .bx-im-elements-tabs__highlight {
          background-color:var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container input:not([type="checkbox"]):not([type="radio"]):not([type="file"]) {
          background-color:var(--bb-chat-raised)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text)!important;caret-color:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container input::placeholder {
          color:var(--bb-chat-muted)!important;opacity:1;
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-sidebar__container :is(.bx-im-sidebar-chat-favourites__container,.bx-im-sidebar-chat-links__container,.bx-im-sidebar-file-preview__header_container):is(:hover,:focus-within) {
          background-color:var(--bb-chat-hover)!important;
        }
        /* The native popups are mounted beside, not inside, the chat. */
        [data-betterbitrix-chat-theme="dark"] :is(#im-chat-upload-preview-popup,#im-smiles-popup,.popup-window.bx-im-messenger__scope:has(.bx-im-file-menu__scope)) {
          background:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text);color-scheme:dark;
          box-shadow:0 12px 32px #0006,inset 0 0 0 1px var(--bb-chat-border)!important;
          --popup-window-background-color:var(--bb-chat-panel);
          --popup-window-titlebar-text-color:var(--bb-chat-text);
          --ui-icon-set__icon-color:var(--bb-chat-muted);
        }
        [data-betterbitrix-chat-theme="dark"] :is(#im-chat-upload-preview-popup,#im-smiles-popup,.popup-window.bx-im-messenger__scope:has(.bx-im-file-menu__scope)) > .popup-window-content {
          background:transparent!important;color:var(--bb-chat-text);border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup :is(.popup-window-titlebar,.bx-im-upload-preview__container,.bx-im-upload-preview__items-container,.bx-im-upload-preview__controls-container) {
          background:var(--bb-chat-panel)!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .popup-window-titlebar-text {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .popup-window-close-icon {
          color:var(--bb-chat-muted)!important;opacity:.95;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__control-compress-image {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__control-compress-image-checkbox {
          accent-color:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__message-text__wrapper {
          background:var(--bb-chat-bg)!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__message-text {
          background:transparent!important;border-color:var(--bb-chat-border)!important;
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;caret-color:var(--bb-chat-link);
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__message-text::placeholder {
          color:var(--bb-chat-muted)!important;opacity:1;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__message-text__wrapper:focus-within {
          border-color:var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-chat-upload-preview-popup .bx-im-upload-preview__message-text__drag-handle {
          border-color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .popup-window.bx-im-messenger__scope .bx-im-file-menu__scope,
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup :is(.bx-im-smile-popup__container,.bx-im-smiles-content__scope,.bx-im-smiles-content__smiles-box) {
          background:var(--bb-chat-panel)!important;color:var(--bb-chat-text);border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .popup-window.bx-im-messenger__scope .bx-im-file-menu__scope :is(.bx-im-menu-item__container,.bx-im-menu-item__content) {
          background-color:transparent!important;border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .popup-window.bx-im-messenger__scope .bx-im-file-menu__scope .bx-im-menu-item__container:is(:hover,:focus-within) .bx-im-menu-item__content {
          background-color:var(--bb-chat-hover)!important;
        }
        [data-betterbitrix-chat-theme="dark"] .popup-window.bx-im-messenger__scope .bx-im-file-menu__scope :is(.bx-im-menu-item__title,.bx-im-menu-item__title_text) {
          color:var(--bb-chat-text)!important;-webkit-text-fill-color:currentColor!important;
        }
        [data-betterbitrix-chat-theme="dark"] .popup-window.bx-im-messenger__scope .bx-im-file-menu__scope .bx-im-menu_item__icon {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup :is(.bx-im-smile-popup__tabs-container,.bx-im-elements-tabs__container,.bx-im-smiles-content__sets) {
          background:var(--bb-chat-raised)!important;color:var(--bb-chat-muted);border-color:var(--bb-chat-border)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup .bx-im-elements-tabs__item-title {
          color:var(--bb-chat-muted)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup .bx-im-elements-tabs__item.--selected .bx-im-elements-tabs__item-title {
          color:var(--bb-chat-text)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup .bx-im-elements-tabs__highlight {
          background-color:var(--bb-chat-link)!important;
        }
        [data-betterbitrix-chat-theme="dark"] #im-smiles-popup .bx-im-smiles-content__sets_set.--selected {
          border-color:var(--bb-chat-link)!important;color:var(--bb-chat-text);
        }
        [data-betterbitrix-chat-theme="dark"] .bx-im-dialog-chat__scope {
          --im-dialog-chat__background-color_pinned:var(--bb-chat-panel);
          --im-dialog-chat__background-color_pinned-separator:var(--bb-chat-border);
          --im-dialog-chat__background-color_date-group:var(--bb-chat-raised);
          --im-dialog-chat__background-color_new-message:var(--bb-chat-selected);
          --im-dialog-chat__font-color_date-group:var(--bb-chat-muted);
          --im-dialog-chat__font-color_new-message:var(--bb-chat-text);
          --im-dialog-chat__font-color_pinned-title:var(--bb-chat-link);
          --im-dialog-chat__font-color_pinned-author:var(--bb-chat-muted);
          --im-dialog-chat__font-color_pinned-info:var(--bb-chat-muted);
          --im-dialog-chat__font-color_pinned-message-text:var(--bb-chat-text);
          --im-dialog-chat__font-color_pinned-text:var(--bb-chat-text);
        }
      `;
      (document.head || root).append(style);
    }
    if(darkChatEnabled) root.setAttribute(chatThemeAttr,'dark');
    else root.removeAttribute(chatThemeAttr);
    if(darkChatEnabled && chatPalettes[chatPalette]) root.setAttribute(chatPaletteAttr,chatPalette);
    else root.removeAttribute(chatPaletteAttr);
    document.querySelectorAll('iframe.side-panel-iframe[src*="voting.im.edit/slider.php"],iframe.side-panel-iframe[src*="/vote-result/"]').forEach(themePollFrame);
    if(ui?.chatThemeToggle) {
      const label=darkChatEnabled ? 'Вернуть штатную тему чата' : 'Включить тёмную тему чата';
      const panelHost=ui.chatThemeToggle.getRootNode().host;
      panelHost.toggleAttribute('data-betterbitrix-dark-panel',darkChatEnabled);
      panelHost.toggleAttribute('data-betterbitrix-alt-panel',darkChatEnabled && Boolean(chatPalettes[chatPalette]));
      ui.chatThemeToggle.title=label;
      ui.chatPalette.value=chatPalette;
      ui.chatThemeToggle.setAttribute('aria-label',label);
      ui.chatThemeToggle.setAttribute('aria-pressed',String(darkChatEnabled));
      ui.chatThemeToggle.querySelector('[data-moon]').toggleAttribute('hidden',darkChatEnabled);
      ui.chatThemeToggle.querySelector('[data-sun]').toggleAttribute('hidden',!darkChatEnabled);
    }
  }
  window.addEventListener('storage',event=>{
    if(event.key!==null && event.key!==PREFIX+chatThemeStore && event.key!==PREFIX+chatPaletteStore) return;
    darkChatEnabled=read(chatThemeStore)==='dark';
    chatPalette=readChatPalette();
    applyChatTheme();
  });
  if(document.documentElement) applyChatTheme();
  else document.addEventListener('DOMContentLoaded',applyChatTheme,{once:true});

  const cleanChatHeaderKey='cleanChatHeader';
  const showPortalSidebarKey='showPortalSidebar';
  const chatFoldersEnabledKey='chatFoldersEnabled';
  const chatFoldersSettingEvent='betterbitrix:chat-folders-setting';
  const portalHeaderSelector='.app__header .air-header#header';
  const chatHeaderSelector=portalHeaderSelector+':has(#chat-menu)';
  const nativeTrackPath='/marketplace/app/80/';
  const nativeTrackURL=ORIGIN+nativeTrackPath;
  const nativeTrackSelector=`:is(.air-header__track-tasks-button,a[href="${nativeTrackPath}"],a[href="${nativeTrackURL}"])`;
  const trackShortcutSelector='[data-betterbitrix-track-shortcut]';
  function installCleanHeaderStyle() {
    if(document.getElementById('b24-clean-chat-header-style')) return;
    const style=document.createElement('style'); style.id='b24-clean-chat-header-style';
    const cleanHeader='html[data-betterbitrix-clean-chat-header] '+chatHeaderSelector;
    const track=cleanHeader+` :is(${nativeTrackSelector},${trackShortcutSelector})`;
    style.textContent=`
      /* Hide the portal navigation only in the messenger, not the native conversation list or our folders. */
      html:not([data-betterbitrix-show-portal-sidebar]) body:has(${portalHeaderSelector} #chat-menu) .app__left-menu.js-app__left-menu {
        display:none!important;
      }
      /* Hide only the call launcher and its dedicated pulse wrapper, independent of the palette and clean-header setting. */
      .bx-call-chat-header-call-button__container,
      .bx-call-pulse-animation__container:has(> .bx-call-chat-header-call-button__container) {
        display:none!important;
      }
      ${chatHeaderSelector} > [data-betterbitrix-calendar] {
        box-sizing:border-box;position:relative;flex:0 0 38px;
        inline-size:38px;block-size:38px;margin-inline:max(0px,calc(var(--bb-calendar-start,16px) - 24px)) 8px;
        align-self:center;display:grid;place-items:center;border:0;background:transparent;
        color:var(--bb-chat-text,#394c61);text-decoration:none;
      }
      ${chatHeaderSelector} > [data-betterbitrix-calendar]:hover {color:var(--bb-chat-link,#186ba8)}
      ${chatHeaderSelector} > [data-betterbitrix-calendar]:focus-visible {outline:2px solid var(--bb-chat-link,#186ba8);outline-offset:2px}
      [data-betterbitrix-calendar] svg {width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
      [data-betterbitrix-calendar] > span:not([hidden]) {
        position:absolute;inset-block-start:-3px;inset-inline-end:-6px;box-sizing:border-box;
        min-inline-size:17px;padding:0 4px;border-radius:9px;background:#c33250;color:#fff;
        font:700 10px/17px system-ui,sans-serif;text-align:center;
      }
      /* Hide all native chat-menu buttons, not just the user's visible subset. */
      ${cleanHeader} :is(
        #chat-menu > .main-buttons-item,.main-buttons-box:has(> #chat-menu) > .main-buttons-item,
        #air-header-search,.air-header__search,
        .air-header__start-work-button,
        .air-user-profile-avatar__work-time-state,.air-user-profile-avatar__work-time-state-short
      ) {display:none!important}
      ${track} {
        color:var(--bb-chat-text,#e8f1ff)!important;
        background:transparent!important;
        gap:5px!important;
        padding:0 7px!important;
        min-height:26px;
        border-radius:6px!important;
        font:600 12px/1 Arial,sans-serif!important;
      }
      ${cleanHeader} ${trackShortcutSelector} {
        display:inline-flex;align-items:center;justify-content:center;flex:none;
        white-space:nowrap;text-decoration:none;cursor:pointer;
      }
      ${track} > span:first-child:not(:only-child) {
        border-width:4px 0 4px 6px!important;
        border-left-color:currentColor!important;
      }
      ${track}:is(:hover,:focus-visible) {
        background:color-mix(in srgb,currentColor 17%,transparent)!important;
      }
      ${track}:focus-visible {
        outline:2px solid var(--bb-chat-link,#73c9ff);
        outline-offset:2px;
      }
    `;
    (document.head || document.documentElement).append(style);
  }
  // Keep the portal's own rows, avatars, unread counts, and click handlers.
  const compactChatListKey='compactChatList';
  const chatListSelector='.bx-im-messenger__layout_content > .bx-im-messenger__list_container';
  function mountCompactChatList() {
    const attr='data-betterbitrix-compact-chat-list';
    const buttonAttr='data-betterbitrix-chat-list-toggle';
    const visibleSearch='.bx-im-scroll-with-gradient__container:not([hidden],[style*="display:none"],[style*="display: none"]) .bx-im-chat-search__container';
    const listWithPreference=`.bx-im-messenger__list_container[${attr}]`;
    const withoutSearch=`:not(:has(${visibleSearch}))`;
    const compactLayout=`.bx-im-messenger__layout_content:has(> ${listWithPreference})${withoutSearch}`;
    const layoutPath=`.bx-im-messenger__layout_content > ${listWithPreference}`;
    const shellPath=`.bx-im-messenger__layout_container > ${layoutPath}`;
    const messengerPath=`.bx-im-messenger__container > ${shellPath}`;
    const list='.bx-im-messenger__layout_content > '+listWithPreference+withoutSearch;
    const chatPane=list+' ~ .bx-im-messenger__content_container.--with-list';
    const item=list+' .bx-im-list-recent-item__container';
    const style=document.createElement('style'); style.id='b24-compact-chat-list-style';
    style.textContent=`
      ${chatListSelector} [${buttonAttr}] {
        flex:0 0 30px;display:grid;place-items:center;width:30px;height:30px;padding:0;
        border:0;border-radius:6px;cursor:pointer;background:transparent;
        color:var(--bb-chat-muted,#4b6176);
      }
      ${chatListSelector} [${buttonAttr}]:hover {background:color-mix(in srgb,currentColor 15%,transparent)}
      ${chatListSelector} [${buttonAttr}]:focus-visible {outline:2px solid var(--bb-chat-link,#186ba8);outline-offset:1px}
      ${chatListSelector} [${buttonAttr}] svg {width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
      ${chatListSelector} [${buttonAttr}][aria-pressed="true"] svg {transform:scaleX(-1)}
      ${list} {
        box-sizing:border-box;inline-size:72px!important;min-inline-size:72px!important;
        max-inline-size:72px!important;flex:0 0 72px!important;
      }
      /* Some portal layouts size the messenger to its contents. Anchor it to
         the existing work area instead of letting the collapsed list shrink it. */
      .page__workarea-content > div:has(> ${messengerPath})${withoutSearch},
      .bx-im-messenger__container:has(> ${shellPath})${withoutSearch},
      .bx-im-messenger__layout_container:has(> ${layoutPath})${withoutSearch},
      ${compactLayout} {
        box-sizing:border-box;inline-size:100%!important;
        min-inline-size:0!important;max-inline-size:none!important;
      }
      ${compactLayout} {display:flex!important}
      ${chatPane} {
        flex:1 1 0%!important;inline-size:auto!important;
        min-inline-size:0!important;max-inline-size:none!important;
      }
      ${chatPane} > .bx-im-content-default-chat__container,
      ${chatPane} > .bx-im-content-default-chat__container > :is(.bx-im-content-chat__container,.bx-im-embedded-chat-start__container) {
        box-sizing:border-box;inline-size:100%!important;
        min-inline-size:0!important;max-inline-size:none!important;
      }
      ${list} :is(.bx-im-list-container-recent__container,.bx-im-list-container-recent__elements_container,.bx-im-list-container-recent__elements,.bx-im-list-recent__container,.bx-im-list-recent__scroll-container,.bx-im-list-recent__general_container) {min-width:0!important;max-width:100%!important}
      ${list} .bx-im-list-container-recent__header_container {
        display:flex!important;justify-content:center!important;align-items:center;
        padding-inline:0!important;min-width:0!important;
      }
      ${list} .bx-im-list-container-recent__header_container > :is(.bx-im-list-container-recent__header-menu_icon,.bx-im-list-container-recent__search-input_container,.bx-im-list-container-recent__create-chat_icon) {display:none!important}
      ${list} .bx-im-list-recent-item__wrap {min-width:0!important;margin-inline:2px!important}
      ${item} {
        display:flex!important;align-items:center!important;justify-content:center!important;
        position:relative;box-sizing:border-box;min-width:0!important;width:100%!important;
        padding-inline:0!important;gap:0!important;
      }
      ${item} .bx-im-list-recent-item__avatar_container {margin:0!important;flex:0 0 auto}
      ${item} :is(.bx-im-list-recent-item__content_header,.bx-im-list-recent-item__message_container,.bx-im-list-recent-item__balloon_container) {display:none!important}
      ${item} .bx-im-list-recent-item__content_container:not(:has(.bx-im-list-recent-item__counter_number)) {display:none!important}
      ${item} :is(.bx-im-list-recent-item__content_container,.bx-im-list-recent-item__content_bottom,.bx-im-list-recent-item__counters_wrap,.bx-im-list-recent-item__counters_container,.bx-im-list-recent-item__counters) {display:contents!important}
      ${item} .bx-im-list-recent-item__counter_number {
        display:grid!important;place-items:center;position:absolute;z-index:1;
        inset-inline-end:3px;inset-block-end:3px;min-width:16px;height:16px;padding:0 4px;
        border-radius:999px;background:var(--bb-alt-action,#19b8e3)!important;color:var(--bb-alt-ink,#0b2132)!important;font:700 10px/1 Arial,sans-serif;
        box-shadow:0 0 0 1px var(--bb-chat-panel,#fff);
        pointer-events:none;box-sizing:border-box;
      }
      ${item} .bx-im-list-recent-item__counters_wrap.--muted .bx-im-list-recent-item__counter_number {
        background:var(--bb-alt-muted-counter,#45576a)!important;color:var(--bb-alt-muted-counter-ink,#fff)!important;box-shadow:none;
      }
    `;
    (document.head || document.documentElement).append(style);
    const button=document.createElement('button'); button.type='button';
    button.setAttribute(buttonAttr,'');
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14m7-10-3 3 3 3"/></svg>';
    let compact=read(compactChatListKey)===true, current=null;
    const apply=()=>{
      current?.toggleAttribute(attr,compact);
      const label=compact ? 'Развернуть список чатов' : 'Свернуть список чатов';
      button.setAttribute('aria-pressed',String(compact));
      button.setAttribute('aria-label',label);
      button.title=label;
    };
    button.onclick=()=>{
      compact=!compact;
      try{localStorage.setItem(PREFIX+compactChatListKey,JSON.stringify(compact));}catch{/* local preference only */}
      apply();
    };
    window.addEventListener('storage',event=>{
      if(event.key===PREFIX+compactChatListKey || event.key===null) {compact=read(compactChatListKey)===true;apply();}
    });
    return ()=>{
      const next=document.querySelector(chatListSelector);
      const header=next?.querySelector('.bx-im-list-container-recent__header_container');
      if(!header) {
        current?.removeAttribute(attr);
        current=null;
        button.remove();
        return;
      }
      if(next===current && button.parentNode===header) return;
      current?.removeAttribute(attr);
      current=next;
      header.append(button);
      apply();
    };
  }
  function mount() {
    if(window.top!==window || !document.body || document.getElementById('b24-eight-hours-panel')) return;
    installCleanHeaderStyle();
    const host=document.createElement('div'); host.id='b24-eight-hours-panel';
    host.style.cssText='position:fixed;left:50%;top:9px;transform:translateX(-50%);z-index:2147483647;';
    const flyoutWidth=360, gutter=8;
    const shadow=host.attachShadow({mode:'open'});
    shadow.innerHTML=`<style>
      :host{all:initial;font-family:Arial,sans-serif;color:#202b38}*{box-sizing:border-box}
      .panel{position:relative;width:max-content;max-width:calc(100vw - 16px);font-size:12px}
      .bar{height:32px;display:flex;align-items:center;gap:3px;padding:2px 3px;border:1px solid #a6caff3b;border-radius:9px;background:#102e55;color:#e8f1ff;white-space:nowrap;box-shadow:0 2px 6px #0002}
      .actions,.tools{display:flex;align-items:center;gap:2px}
      .tools{padding-left:4px;margin-left:2px;border-left:1px solid #a6caff32}
      button{font:inherit;cursor:pointer;border:1px solid #ccd6e0;background:#f5f7fa;color:#2c3d50;border-radius:8px;padding:7px}button:hover{background:#eaf0f5}button:disabled{opacity:.52;cursor:default}
      button:focus-visible{outline:2px solid #73c9ff;outline-offset:2px}
      .bar button{height:26px;border:0;border-radius:6px;padding:0 7px;background:transparent;color:inherit;font-weight:600;white-space:nowrap}
      .bar button:not(:disabled):hover,.bar button.active{background:#315784;color:#fff}
      .bar .icon{width:28px;padding:0;display:grid;place-items:center;position:relative}
      .bar .grip{width:21px;padding:0;display:grid;place-items:center;cursor:grab;color:#9eb4ce;touch-action:none;user-select:none}
      .bar .grip.dragging{cursor:grabbing;background:#315784;color:#fff}
      .grip svg{width:12px;height:16px;fill:currentColor}
      .icon svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
      .bar .primary{display:flex;align-items:center;justify-content:center;gap:6px;min-width:106px;background:#244d7a;color:#ecf5ff;font-size:12px;font-variant-numeric:tabular-nums}
      .bar .primary:disabled{opacity:1;color:#9eb4ce;background:transparent}
      #primaryIcon{font-size:9px}
      [data-state="running"] #primaryIcon{color:#8ce4bb}
      [data-state="paused"] #primaryIcon,[data-state="pending"] #primaryIcon{color:#ffcb86}
      [data-done="true"] #primaryIcon{color:#8ce4bb}
      .bar .pause{width:27px;padding:0;font-size:14px}
      .needs-setup::after{content:'';position:absolute;top:4px;right:4px;width:5px;height:5px;background:#ffca7b;border-radius:50%}
      .timer-dot{width:28px;height:32px;padding:0;display:grid;place-items:center;border:0;border-radius:7px;background:transparent}
      .timer-dot::before{content:'';width:8px;height:8px;border-radius:50%;background:#76c5ff;box-shadow:0 0 0 1px #12345f}
      .timer-dot:hover,.timer-dot:focus-visible{background:#244d7a;outline:2px solid #73c9ff}
      .details{position:absolute;top:calc(100% + 6px);left:calc(50% + var(--timer-flyout-shift, 0px));transform:translateX(-50%);width:min(${flyoutWidth}px,calc(100vw - ${2*gutter}px));max-height:calc(100vh - 60px);overflow:auto;overscroll-behavior:contain;padding:10px 12px;border:1px solid #dce5ef;border-radius:11px;background:#fff;box-shadow:0 8px 26px #102e5538}
      .taskline{font-size:11px;color:#4f6279;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .status-box{display:flex;align-items:flex-start;gap:6px;margin:4px 0;padding:7px 8px;background:#fff8e7;border-radius:7px;color:#684f18}
      .status{flex:1;min-width:0;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
      #dismissNotice{flex:0 0 auto;padding:0 4px;line-height:16px;border:0;background:transparent;color:inherit}
      @media(max-width:480px){.bar .primary{min-width:27px;padding:0 5px}.bar .icon{width:25px}.panel[data-state="idle"] #primaryText{display:none}.bar{gap:1px}.tools{margin-left:1px;padding-left:2px}}
      .meetings{min-width:0;margin-top:9px;padding:9px;background:#f7f9fb;border:1px solid #e1e7ed;border-radius:9px}.meetings-head{display:flex;align-items:center;justify-content:space-between;font-weight:700}.meetings-head button{padding:3px 7px}.meetings-status{font-size:11px;line-height:1.4;color:#687789;margin-top:7px;overflow-wrap:anywhere}.meetings-list{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;margin-top:7px;min-width:0}.meeting-item{display:block;width:100%;min-width:0;max-width:100%;overflow:hidden;text-align:left;background:#fff;padding:8px}.meeting-top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 8px;color:#617184;font-size:11px}.meeting-time{font-variant-numeric:tabular-nums;font-weight:700;color:#26394c}.meeting-provider{color:#0876c7}.meeting-name{display:block;min-width:0;margin-top:3px;white-space:normal;overflow-wrap:anywhere;font-weight:600}
      .settings{border-top:1px solid #e4e9ef;margin-top:12px;padding-top:5px}.chosen{line-height:1.4;overflow-wrap:anywhere;color:#42546a;margin:7px 0}
      input,select{font:inherit;width:100%;padding:9px;border:1px solid #cbd4df;border-radius:7px;margin-top:7px;background:#fff;color:#19202b}select{max-width:100%}.field-label{display:block;margin-top:10px;font-weight:700;color:#42546a}
      .checkbox-label{display:flex;align-items:center;gap:7px;margin-top:10px;color:#42546a;line-height:1.4}.checkbox-label input{width:auto;margin:0}.meeting-item:disabled{opacity:.65;background:#f5f7fa}.meeting-item:disabled .meeting-provider{color:#687789}
      .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.hint{font-size:11px;line-height:1.45;color:#718091;margin-top:8px}.resolve{padding:8px 0 2px}[hidden]{display:none!important}
      :host([data-betterbitrix-dark-panel]){color:var(--bb-chat-text);color-scheme:dark}
      :host([data-betterbitrix-dark-panel]) :is(.bar,.details){background:var(--bb-chat-panel);border-color:var(--bb-chat-border);color:var(--bb-chat-text)}
      :host([data-betterbitrix-dark-panel]) :is(.tools,.settings){border-color:var(--bb-chat-border)}
      :host([data-betterbitrix-dark-panel]) .bar .primary{background:var(--bb-chat-accent);color:var(--bb-chat-text)}
      :host([data-betterbitrix-dark-panel]) .bar .primary:disabled{background:transparent;color:var(--bb-chat-muted)}
      :host([data-betterbitrix-dark-panel]) .bar :is(.grip,#chatThemeToggle){color:var(--bb-chat-muted)}
      :host([data-betterbitrix-dark-panel]) #chatThemeToggle[aria-pressed="true"]{color:var(--bb-chat-link)}
      :host([data-betterbitrix-dark-panel]) :is(.details button,.meetings,input,select){background:var(--bb-chat-raised);border-color:var(--bb-chat-border);color:var(--bb-chat-text)}
      :host([data-betterbitrix-dark-panel]) :is(.bar button:not(:disabled):hover,.bar button.active,.details button:not(:disabled):hover,.timer-dot:hover){background:var(--bb-chat-hover);color:var(--bb-chat-text)}
      :host([data-betterbitrix-dark-panel]) :is(.taskline,.hint,.meeting-top,.meetings-status,.chosen,.field-label,.checkbox-label,.meeting-item:disabled .meeting-provider){color:var(--bb-chat-muted)}
      :host([data-betterbitrix-dark-panel]) .meeting-time{color:var(--bb-chat-text)}
      :host([data-betterbitrix-dark-panel]) :is(.meeting-provider,.details a){color:var(--bb-chat-link)}
      :host([data-betterbitrix-dark-panel]) :is(input,select)::placeholder{color:var(--bb-chat-muted)}
      :host([data-betterbitrix-dark-panel]) .status-box{background:var(--bb-chat-raised);color:var(--bb-chat-warn)}
      :host([data-betterbitrix-dark-panel]) .timer-dot::before{background:var(--bb-chat-link);box-shadow:0 0 0 1px var(--bb-chat-border)}
      :host([data-betterbitrix-dark-panel]) button:focus-visible{outline-color:var(--bb-chat-link)}
      :host([data-betterbitrix-dark-panel]) #chatPalette:focus-visible{outline:2px solid var(--bb-chat-link);outline-offset:2px}
      :host([data-betterbitrix-native-header]) .bar{background:transparent;border-color:transparent;box-shadow:none}
      :host([data-betterbitrix-native-header]) .bar .primary:not(:disabled){background:color-mix(in srgb,currentColor 12%,transparent)}
      :host([data-betterbitrix-native-header]) .bar button:not(:disabled):hover,
      :host([data-betterbitrix-native-header]) .bar button.active{background:color-mix(in srgb,currentColor 17%,transparent)}
      :host([data-betterbitrix-alt-panel]) .bar .primary:not(:disabled){background:var(--bb-alt-action);color:var(--bb-alt-ink)}
      :host([data-betterbitrix-alt-panel]) .bar .primary:not(:disabled):hover{background:var(--bb-alt-action-hover)}
      :host([data-betterbitrix-alt-panel]) [data-state="running"] #primaryIcon{color:currentColor}


    </style><section class="panel" id="panel" aria-label="Таймер рабочего дня Bitrix">
      <header class="bar" id="bar" aria-label="BetterBitrix">
        <button type="button" class="grip" id="moveTimer" title="Перетащи влево или вправо. Двойной щелчок: вернуть в центр" aria-label="Переместить таймер по горизонтали" aria-keyshortcuts="ArrowLeft ArrowRight Home"><svg viewBox="0 0 12 16" aria-hidden="true"><circle cx="4" cy="3" r="1.25"/><circle cx="8" cy="3" r="1.25"/><circle cx="4" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="4" cy="13" r="1.25"/><circle cx="8" cy="13" r="1.25"/></svg></button>
        <span class="actions"><button type="button" class="primary" id="primary" aria-label="Начать рабочий день"><span id="primaryIcon" aria-hidden="true">▶</span><span id="primaryText" aria-hidden="true">Начать день</span></button><button type="button" class="pause" id="pause" aria-label="Пауза" hidden>Ⅱ</button></span>
        <span class="tools"><button class="icon" id="meetingsToggle" title="Созвоны сегодня" aria-label="Созвоны сегодня"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M7 3v4M17 3v4M3 10h18M7 14h3M14 14h3M7 18h3"></path></svg></button><button class="icon" id="daily" title="Открыть дейлик" aria-label="Открыть дейлик"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="m16 10 5-3v10l-5-3z"></path></svg></button><button class="icon" id="settingsToggle" title="Настройки" aria-label="Настройки"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1A2 2 0 1 1 4.3 17l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3 1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.8-.3l.1-.1A2 2 0 1 1 19.7 7l-.1.1a1.7 1.7 0 0 0-.3 1.8 1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.1z"></path></svg></button><button type="button" class="icon" id="chatThemeToggle" title="Включить тёмную тему чата" aria-label="Включить тёмную тему чата" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" data-moon><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z"></path></svg><svg viewBox="0 0 24 24" aria-hidden="true" data-sun hidden><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"></path></svg></button><button type="button" class="icon" id="hideTimer" title="Скрыть таймер в точку" aria-label="Скрыть таймер в точку"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M8 5.7a10 10 0 0 1 4-.7c5.5 0 9 7 9 7a15 15 0 0 1-2.8 3.8M6.2 6.2A17 17 0 0 0 3 12s3.5 7 9 7a9 9 0 0 0 4.2-1.1"></path></svg></button><button type="button" class="icon" id="quickAdd" title="Записать 8 часов сразу" aria-label="Записать 8 часов сразу"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="12" r="7"></circle><path d="M10 8v4l2.5 1.5M17 5v6M14 8h6"></path></svg></button></span>
      </header>
      <div class="details" id="details" hidden>
      <div class="taskline" id="taskLine" hidden></div>
      <div class="status-box" id="statusBox" hidden><div class="status" id="status" role="status" aria-live="polite"></div><button type="button" id="dismissNotice" aria-label="Закрыть подсказку">×</button></div>
      <div class="meetings aux" id="meetingsPane" hidden><div class="meetings-head"><span>Созвоны сегодня</span><button id="refreshMeetings" title="Обновить календарь">↻</button></div><div class="meetings-status" id="meetingsStatus"></div><div class="meetings-list" id="meetingsList"></div></div>
      <div class="settings aux" id="settingsPane" hidden>
        <label class="field-label" for="chatPalette">Палитра тёмной темы</label>
        <select id="chatPalette"><option value="classic">Основная</option><option value="graphite">Графит</option><option value="discord">Discord</option><option value="mint">Мятная</option></select>
        <div class="hint">Луна включает выбранную палитру, солнце возвращает штатную тему Битрикса.</div>
        <div class="resolve" id="resolve" hidden><div class="hint">Сначала проверь журнал времени в задаче.</div><div class="row"><button id="exists">Проверил: записано</button><button id="absent">Проверил: записи нет</button></div></div>
        <div class="chosen" id="selected"></div>
        <input id="search" type="search" placeholder="Найти задачу по названию или ID" aria-label="Поиск задачи">
        <select id="select" aria-label="Задача по умолчанию"></select>
        <div class="row"><button id="collect">Обновить список</button><button id="current">Текущая задача</button><button id="open">Открыть задачу</button></div>
        <div class="hint">Открой в Bitrix список назначенных тебе задач и нажми «Обновить список». Выбранная задача сохраняется для следующих дней. Во время запущенного таймера она не меняется.</div>
        <label class="field-label" for="timeZone">Часовой пояс рабочего дня</label>
        <select id="timeZone" aria-label="Часовой пояс рабочего дня"><option value="auto">Автоматически — по браузеру</option><option value="UTC">UTC</option><option value="Europe/London">Europe/London</option><option value="Europe/Berlin">Europe/Berlin</option><option value="Europe/Helsinki">Europe/Helsinki</option><option value="Europe/Kaliningrad">Europe/Kaliningrad</option><option value="Europe/Moscow">Europe/Moscow</option><option value="Europe/Samara">Europe/Samara</option><option value="Asia/Yekaterinburg">Asia/Yekaterinburg</option><option value="Asia/Omsk">Asia/Omsk</option><option value="Asia/Krasnoyarsk">Asia/Krasnoyarsk</option><option value="Asia/Irkutsk">Asia/Irkutsk</option><option value="Asia/Yakutsk">Asia/Yakutsk</option><option value="Asia/Vladivostok">Asia/Vladivostok</option><option value="Asia/Magadan">Asia/Magadan</option><option value="Asia/Kamchatka">Asia/Kamchatka</option><option value="Asia/Dubai">Asia/Dubai</option><option value="Asia/Tbilisi">Asia/Tbilisi</option><option value="Asia/Almaty">Asia/Almaty</option><option value="Asia/Tashkent">Asia/Tashkent</option><option value="America/New_York">America/New_York</option><option value="America/Los_Angeles">America/Los_Angeles</option></select>
        <div class="hint" id="zoneHint"></div>
        <label class="checkbox-label"><input id="cleanChatHeader" type="checkbox">Упрощённая шапка чатов</label>
        <div class="hint">Скрывает «Чаты», «Ещё», поиск и штатный трекер только в верхней шапке мессенджера.</div>
        <label class="checkbox-label"><input id="chatFoldersEnabled" type="checkbox">Папки чатов</label>
        <label class="checkbox-label"><input id="showPortalSidebar" type="checkbox">Показывать боковое меню Битрикса</label>
        <div class="hint">Показывать боковую панель папок. Если выключить, папки сохранятся, а список вернётся к обычному виду.</div>
        <label class="checkbox-label"><input id="showAllMeetings" type="checkbox">Показывать все сегодняшние звонки</label><div class="hint">Показывает все события календаря на сегодня. События без ссылки Zoom или Teams нельзя открыть.</div>
        <label class="field-label" for="dailyUrl">Ссылка на дейлик</label><input id="dailyUrl" type="url" inputmode="url" placeholder="https://…zoom.us/j/…" aria-label="Ссылка на дейлик Zoom или Teams"><div class="hint">Сохраняется только в этом браузере. После вставки нажми Enter или кликни вне поля.</div>
        <div class="row"><button id="configure">Настроить Bitrix</button><button id="cancel" hidden>Отменить настройку</button></div>
        <div class="hint">Если старая настройка сохранилась, заново настраивать ничего не нужно. Иначе один раз сохрани через штатную форму 8 часов с комментарием «${MARKER}» — скрипт запомнит формат записи.</div>
      </div>
    </div></section><button type="button" class="timer-dot" id="restoreTimer" title="Показать таймер" aria-label="Показать таймер" hidden></button>`;
    document.body.appendChild(host);
    ui=Object.fromEntries([...shadow.querySelectorAll('[id]')].map(el=>[el.id,el]));
    ui.syncCompactChatList=mountCompactChatList();
    const applySidebarPreference=enabled=>{
      ui.showPortalSidebar.checked=enabled;
      document.documentElement.toggleAttribute('data-betterbitrix-show-portal-sidebar',enabled);
    };
    applySidebarPreference(read(showPortalSidebarKey)===true);
    ui.showPortalSidebar.onchange=()=>{
      const enabled=ui.showPortalSidebar.checked;
      try{localStorage.setItem(PREFIX+showPortalSidebarKey,JSON.stringify(enabled));}catch{/* current tab still works */}
      applySidebarPreference(enabled);
    };
    const syncFolderPreference=()=>{ui.chatFoldersEnabled.checked=read(chatFoldersEnabledKey)!==false;};
    syncFolderPreference();
    ui.chatFoldersEnabled.onchange=()=>{
      const enabled=ui.chatFoldersEnabled.checked;
      try{localStorage.setItem(PREFIX+chatFoldersEnabledKey,JSON.stringify(enabled));}catch{/* current tab still works */}
      window.dispatchEvent(new CustomEvent(chatFoldersSettingEvent,{detail:enabled}));
    };
    ui.timeZone.options[0].textContent=`Автоматически — ${browserTimeZone()}`;
    if(typeof Intl.supportedValuesOf==='function') {
      const existing=new Set([...ui.timeZone.options].map(option=>option.value));
      for(const zone of Intl.supportedValuesOf('timeZone')) if(!existing.has(zone)) ui.timeZone.add(new Option(zone,zone));
    }
    const readHeaderX=()=>{
      const saved=read('layout')?.headerX;
      return Number.isFinite(saved) && saved>=0 && saved<=1 ? saved : .5;
    };
    let headerX=readHeaderX(), drag=null;
    let cleanChatHeader=read(cleanChatHeaderKey)!==false, nativeHeader=null, observedHeader=null;
    const clampCenter=(x,width)=>{
      const min=Math.min(window.innerWidth/2,gutter+width/2);
      return Math.min(window.innerWidth-min,Math.max(min,x));
    };
    const calendar=document.createElement('a');
    calendar.setAttribute('data-betterbitrix-calendar','');
    calendar.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2m-8 3h2"/></svg><span hidden aria-hidden="true"></span>';
    const calendarBadge=calendar.lastElementChild;
    const syncCalendar=header=>{
      const item=header && document.querySelector('.app__left-menu :is(#bx_left_menu_menu_calendar,[data-id="menu_calendar"])');
      const href=item?.querySelector('a.menu-item-link[href]')?.getAttribute('href');
      let destination=null;
      try {
        const url=href && new URL(href,location.href);
        if(url?.origin===location.origin && /^\/(?:company\/personal\/user\/\d+\/)?calendar\/?$/i.test(url.pathname)) destination=url.href;
      } catch {/* ignore a malformed native link */}
      if(!destination) {
        if(!calendar.isConnected) return false;
        calendar.remove();
        return true;
      }
      if(calendar.href!==destination) calendar.href=destination;
      const counter=item.querySelector('#menu-counter-calendar, .menu-item-index-wrap .ui-counter');
      const value=counter?.querySelector('.ui-counter__value')?.textContent?.trim();
      const data=counter?.getAttribute('data-value')?.trim();
      const count=Math.max(...[data,value].map(v=>/^\d+\+?$/.test(v ?? '')?parseInt(v,10)+(v.endsWith('+')?1:0):0));
      const badge=count>99?'99+':count>0?String(count):'';
      if(calendarBadge.textContent!==badge) calendarBadge.textContent=badge;
      calendarBadge.hidden=!badge;
      const label=badge?`Календарь: уведомления (${badge})`:'Календарь';
      if(calendar.title!==label) {
        calendar.title=label;
        calendar.setAttribute('aria-label',label);
      }
      const mounted=calendar.parentElement!==header;
      if(mounted) header.prepend(calendar);
      const rail=!ui.showPortalSidebar.checked && document.querySelector('.bx-im-messenger__layout_content > .bb-folderbar:not([hidden])');
      const bounds=rail ? rail.getBoundingClientRect() : null;
      const align=bounds?.width>0 ? Math.max(0,Math.round(bounds.left+(bounds.width-38)/2-header.getBoundingClientRect().left))+'px' : '';
      const shifted=calendar.style.getPropertyValue('--bb-calendar-start')!==align;
      if(shifted) {
        if(align) calendar.style.setProperty('--bb-calendar-start',align);
        else calendar.style.removeProperty('--bb-calendar-start');
      }
      return mounted || shifted;
    };
    const clampPanelCenter=(x,width)=>{
      const calendarRight=calendar.isConnected ? calendar.getBoundingClientRect().right : 0;
      const left=Math.min(window.innerWidth-width/2-gutter,calendarRight+gutter+width/2);
      const center=Math.max(clampCenter(x,width),left);
      if(!nativeHeader) return center;
      const rightControls=nativeHeader.querySelectorAll('.air-header__user-profile,'+nativeTrackSelector+','+trackShortcutSelector);
      let stop=window.innerWidth;
      for(const control of rightControls) {
        const rect=control.getBoundingClientRect();
        if(rect.width>0 && rect.height>0) stop=Math.min(stop,rect.left);
      }
      const max=stop-gutter-width/2;
      return max>=left ? Math.min(center,max) : center;
    };
    const position=()=>{
      const center=clampPanelCenter(headerX*window.innerWidth,host.offsetWidth);
      const sheetCenter=clampCenter(center,Math.min(flyoutWidth,Math.max(0,window.innerWidth-2*gutter)));
      const rect=nativeHeader?.getBoundingClientRect();
      host.style.top=rect && rect.height>0 && rect.bottom>0 ?
        `${Math.max(0,rect.top+(rect.height-host.offsetHeight)/2)}px` : '9px';
      host.style.left=`${center}px`;
      host.style.setProperty('--timer-flyout-shift',`${sheetCenter-center}px`);
    };
    const headerObserver=typeof ResizeObserver==='function' ? new ResizeObserver(position) : null;
    const findNativeChatHeader=()=>{
      const candidate=document.getElementById('header');
      return candidate?.matches(chatHeaderSelector) && candidate.getClientRects().length ? candidate : null;
    };
    // If the portal leaves the header without a visible marketplace link,
    // reuse its observed destination as a shortcut; never submit time from here.
    const trackShortcut=document.createElement('a');
    trackShortcut.setAttribute('data-betterbitrix-track-shortcut','');
    trackShortcut.href=nativeTrackURL;
    trackShortcut.target='_blank';
    trackShortcut.rel='noopener';
    trackShortcut.textContent='Затрекать время в задачи';
    const syncTrackShortcut=header=>{
      const profile=header?.querySelector('.air-header__user-profile');
      const native=header && [...header.querySelectorAll(nativeTrackSelector)].some(el=>
        el!==trackShortcut && !el.closest('[hidden]') && el.getClientRects().length &&
        (typeof el.checkVisibility==='function' ? el.checkVisibility({visibilityProperty:true,opacityProperty:true}) :
          getComputedStyle(el).visibility==='visible'));
      if(profile && !native) {
        if(profile.previousElementSibling===trackShortcut) return false;
        profile.before(trackShortcut);
      } else {
        if(!trackShortcut.parentNode) return false;
        trackShortcut.remove();
      }
      return true;
    };
    ui.syncCleanChatHeader=()=>{
      const header=findNativeChatHeader();
      const next=cleanChatHeader ? header : null;
      const calendarChanged=syncCalendar(header);
      const shortcutChanged=syncTrackShortcut(next);
      if(next===nativeHeader) {
        if(shortcutChanged || calendarChanged) position();
        return;
      }
      nativeHeader=next;
      host.toggleAttribute('data-betterbitrix-native-header',Boolean(nativeHeader));
      if(observedHeader) headerObserver?.unobserve(observedHeader);
      observedHeader=nativeHeader;
      if(observedHeader) headerObserver?.observe(observedHeader);
      position();
    };
    const applyCleanHeader=()=>{
      document.documentElement.toggleAttribute('data-betterbitrix-clean-chat-header',cleanChatHeader);
      ui.cleanChatHeader.checked=cleanChatHeader;
      ui.syncCleanChatHeader();
    };
    ui.cleanChatHeader.onchange=()=>{
      cleanChatHeader=ui.cleanChatHeader.checked;
      try{localStorage.setItem(PREFIX+cleanChatHeaderKey,JSON.stringify(cleanChatHeader));}catch{/* local preference only */}
      applyCleanHeader();
    };
    applyCleanHeader();
    const saveHeaderX=()=>{
      write('layout',{...(read('layout') || {}),headerX});
    };
    const moveTo=x=>{
      headerX=clampPanelCenter(x,host.offsetWidth)/Math.max(1,window.innerWidth);
      position();
    };
    const resetHeaderX=()=>{headerX=.5;position();saveHeaderX();};
    const grip=ui.moveTimer;
    grip.addEventListener('pointerdown',event=>{
      if(event.button!==0 || drag) return;
      const bounds=host.getBoundingClientRect();
      drag={id:event.pointerId,startX:event.clientX,center:bounds.left+bounds.width/2,prior:headerX,moved:false};
      grip.setPointerCapture(event.pointerId);
      grip.classList.add('dragging');
    });
    grip.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId) return;
      const dx=event.clientX-drag.startX;
      if(!drag.moved && Math.abs(dx)<3) return;
      drag.moved=true;
      moveTo(drag.center+dx);
    });
    const finishDrag=(event,commit)=>{
      if(drag?.id!==event.pointerId) return;
      const previous=drag;
      drag=null;
      grip.classList.remove('dragging');
      if(!commit) { headerX=previous.prior;position(); }
      else if(previous.moved) saveHeaderX();
    };
    grip.addEventListener('pointerup',event=>finishDrag(event,true));
    grip.addEventListener('pointercancel',event=>finishDrag(event,false));
    grip.addEventListener('lostpointercapture',event=>finishDrag(event,false));
    grip.addEventListener('dblclick',resetHeaderX);
    grip.addEventListener('keydown',event=>{
      if(drag || !['ArrowLeft','ArrowRight','Home','Enter',' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if(['Home','Enter',' '].includes(event.key)) return resetHeaderX();
      const bounds=host.getBoundingClientRect();
      moveTo(bounds.left+bounds.width/2+(event.key==='ArrowLeft' ? -1 : 1)*(event.shiftKey ? 48 : 16));
      saveHeaderX();
    });
    window.addEventListener('resize',position);
    if(typeof ResizeObserver==='function') new ResizeObserver(position).observe(host);
    window.addEventListener('storage',event=>{
      if(event.key===PREFIX+'layout' && !drag) {headerX=readHeaderX();position();}
      if(event.key===PREFIX+cleanChatHeaderKey || event.key===null) {cleanChatHeader=read(cleanChatHeaderKey)!==false;applyCleanHeader();}
      if(event.key===PREFIX+chatFoldersEnabledKey || event.key===null) syncFolderPreference();
      if(event.key===PREFIX+showPortalSidebarKey || event.key===null) applySidebarPreference(read(showPortalSidebarKey)===true);

    });
    position();
    const setTimerHidden=(hidden,save=true)=>{
      if(ui.panel.hidden===hidden) return;
      ui.panel.hidden=hidden;
      ui.restoreTimer.hidden=!hidden;
      position();
      if(save) write('layout',{...(read('layout') || {}),hidden});
    };
    ui.setTimerHidden=setTimerHidden;
    ui.chatThemeToggle.onclick=()=>{
      darkChatEnabled=!darkChatEnabled;
      try{localStorage.setItem(PREFIX+chatThemeStore,JSON.stringify(darkChatEnabled?'dark':'native'));}catch{/* local preference only */}
      applyChatTheme();
    };
    ui.chatPalette.onchange=()=>{
      chatPalette=normalizeChatPalette(ui.chatPalette.value);
      try{localStorage.setItem(PREFIX+chatPaletteStore,JSON.stringify(chatPalette));}catch{/* local preference only */}
      applyChatTheme();
    };
    applyChatTheme();
    ui.hideTimer.onclick=()=>{setTimerHidden(true);ui.restoreTimer.focus({preventScroll:true});};
    ui.restoreTimer.onclick=()=>{setTimerHidden(false);ui.hideTimer.focus({preventScroll:true});};
    ui.dismissNotice.onclick=()=>{message='';ui.dismissedLearn=readLearnMessage(identity());refresh();};
    const closeMenus=(restoreFocus=false)=>{
      const last=!ui.settingsPane.hidden ? ui.settingsToggle : !ui.meetingsPane.hidden ? ui.meetingsToggle : null;
      if(!last || pending(identity())) return;
      ui.settingsPane.hidden=true;ui.meetingsPane.hidden=true;
      refresh();
      if(restoreFocus) last.focus({preventScroll:true});
    };
    document.addEventListener('pointerdown',event=>{if(!event.composedPath().includes(host)) closeMenus();},true);
    shadow.addEventListener('keydown',event=>{
      if(event.key!=='Escape' || event.defaultPrevented) return;
      if(!ui.settingsPane.hidden || !ui.meetingsPane.hidden) {
        closeMenus(true);
        event.stopPropagation();
      }
    });
    ui.primary.onclick=()=>timerState() ? finishWorkDay() : startWorkDay();
    ui.quickAdd.onclick=()=>addDay(28800);
    ui.pause.onclick=togglePause;
    ui.meetingsToggle.onclick=()=>{
      if(pending(identity())) return;
      ui.meetingsPane.hidden=!ui.meetingsPane.hidden;
      if(!ui.meetingsPane.hidden) { ui.settingsPane.hidden=true;void loadMeetings(); }
      refresh();
    };
    ui.refreshMeetings.onclick=()=>loadMeetings(true);
    ui.daily.onclick=()=>{
      const uid=identity(), url=uid && safeCallUrl(read(keyFor('dailyUrl',uid)) || '');
      if(url) return void window.open(url,'_blank','noopener');
      ui.meetingsPane.hidden=true;ui.settingsPane.hidden=false;refresh();ui.dailyUrl.focus();
      note('Вставь ссылку Zoom или Teams для дейлика.');
    };
    ui.settingsToggle.onclick=()=>{
      if(pending(identity())) return;
      ui.settingsPane.hidden=!ui.settingsPane.hidden;
      if(!ui.settingsPane.hidden) ui.meetingsPane.hidden=true;
      refresh();
    };
    ui.configure.onclick=()=>armLearning().catch(error=>note(error.message));
    ui.cancel.onclick=()=>{const arm=read('arm');if(arm?.userId===identity() && !arm.claimed){remove('arm');note('Настройка отменена.');}};
    ui.collect.onclick=()=>{discover();note(`В списке ${taskCache.length} задач из открытых страниц. Выбор сохраняется автоматически.`);};
    ui.search.oninput=refreshTasks;
    ui.timeZone.onchange=()=>{
      const uid=identity(); if(!uid) return;
      write(keyFor('timeZone',uid),ui.timeZone.value);
      note(`Часовой пояс сохранён: ${timeZoneFor(uid)}. Новый рабочий день начинается в 00:00 по этому времени.`);
    };
    ui.dailyUrl.onchange=()=>{
      const uid=identity(); if(!uid) return;
      const entered=ui.dailyUrl.value.trim();
      if(!entered) { remove(keyFor('dailyUrl',uid));note('Ссылка на дейлик удалена.');return; }
      const safe=safeCallUrl(entered);
      if(!safe) return note('Нужна корректная HTTPS-ссылка Zoom или Microsoft Teams.');
      ui.dailyUrl.value=safe;write(keyFor('dailyUrl',uid),safe);note('Ссылка на дейлик сохранена.');
    };
    ui.dailyUrl.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();ui.dailyUrl.blur();}};
    ui.showAllMeetings.onchange=()=>{
      const uid=identity(); if(!uid) return;
      write(keyFor('showAllMeetings',uid),ui.showAllMeetings.checked);
      renderMeetings();
    };
    ui.select.onchange=()=>{
      const task=taskCache.find(task=>String(task.id)===ui.select.value) || selected();
      if (ui.select.value && task) write(keyFor('selected'),task); else remove(keyFor('selected'));
      refresh();
    };
    ui.current.onclick=()=>{const task=currentTask();if(task){write(keyFor('selected'),task);discover();}};
    ui.open.onclick=()=>{const task=selected(),uid=identity();if(task && uid) window.open(`${ORIGIN}/company/personal/user/${uid}/tasks/task/view/${task.id}/`,'_blank','noopener');};
    ui.exists.onclick=()=>resolvePending(true);ui.absent.onclick=()=>resolvePending(false);
    discover(); refresh();
    if(read('layout')?.hidden && !ui.hideTimer.disabled) setTimerHidden(true,false);
  }
  window.addEventListener('storage',event=>{
    if(event.key?.startsWith(PREFIX)) { const uid=identity();if(uid){taskCache=read(keyFor('tasks'))||[];refreshTasks();}refresh();if(event.key===PREFIX+keyFor('showAllMeetings',uid)) renderMeetings(); }
  });
  document.addEventListener('DOMContentLoaded',mount,{once:true});
  const timer=setInterval(()=>{
    mount(); refresh();
    const uid=identity();
    if(ui && !ui.meetingsPane.hidden && uid && meetingsState.status!=='loading') {
      const date=meetingsContext?.zone ? day(new Date(),meetingsContext.zone) : meetingsContext ? new Date(Date.now()+meetingsContext.offsetSeconds*1000).toISOString().slice(0,10) : '';
      if(Date.now()-meetingsCheckedAt>=300000 || (meetingsState.status!=='error' && !meetingsState.key.startsWith(`${uid}:${date}:`))) void loadMeetings();
    }
    if(ui && uid && lastIdentity!==ui.lastUid) { ui.lastUid=uid; discover(); const task=currentTask();if(!selected() && task) write(keyFor('selected'),task);refreshTasks(); }
  },250);
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
  if(document.readyState!=='loading') mount();

  // BEGIN GENERATED CHAT EDITOR
  // Run node web/build.cjs after changing the editor modules.
  function startChatEditor() {
    if (!document.body || typeof HTMLDialogElement !== 'function' ||
        typeof CSSStyleSheet === 'undefined' || typeof CSSStyleSheet.prototype.replaceSync !== 'function') return;
    const editorModules = {};

    (() => {
      'use strict';

      const maxFileSize = 10 * 1024 ** 2;
      const maxDraftFilesSize = 30 * 1024 ** 2;
      const fileLimits = { maxFileSize, maxDraftFilesSize };
      const imageTypes = /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/i;
      const imagePath = /\.(?:png|jpe?g|gif|webp|avif|bmp)$/i;
      const diskImagePath = /^\/disk\/(showFile|downloadFile)\/\d+\/?$/i;
      const imageToken = /^\[\[local-image:([a-f0-9-]{36})\]\]$/i;
      const credentials = /^(?:auth|authorization|sessid|csrf(?:[-_]?token)?|access[-_]?token|refresh[-_]?token|webhook|_esd)$/i;
      const messageLimit = 20000;
      const separator = '────────────────';
      const callouts = {
        info: { title: 'Информация', color: '#4799DC', symbol: 'ⓘ' },
        important: { title: 'Важно', color: '#D49B32', symbol: '⚠' },
        decision: { title: 'Решение', color: '#36A269' },
        critical: { title: 'Критично', color: '#D95B5B', symbol: '✕' }
      };
      const palette = [...Object.values(callouts), { title: 'Контекст', color: '#9299A5' }];
      const templates = {
        announcement: { title: 'Важное объявление', heading: 'Заголовок объявления', sections: ['Коротко о главном', 'Что меняется', 'Что нужно сделать'] },
        review: { title: 'Ревью / фидбэк', heading: 'Ревью', sections: ['Референс или результат', 'Замечания', 'Критерии результата'] },
        meeting: { title: 'Итоги встречи', heading: 'Итоги встречи', sections: ['Решения', 'Открытые вопросы', 'Следующие шаги'] },
        guide: { title: 'Инструкция', heading: 'Название инструкции', sections: ['Коротко о задаче', 'Шаги', 'Иллюстрация или ссылка'] }
      };
      const blockTags = new Set(['DIV', 'P', 'BLOCKQUOTE', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

      function safeUrl(value, origin) {
        if (typeof value !== 'string' || /[\s\[\]<>"'\u0000-\u0020\u007f]/u.test(value)) return null;
        try {
          const internal = diskImagePath.test(value.split('?')[0]);
          if (!internal && !/^https?:\/\//i.test(value)) return null;
          const url = new URL(value, origin);
          if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
          if ([...url.searchParams.keys()].some(key => credentials.test(key))) return null;
          if (/^\/rest(?:\/|$)/i.test(url.pathname) && url.origin === origin) return null;
          return url.href;
        } catch { return null; }
      }

      function parseIcon(word, origin) {
        const tag = /^\[icon=([^\s\]]+)([^\]]*)\]$/i.exec(word);
        if (!tag) return null;
        const url = safeUrl(tag[1], origin);
        if (!url) return null;
        const icon = {};
        for (const raw of tag[2].trim().split(/\s+/u).filter(Boolean)) {
          const attribute = /^(size|width|height|title)=([\p{L}\p{N}_.-]+)$/iu.exec(raw);
          if (!attribute) return null;
          const name = attribute[1].toLowerCase();
          const value = attribute[2];
          if (Object.hasOwn(icon, name) || (name === 'title' ? value.length > 100 : !/^(?:[1-9]\d?|100)$/.test(value))) return null;
          icon[name] = value;
        }
        return { url, icon };
      }

      function mediaLine(line, origin, known = new Set()) {
        const words = line.trim().match(/\[icon=[^\]\r\n]+\]|\S+/giu);
        if (!words) return null;
        const row = words.map(word => {
          if (/^\[icon=/i.test(word)) return parseIcon(word, origin);
          const local = word.match(imageToken);
          if (local) return { id: local[1] };
          const url = safeUrl(word, origin);
          if (!url) return null;
          const parsed = new URL(url);
          const diskPath = parsed.origin === origin && diskImagePath.exec(parsed.pathname);
          if (known.has(url) || imagePath.test(parsed.pathname) ||
            (diskPath && (diskPath[1].toLowerCase() === 'showfile' || imagePath.test(parsed.searchParams.get('filename') ?? '')))) return { url };
          return null;
        });
        return row.every(Boolean) ? row : null;
      }

      function mediaSource(row, resolveLocal = id => `[[local-image:${id}]]`) {
        return row.map(image => {
          if (!image.icon) return image.url ?? resolveLocal(image.id);
          const options = Object.entries(image.icon).map(([key, value]) => ` ${key}=${value}`).join('');
          return `[icon=${image.url}${options}]`;
        }).join(row.every(image => image.icon) ? ' ' : '\u2003');
      }

      function importSource(value, origin) {
        const text = value.replace(/\r\n?/g, '\n');
        const chatLineBreaks = (text.match(/\\\n/g) ?? []).length > 2 &&
          /(?:https?\\:\/\/|^\\>>|\[size=\d+\])/im.test(text);
        return text.split(/(\[code\][\s\S]*?\[\/code\])/gi).map((part, index) => {
          if (index % 2) return part;
          const decoded = part.replace(/https?\\:\/\//gi, scheme => scheme.replace('\\', ''))
            .replace(/https?:\/\/[^\s\[\]]+/gi, url => url.replace(/\\\./g, '.'))
            .replace(/\[(put|send)=[^\]\r\n]*\]([\s\S]*?)\[\/\1\]/gi, '$2')
            .replace(/^\\(?=>>)/gm, '');
          return (chatLineBreaks ? decoded.replace(/(^|[^\\])\\(?=\n|$)/gm, '$1') : decoded).split('\n').map(line => {
            const aligned = /^\[size=\d+\][ \t\u00a0\u2003]+\[\/size\]([\s\S]+)$/i.exec(line);
            return aligned && mediaLine(aligned[1], origin) ? aligned[1].trimStart() : line;
          }).join('\n');
        }).join('');
      }

      function mentionSource(id, name) {
        if (!/^[1-9]\d{0,14}$/.test(String(id ?? '')) || typeof name !== 'string') return null;
        const label=name.replace(/\s+/gu, ' ').trim();
        if (!label || label.length>160 || /[\[\]<>\u0000-\u001f]/u.test(label)) return null;
        return `[user=${id}]${label}[/user]`;
      }

      // Recognize paired tokens first, so an unmatched or unknown tag remains literal.
      function inlineLines(source, origin, known) {
        const tags = /\[code\][\s\S]*?\[\/code\]|\[(\/?)(b|i|u|s|size|color|url|user)(?:=([^\]\r\n]+))?\]/gi;
        const tokens = [...source.matchAll(tags)].flatMap(match => match[2] ? {
          start: match.index, end: match.index + match[0].length, closing: Boolean(match[1]),
          tag: match[2].toLowerCase(), value: match[3]
        } : [
          { start: match.index, end: match.index + 6, tag: 'code', paired: true },
          { start: match.index + match[0].length - 7, end: match.index + match[0].length, tag: 'code', closing: true, paired: true }
        ]);
        const stack = [];
        for (const token of tokens) {
          if (token.paired) continue;
          if (!token.closing) {
            const { tag, value } = token;
            if (tag === 'size' && !/^(?:[89]|[12]\d|30)$/.test(value ?? '')) continue;
            if (tag === 'color' && !/^#[\da-f]{6}$/i.test(value ?? '')) continue;
            if (tag === 'url' && value !== undefined && !safeUrl(value, origin)) continue;
            if (tag === 'user' && !/^[1-9]\d{0,14}$/.test(value ?? '')) continue;
            if (!['size', 'color', 'url', 'user'].includes(tag) && value !== undefined) continue;
            stack.push(token);
          } else if (token.value === undefined && stack.at(-1)?.tag === token.tag) {
            const open = stack.pop();
            if (open.tag === 'url' && !open.value) {
              open.value = source.slice(open.end, token.start);
              if (!safeUrl(open.value, origin)) continue;
            }
            if (open.tag === 'user' && !mentionSource(open.value, source.slice(open.end, token.start))) continue;
            open.paired = token.paired = true;
          }
        }

        const lines = [];
        const marks = [];
        let index = 0;
        let offset = 0;
        for (const raw of source.split('\n')) {
          const end = offset + raw.length;
          const pendingTag = tokens[index]?.start < end;
          const gallery = !marks.length && !pendingTag ? mediaLine(raw, origin, known) : null;
          const quote = !gallery && !marks.some(mark => mark.tag === 'code') && /^>> ?/.exec(raw);
          const parts = [];
          let cursor = offset + (quote ? quote[0].length : 0);
          const addText = until => {
            if (until > cursor) parts.push({ text: source.slice(cursor, until), marks: [...marks] });
          };
          while (tokens[index]?.start < end) {
            const token = tokens[index++];
            if (!token.paired) continue;
            addText(token.start);
            if (token.closing) marks.pop();
            else marks.push({ tag: token.tag, value: token.value });
            cursor = token.end;
          }
          addText(end);
          lines.push({ gallery, quote: Boolean(quote), parts });
          offset = end + 1;
        }
        return lines;
      }

      function domMarks(element, origin) {
        const { tagName, style } = element;
        const marks = [];
        if (['B', 'STRONG'].includes(tagName) || /^(?:bold|[6-9]00)$/.test(style.fontWeight)) marks.push(['b']);
        if (['I', 'EM'].includes(tagName) || style.fontStyle === 'italic') marks.push(['i']);
        const decoration = style.textDecorationLine || style.textDecoration;
        if (tagName === 'U' || /\bunderline\b/.test(decoration)) marks.push(['u']);
        if (['S', 'STRIKE', 'DEL'].includes(tagName) || /\bline-through\b/.test(decoration)) marks.push(['s']);
        if (tagName === 'CODE') marks.push(['code']);
        const size = /^(8|9|[12]\d|30)px$/.exec(style.fontSize);
        if (size) marks.push(['size', size[1]]);
        const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(style.color || element.getAttribute('color'));
        const hex = channels?.slice(1).map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
        if (hex) marks.push(['color', '#' + hex.toUpperCase()]);
        else {
          const attribute = element.getAttribute('color');
          if (/^#[\da-f]{6}$/i.test(attribute ?? '')) marks.push(['color', attribute.toUpperCase()]);
        }
        const url = tagName === 'A' && safeUrl(element.getAttribute('href'), origin);
        if (url) marks.push(['url', url]);
        return marks;
      }

      function visualSource(root, origin) {
        const lines = [[]];
        let blockEnd = false;
        const current = () => lines.at(-1);
        const next = () => { lines.push([]); blockEnd = false; };
        const add = (value, marks) => {
          if (blockEnd) next();
          current().push({ value, marks });
        };

        function walk(node, marks = []) {
          if (node.nodeType === 3) {
            const parts = node.data.replace(/\u00a0/g, ' ').split('\n');
            parts.forEach((value, index) => {
              if (index) next();
              if (value) add(value, marks);
            });
            return;
          }
          if (node.nodeType !== 1) return;
          if (node.tagName === 'IMG' && node.dataset.workIcon) {
            const image = parseIcon(node.dataset.workIcon, origin);
            if (image && image.url === node.getAttribute('src')) add(mediaSource([image]), marks);
            return;
          }
          if (node.dataset.mentionId) {
            const mention = mentionSource(node.dataset.mentionId, node.textContent);
            if (mention) { add(mention, marks); return; }
          }
          if (/^[1-9]\d{0,14}$/.test(node.dataset.diskAttachment ?? '')) {
            if (blockEnd || current().length) next();
            add(`[disk=${node.dataset.diskAttachment}]`, []);
            blockEnd = true;
            return;
          }
          if (node.dataset.images) {
            if (blockEnd || current().length) next();
            const row = mediaLine(node.dataset.images, origin, new Set(node.dataset.images.split('\u2003')));
            if (row) add(mediaSource(row), []);
            blockEnd = true;
            return;
          }
          if (node.tagName === 'BR') {
            if (node.parentNode.childNodes.length > 1 || node.parentNode === root) next();
            return;
          }
          const isBlock = blockTags.has(node.tagName);
          if (isBlock && (blockEnd || current().length)) next();
          if (node.tagName === 'BLOCKQUOTE' || node.dataset.quote) add('>> ', []);
          const own = domMarks(node, origin);
          const inherited = marks.filter(([tag]) => !own.some(([inner]) => inner === tag));
          for (const child of node.childNodes) walk(child, [...inherited, ...own]);
          if (isBlock) blockEnd = true;
        }

        for (const node of root.childNodes) walk(node);
        return lines.map(line => {
          let result = '';
          let active = [];
          for (const { value, marks } of line) {
            let same = 0;
            while (same < active.length && same < marks.length &&
              active[same][0] === marks[same][0] && active[same][1] === marks[same][1]) same++;
            result += active.slice(same).reverse().map(([tag]) => `[/${tag}]`).join('');
            result += marks.slice(same).map(([tag, attr]) => attr ? `[${tag}=${attr}]` : `[${tag}]`).join('');
            result += value;
            active = marks;
          }
          return result + [...active].reverse().map(([tag]) => `[/${tag}]`).join('');
        }).join('\n');
      }

      function collectImages(transfer) {
        const files = Array.from(transfer?.files ?? []);
        const candidates = files.length ? files : Array.from(transfer?.items ?? [])
          .filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(Boolean);
        const images = candidates.filter(file => imageTypes.test(file.type) && file.size > 0 && file.size <= maxFileSize);
        return { images, skipped: candidates.length - images.length };
      }

      function numberedOrQuoted(source, from, to, kind) {
        const lines = source.split('\n');
        let number = 0;
        for (let index = from; index <= to && index < lines.length; index++) {
          if (!lines[index] && to > from) continue;
          const indent = lines[index].match(/^ */)[0];
          const content = lines[index].trimStart().replace(/^(?:>> ?|[•□✓] |\d+\. )/, '');
          const prefix = { quote: '>> ', bullet: '• ', todo: '□ ', done: '✓ ' }[kind] ?? `${++number}. `;
          lines[index] = (kind === 'quote' ? '' : indent) + prefix + content;
        }
        return lines.join('\n');
      }

      function plainLine(line, origin) {
        const [row] = inlineLines(line, origin);
        return row.parts.map(part => part.text).join('').replace(/^( *)(?:[•□✓] |\d+\. )/, '$1');
      }

      function calloutSource(kind, body = 'Пояснение') {
        const item = callouts[kind];
        const title = [item.symbol, item.title.toUpperCase()].filter(Boolean).join(' ');
        return [`>>[color=${item.color}][b]${title}[/b][/color]`, ...body.split('\n').map(line => '>>' + line)].join('\n');
      }

      function templateSource(kind) {
        const { heading, sections } = templates[kind];
        return [`[size=24][b]${heading}[/b][/size]`, ...sections.map(title => `[size=18][b]${title}[/b][/size]\nТекст`)].join('\n\n');
      }

      function serializeMedia(source, uploaded, origin, known, omitLocal = false) {
        const lines = source.split('\n').map(line => {
          const row = mediaLine(line, origin, known);
          if (!row) return line;
          const images = row.filter(image => !omitLocal || image.url || uploaded.has(image.id));
          return images.length ? mediaSource(images, id => uploaded.get(id) ?? `[[local-image:${id}]]`) : null;
        }).filter(line => line !== null);
        return lines.join('\n');
      }

      function outgoing(source, uploaded, origin, known, omitLocal = false) {
        const outsideCode = source.replace(/\[code\][\s\S]*?\[\/code\]/gi, '');
        for (const match of outsideCode.matchAll(/\[url(?:=([^\]\r\n]+))?\]([\s\S]*?)\[\/url\]/gi)) {
          if (!safeUrl(match[1] ?? match[2], origin)) throw Error('В сообщении есть небезопасная ссылка. Проверьте её адрес.');
        }
        for (const match of outsideCode.matchAll(/\[icon=[^\]\r\n]*\]/gi)) {
          if (!parseIcon(match[0], origin)) throw Error('Проверьте ссылку и параметры миниатюры [icon].');
        }
        const text = serializeMedia(source, uploaded, origin, known, omitLocal);
        if (/\[\[local-image:/i.test(text)) throw Error('Загрузите изображения или удалите их перед переносом.');
        if (text.length > messageLimit) throw Error(`Укоротите сообщение до ${messageLimit.toLocaleString('ru-RU')} символов.`);
        return text;
      }

      function editHistory(initial) {
        let entries = [initial];
        let index = 0;
        let grouping;
        return {
          record(entry, group, now = Date.now()) {
            if (entry.text === entries[index].text) return;
            if (group && grouping?.kind === group && now - grouping.time < 750) entries[index] = entry;
            else {
              entries = entries.slice(0, index + 1);
              entries.push(entry);
              if (entries.length > 80) entries.shift();
              index = entries.length - 1;
            }
            grouping = group ? { kind: group, time: now } : null;
          },
          step(direction) {
            grouping = null;
            const next = index + direction;
            if (next < 0 || next >= entries.length) return null;
            index = next;
            return entries[index];
          },
          stopGrouping() { grouping = null; }
        };
      }

      const core = { mentionSource, safeUrl, mediaLine, mediaSource, inlineLines, visualSource, collectImages, numberedOrQuoted,
        outgoing, serializeMedia, importSource, plainLine, calloutSource, templateSource, callouts, palette, templates, editHistory, fileLimits, separator };
      if (typeof window === 'undefined') module.exports = core;
      else editorModules.core = core;
    })();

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

    (() => {
      'use strict';

      const nativeSelector = [
        '.bx-im-textarea__input', '.bx-im-textarea__element', '.bx-im-textarea__container textarea',
        '.bx-im-textarea__container [contenteditable="true"]',
        '.bx-im-chat-textarea__container textarea', '.bx-im-content-chat__textarea textarea',
        '.bx-messenger-textarea textarea', 'textarea.bx-messenger-textarea', 'textarea.bx-messenger-textarea-input'
      ].join(',');
      const dialogId = /^(?:[1-9]\d{0,14}|(?:chat|imol\|)[1-9]\d{0,14})$/;
      const accountId = /^[1-9]\d{0,14}$/;
      const contextAttributes = ['data-dialog-id', 'data-im-dialog-id', 'data-dialogid'];
      const roomAttributes = ['data-chat-id', 'data-im-chat-id'];
      const chatScope = '.bx-im-textarea__container, .bx-im-chat-textarea__container, .bx-im-content-chat__textarea';
      const dbName = 'betterbitrix-editor-drafts';
      let database;

      function composers(doc) {
        return [...doc.querySelectorAll(nativeSelector)].filter(node =>
          node.matches('textarea, [contenteditable="true"]') &&
          !node.matches(':disabled, [readonly], [aria-disabled="true"]') &&
          node.getClientRects().length > 0
        );
      }

      function account(page) {
        let user;
        try { user = page.BX?.message?.('USER_ID'); } catch { /* Runtime may still be starting. */ }
        if (!accountId.test(String(user ?? ''))) {
          try { user = page.top.BX?.message?.('USER_ID'); } catch { /* The outer frame can have another origin. */ }
        }
        return accountId.test(String(user ?? '')) ? String(user) : null;
      }

      function mountedComponent(vnode, node, component = null) {
        if (!vnode) return null;
        if (vnode.el === node) return vnode.component ?? component;
        if (vnode.el?.nodeType === 1 && !vnode.el.contains(node)) return null;
        if (vnode.component) return mountedComponent(vnode.component.subTree, node, vnode.component);
        if (Array.isArray(vnode.children)) {
          for (const child of vnode.children) {
            const owner = mountedComponent(child, node, component);
            if (owner) return owner;
          }
        }
        return null;
      }

      function componentDialog(node) {
        let component;
        for (let element = node; element; element = element.parentElement) {
          component = element.__vueParentComponent || element.__vue__;
          if (!component && element._vnode) {
            // Vue production builds may omit component references from individual DOM elements.
            component = mountedComponent(element._vnode, node);
          }
          if (component) break;
        }
        for (let count = 0; component && count < 20; count++, component = component.parent || component.$parent) {
          const props = component.props ?? component.$props;
          if (dialogId.test(String(props?.dialogId ?? ''))) return String(props.dialogId);
          if (accountId.test(String(props?.chatId ?? ''))) return `room:${props.chatId}`;
        }
        return null;
      }

      function context(page, node, useUrl = true) {
        const user = account(page);
        if (!user) return null;
        const owner = node.closest([...contextAttributes, ...roomAttributes].map(attribute => `[${attribute}]`).join(','));
        for (const attribute of contextAttributes) {
          const id = owner?.getAttribute(attribute);
          if (dialogId.test(id ?? '')) return `${user}:${id}`;
        }
        let view;
        try { view = componentDialog(node); } catch { /* A framework internals lookup is optional. */ }
        if (view) return `${user}:${view}`;
        for (const attribute of roomAttributes) {
          const room = owner?.getAttribute(attribute);
          if (accountId.test(room ?? '')) return `${user}:room:${room}`;
        }
        if (!useUrl) return null;

        const url = new URL(page.location.href);
        // URL query parameters can outlive a chat switch in the messenger.
        const id = /\/online\/(?:chat|dialog)\/([^/]+)\/?$/i.exec(url.pathname)?.[1];
        return dialogId.test(id ?? '') ? `${user}:${id}` : null;
      }

      function draftText(node) {
        return node.matches('textarea') ? node.value : node.innerText;
      }

      function sendControl(node) {
        for (let scope = node.closest(chatScope); scope; scope = scope.parentElement?.closest(chatScope)) {
          if (composers(scope).length !== 1) return null;
          const controls = [...scope.querySelectorAll('button, [role="button"], [title]')].filter(control => {
            const label = control.getAttribute('aria-label')?.trim() || control.getAttribute('title')?.trim() || '';
            return /^(?:отправить(?: сообщение)?|send(?: message)?)(?:\s*\([^)]*\))?$/i.test(label) &&
              typeof control.click === 'function' && control.getClientRects().length > 0 &&
              !control.closest('[hidden], [aria-hidden="true"]');
          });
          if (controls.length) return controls.length === 1 ? controls[0] : null;
        }
        return null;
      }

      function verifyHandoff(page, node, key, base, text) {
        if (!node.isConnected || context(page, node) !== key || !composers(page.document).includes(node)) {
          throw Error('Диалог или поле изменились. Откройте редактор из нужного чата или скопируйте BBCode.');
        }
        if (draftText(node) !== base) throw Error('Штатный черновик изменился. Скопируйте BBCode для ручной вставки.');
        if (node.maxLength >= 0 && text.length > node.maxLength) throw Error('Сообщение превышает лимит штатного поля.');
      }

      function handoff(page, node, key, base, text) {
        verifyHandoff(page, node, key, base, text);
        node.focus();
        verifyHandoff(page, node, key, base, text);
        if (node.matches('textarea')) {
          Object.getOwnPropertyDescriptor(page.HTMLTextAreaElement.prototype, 'value').set.call(node, text);
          node.setSelectionRange(text.length, text.length);
        } else {
          const end = page.document.createRange();
          node.replaceChildren(page.document.createTextNode(text));
          end.selectNodeContents(node);
          end.collapse(false);
          const selection = page.getSelection();
          selection.removeAllRanges();
          selection.addRange(end);
        }
        node.dispatchEvent(new page.InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
      }

      function openDb() {
        database ??= new Promise((resolve, reject) => {
          const request = indexedDB.open(dbName, 1);
          request.onupgradeneeded = () => request.result.createObjectStore('drafts');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
          request.onblocked = () => reject(Error('Хранилище черновиков занято.'));
        }).catch(error => { database = null; throw error; });
        return database;
      }

      async function draftStorage(key, value) {
        const db = await openDb();
        const reading = value === undefined;
        return new Promise((resolve, reject) => {
          const transaction = db.transaction('drafts', reading ? 'readonly' : 'readwrite');
          const store = transaction.objectStore('drafts');
          const request = reading ? store.get(key) : value ? store.put(value, key) : store.delete(key);
          transaction.oncomplete = () => resolve(request.result);
          transaction.onabort = () => reject(transaction.error);
        });
      }

      async function changeDraft(key, revise) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
          const transaction = db.transaction('drafts', 'readwrite');
          const store = transaction.objectStore('drafts');
          const request = store.get(key);
          let changed = false;
          request.onsuccess = () => {
            if (!request.result) return;
            const next = revise(request.result);
            if (next === undefined) return;
            changed = true;
            if (next === null) store.delete(key);
            else store.put(next, key);
          };
          transaction.oncomplete = () => resolve(changed);
          transaction.onabort = () => reject(transaction.error);
        });
      }

      const unboundPrefix = account => `unbound:${account}:`;
      async function unboundDrafts(account) {
        const db = await openDb();
        const prefix = unboundPrefix(account);
        return new Promise((resolve, reject) => {
          const store = db.transaction('drafts', 'readonly').objectStore('drafts');
          const request = store.openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
          const entries = [];
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) { resolve(entries); return; }
            entries.push([cursor.key, cursor.value]);
            cursor.continue();
          };
          request.onerror = () => reject(request.error);
        });
      }

      function sentMessage(params, draft) {
        const message = params?.message;
        const sender = String(message?.senderId ?? message?.authorId ?? message?.author_id ?? params?.senderId ?? '');
        const chat = String(params?.chatId ?? message?.chatId ?? message?.chat_id ?? '');
        const dialog = String(params?.dialogId ?? message?.dialogId ?? '');
        const target = draft.key.slice(draft.account.length + 1);
        const group = /^(?:room:|chat)(\d+)$/.exec(target);
        const outgoing = message?.text;
        const receivedAt = typeof message?.date === 'string' ? Date.parse(message.date) : NaN;
        return accountId.test(String(message?.id ?? '')) && sender === draft.account &&
          (!Number.isFinite(receivedAt) || receivedAt >= draft.notBefore) &&
          (dialog === target || Boolean(group && group[1] === chat)) &&
          typeof outgoing === 'string' && outgoing.replace(/\r\n?/g, '\n').trim() === draft.text.trim();
      }

      function watchSend(page, draft, onReceipt) {
        if (!draft.key || !draft.text.trim()) return;
        const pull = page.BX?.PULL;
        if (typeof pull?.subscribe !== 'function') return;
        const releases = [];
        let active = true;
        const stop = () => {
          if (!active) return;
          active = false;
          for (const release of releases) {
            try { if (typeof release === 'function') release(); } catch { /* The client may already be detached. */ }
          }
        };
        for (const command of ['message', 'messageChat', 'messageAdd']) {
          try {
            releases.push(pull.subscribe({ moduleId: 'im', command, callback(params) {
              if (!active || account(page) !== draft.account || !sentMessage(params, draft)) return;
              stop();
              onReceipt();
            } }));
          } catch { /* Older clients may expose only part of the subscription contract. */ }
        }
        return stop;
      }

      editorModules.composer = { composers, account, context, draftText, sendControl, verifyHandoff, handoff,
        draftStorage, changeDraft, unboundPrefix, unboundDrafts, watchSend };
    })();


    (() => {
      'use strict';
      const { composer } = editorModules;
      const sidebar = '.bx-im-messenger__list_container';
      const recent = '.bx-im-list-recent__container';
      const item = '.bx-im-list-recent-item__container';
      const wrap = '.bx-im-list-recent-item__wrap';
      const search = '.bx-im-chat-search__container';
      const hidden = 'data-bb-folder-excluded';
      const unreadID='@unread';
      const keyFor = id => 'betterbitrix:chat-folders:v1:' + id;
      const dialogId = input => {
        const value = typeof input === 'string' || typeof input === 'number' ? String(input) : '';
        return /^(?:(?:chat|sg|imol\|)?[1-9]\d{0,14}|imol\|[a-z0-9_][a-z0-9_|-]{0,80})$/i.test(value) ? value : '';
      };
      const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40);

      // Static, local icons only. Stored values are keys, never markup or URLs.
      const paths=Object.freeze({
        chats:'<path d="M20 11a7 7 0 0 1-7 7H8l-4 3v-6a7 7 0 0 1 5-11h4a7 7 0 0 1 7 7Z"/><path d="M8 11h8"/>',
        unread:'<path d="M19 11a7 7 0 0 1-7 7H8l-4 3v-6a7 7 0 1 1 15-4Z"/><circle cx="19" cy="5" r="3" fill="currentColor" stroke="var(--bb-chat-bg,#f1f5f9)"/>',
        folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
        work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0m-9 0v4"/>',
        news:'<path d="M4 10v4h4l9 4V6l-9 4H4Zm4 4 2 6m10-11 2-1m-2 7 2 1"/>',
        person:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
        team:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
        star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.3-5.6-3-5.6 3 1-6.3-4.5-4.4 6.3-.9Z"/>',
        art:'<path d="m14 5 5-3 3 3-3 5-8 7-4-4Z"/><path d="M8 14c-4-.6-4 3.8-6 6 4 1 8 0 8-4"/>',
        game:'<path d="M7 8h10a4 4 0 0 1 4 3l1 5c.4 3-2.7 4-4.3 2L15 15H9l-2.7 3c-1.6 2-4.7 1-4.3-2l1-5a4 4 0 0 1 4-3Z"/><path d="M5 12h5m-2.5-2.5v5m8.5-2.5h.02m2-.01h.02"/>',
        idea:'<path d="M9 18v-2a6 6 0 1 1 6 0v2m-6 1h6m-5 3h4"/>',
        book:'<path d="M12 6C9 3 5 4 3 5v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-2-9 1Zm0 0v15"/>',
        heart:'<path d="M20.5 5.5a5 5 0 0 1 0 7.1L12 21l-8.5-8.4a5 5 0 0 1 7.1-7.1L12 7l1.4-1.5a5 5 0 0 1 7.1 0Z"/>',
        home:'<path d="m3 11 9-8 9 8M5 10v11h14V10m-9 11v-6h4v6"/>',
        bell:'<path d="M18 9a6 6 0 1 0-12 0c0 5-1 6-3 8h18c-2-2-3-3-3-8Zm-8 11a2 2 0 0 0 4 0"/>',
        task:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2m-6 7 2 2 4-4m-6 8h6"/>',
        video:'<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3"/>',
        chart:'<path d="M4 3v17h17M8 16v-4m4 4V8m4 8v-6m4 6V5"/>',
        music:'<path d="M9 18V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
        bot:'<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V3M2 12v4m20-4v4M8 13h.01m8 0h.01m-6 3h4"/>',
        add:'<path d="M12 5v14M5 12h14"/>',
        settings:'<path d="M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="12" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'
      });
      const iconLabels=Object.freeze({folder:'Папка',work:'Работа',news:'Новости',person:'Личное',team:'Команда',star:'Избранное',
        art:'Арт',game:'Игры',idea:'Идеи',book:'Обучение',heart:'Сердце',home:'Дом',bell:'Уведомления',task:'Задачи',
        video:'Видео',chart:'Статистика',music:'Музыка',bot:'Боты'});
      const iconKey=value=>typeof value==='string' && Object.hasOwn(iconLabels,value)?value:'folder';
      function paintIcon(node,icon) {
        node.dataset.icon=icon;
        node.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[icon]+'</svg>';
      }
      function normalize(saved) {
        const folders = [];
        for (const raw of Array.isArray(saved?.folders) ? saved.folders.slice(0,40) : []) {
          const name = cleanName(raw?.name);
          if (!name || !/^[a-z0-9-]{1,60}$/i.test(raw?.id ?? '') || folders.some(f => f.id === raw.id)) continue;
          folders.push({ id:raw.id, name, icon:iconKey(raw.icon), chats:[...new Set((Array.isArray(raw.chats) ? raw.chats.slice(0,1500) : []).map(dialogId).filter(Boolean))] });
        }
        return { folders, active:saved?.active===unreadID || folders.some(f => f.id === saved?.active) ? saved.active : '' };
      }
      function load(uid) {
        try { return normalize(JSON.parse(localStorage.getItem(keyFor(uid)))); } catch { return normalize(null); }
      }
      const domNames = ['data-dialog-id','data-im-dialog-id','data-dialogid'];
      function domID(node, boundary) {
        for (; node && node !== boundary; node=node.parentElement) {
          for (const name of domNames) {
            const id=dialogId(node.getAttribute(name));
            if (id) return id;
          }
          // Native RecentItem's root carries :data-id="recentItem.dialogId".
          if(node.matches(wrap)) {
            const id=dialogId(node.getAttribute('data-id'));
            if(id)return id;
          }
          const chat=node.getAttribute('data-chat-id') ?? node.getAttribute('data-im-chat-id');
          if (/^[1-9]\d{0,14}$/.test(chat ?? '')) return 'chat'+chat;
        }
        return '';
      }
      function propsID(props) {
        return dialogId(props?.dialogId ?? props?.item?.dialogId ?? props?.recentItem?.dialogId ??
          props?.recent?.dialogId ?? props?.chat?.dialogId ?? props?.dialog?.dialogId);
      }
      function fromVnode(vnode, list, out, inherited='', depth=0) {
        if (!vnode || typeof vnode !== 'object' || depth>100) return;
        const element = vnode.el;
        if (element?.nodeType===1 && !list.contains(element) && !element.contains(list)) return;
        const component=vnode.component;
        const id=propsID(component?.props) || propsID(vnode.props) || inherited;
        if (id && element?.nodeType===1 && element.matches(item) && list.contains(element)) out.set(element,id);
        if (component?.subTree) fromVnode(component.subTree,list,out,id,depth+1);
        else if (Array.isArray(vnode.children)) for (const child of vnode.children) fromVnode(child,list,out,id,depth+1);
      }
      function readRows(list) {
        const identity=new Map();
        for(let n=list;n;n=n.parentElement) {
          const vnode=n._vnode ?? n.__vue_app__?._container?._vnode;
          if (vnode) { fromVnode(vnode,list,identity); if(identity.size) break; }
        }
        return Array.from(list.querySelectorAll(item)).filter(row=>!row.closest('.bb-folderextras')).map(row => {
          const surface=row.closest(wrap) ?? row;
          const direct=row.__vueParentComponent ?? row.__vue__;
          const owner=surface.__vueParentComponent ?? surface.__vue__;
          const id=domID(row,list) || identity.get(row) || propsID(direct?.props ?? direct?.$props) ||
            propsID(owner?.props ?? owner?.$props) || propsID(direct?.parent?.props);
          const heading=row.querySelector('.bx-im-list-recent-item__name,.bx-im-list-recent-item__title,.bx-im-list-recent-item__content_header');
          const name=heading?.getAttribute('title') || heading?.textContent?.trim() || '';
          return {row,surface,id,name};
        });
      }

      function chatGetters(uid) {
        try {
          const core=window.BX?.Messenger?.v2?.Application?.Core;
          return String(core?.getUserId())===uid ? core.getStore()?.getters : null;
        } catch { return null; }
      }
      function nativeStore(uid) {
        try {const core=window.BX?.Messenger?.v2?.Application?.Core;
          return String(core?.getUserId())===uid ? core.getStore() : null;
        } catch {return null;}
      }
      function modelRows(uid) {
        const result=new Map();
        try {
          const getters=chatGetters(uid);
          const rows=getters?.['recent/getRecentCollection'];
          const chatFor=getters?.['chats/get'];
          if(!Array.isArray(rows) || typeof chatFor!=='function') return result;
          const collection=nativeStore(uid)?.state?.chats?.collection;
          const all=[...rows];
          if(collection && typeof collection==='object') for(const [key,chat] of Object.entries(collection)) {
            const id=dialogId(chat?.dialogId ?? chat?.dialog_id ?? (/^chat\d+$/.test(key)?key:''));
            if(id)all.push({dialogId:id});
          }
          for(const row of all) {
            const id=dialogId(row?.dialogId);
            if(!id || result.has(id)) continue;
            const chat=chatFor(id,true);
            const title=chat?.name || chat?.title;
            if(typeof title==='string' && title.trim()) result.set(id,title.trim().slice(0,160));
          }
        } catch { /* Older Bitrix can still expose native visible rows. */ }
        return result;
      }



      // Read only via the portal's existing session. No storage of chat previews.
      function portalRead(owner,method,params) {
        return new Promise((resolve,reject)=>{
          if(!owner || composer.account(window)!==owner) {reject(Error('Account changed'));return;}
          const BX=window.BX, core=BX?.Messenger?.v2?.Application?.Core;
          const timer=setTimeout(()=>reject(Error('Timeout')),8000);
          const fail=()=>{clearTimeout(timer);reject(Error('Unavailable'));};
          const accept=response=>{
            clearTimeout(timer);
            try {
              if(composer.account(window)!==owner || !response || (typeof response.error==='function'?response.error():response.error)) throw Error();
              const data=typeof response.data==='function'?response.data():response;
              resolve(data?.result ?? data);
            } catch {fail();}
          };
          try {
            const client=String(core?.getUserId?.())===owner?core?.getRestClient?.():null;
            if(typeof client?.callMethod==='function') Promise.resolve(client.callMethod(method,params)).then(accept,fail);
            else if(typeof BX?.rest?.callMethod==='function') BX.rest.callMethod(method,params,accept);
            else fail();
          } catch {fail();}
        });
      }
      const shortText=(value,max=160)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
      function avatarURL(value) {
        if(typeof value==='object') value=value?.url;
        if(typeof value!=='string' || !value) return '';
        try {const url=new URL(value,location.origin);return url.origin===location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password?url.href:'';} catch{return '';}
      }
      function messagePreview(message) {
        if(!message || typeof message!=='object') return '';
        return shortText(message.text ?? message.message,200) || (message.file || message.files?.length || message.attach || message.params?.FILE_ID || message.params?.ATTACH?'Вложение':'');
      }
      const positiveId=(...values)=>values.map(Number).find(n=>Number.isSafeInteger(n)&&n>0&&n<Number.MAX_SAFE_INTEGER)||0;
      function nativeDetails(id) {
        const getters=chatGetters(uid);
        let chat=null,entry=null,user=null,message=null,last=0;
        try {
          chat=getters?.['chats/get']?.(id);
          if(/^\d+$/.test(id))user=getters?.['users/get']?.(Number(id));
          entry=getters?.['recent/get']?.(id) ?? (Array.isArray(getters?.['recent/getRecentCollection'])?getters['recent/getRecentCollection'].find(r=>dialogId(r?.dialogId)===id):null);
          last=positiveId(chat?.lastMessageId,chat?.last_message_id,entry?.messageId,entry?.message?.id);
          message=getters?.['recent/getMessage']?.(id) ?? entry?.message ?? (last?getters?.['messages/getById']?.(last):null);
          if(last && positiveId(message?.id)!==last)message=getters?.['messages/getById']?.(last)??message;
        } catch { /* Optional data varies by native version. */ }
        return {chat,entry,user,message,last};
      }
      function previewMessage(message) {
        if(!message || typeof message!=='object')return null;
        const date=new Date(message.date??message.dateCreate??'');
        return {id:positiveId(message.id),text:messagePreview(message),
          date:Number.isFinite(date.getTime())?date.toISOString():'',
          authorId:positiveId(message.authorId,message.author_id),
          isDeleted:message.isDeleted===true||message.params?.IS_DELETED==='Y',
          sending:message.sending===true,viewedByOthers:message.viewedByOthers===true};
      }
      function cachedDetails(id) {
        const {chat,entry,user,message,last}=nativeDetails(id);
        const remote=details.get(id) ?? {};
        const title=shortText(chat?.name || chat?.title || user?.name || entry?.title || remote.title || available.get(id));
        const avatar=avatarURL(chat?.avatar || user?.avatar || entry?.avatar || remote.avatar);
        const color=chat?.color || user?.color || entry?.avatar?.color || remote.color;
        const local=previewMessage(message);
        const p=local?.text||local?.isDeleted?local:remote.message??local;
        return {title,avatar,color:/^#[0-9a-f]{6}$/i.test(color??'')?color:'#557b98',
          preview:p?.text||'',message:p??null,
          last:positiveId(last,remote.last),native:Boolean(chat?.name||chat?.title),nativeRecent:Boolean(entry?.draft&&entry?.invitation&&message&&(local?.text||local?.isDeleted||!remote.message)&&(!last||positiveId(message.id)===last))};
      }
      async function hydrateMissing(id,owner) {
        if(!enabled || owner!==uid || composer.account(window)!==owner || hydrated.has(id)) return;
        hydrated.add(id);
        const existing=cachedDetails(id);
        let last=existing.last, expectedChatId=positiveId(nativeDetails(id).chat?.chatId);
        try {
          const chat=await portalRead(owner,'im.dialog.get',{DIALOG_ID:id});
          if(owner!==uid || composer.account(window)!==owner || !enabled)return;
          if(chat&&typeof chat==='object') {
            if(chat.dialog_id && dialogId(chat.dialog_id)!==id)return;
            const title=shortText(chat.name || chat.title);
            last=positiveId(chat.last_message_id,chat.lastMessageId,last);
            expectedChatId=positiveId(chat.id,chat.chat_id,expectedChatId);
            details.set(id,{...details.get(id),title:title||existing.title,avatar:avatarURL(chat.avatar)||existing.avatar,color:chat.color||existing.color,last});
            if(title)available.set(id,title);queue();
          }
        } catch { /* A missing metadata field must not prevent a permitted preview read. */ }
        if(!enabled||owner!==uid||composer.account(window)!==owner||existing.preview)return;
        try {
          // The portal may omit/zero last_message_id for a search-only chat.
          // Request the last page with a bounded limit even in that case.
          const params={DIALOG_ID:id,LIMIT:1};
          if(last)params.LAST_ID=last+1;
          const result=await portalRead(owner,'im.dialog.messages.get',params);
          if(owner!==uid || composer.account(window)!==owner || !enabled)return;
          if(expectedChatId && positiveId(result?.chat_id,result?.chatId) && positiveId(result?.chat_id,result?.chatId)!==expectedChatId)return;
          const source=result?.messages;
          const messages=(Array.isArray(source)?source:source&&typeof source==='object'?Object.values(source):[]).filter(m=>positiveId(m?.id)&&(!expectedChatId||!positiveId(m.chat_id,m.chatId)||positiveId(m.chat_id,m.chatId)===expectedChatId));
          const message=last?messages.find(m=>Number(m.id)===last):messages.reduce((a,m)=>!a||Number(m.id)>Number(a.id)?m:a,null);
          const preview=previewMessage(message);
          if(preview) {details.set(id,{...details.get(id),last:preview.id,message:preview});queue();}
        } catch { /* Portal permissions/version remain authoritative. */ }
      }
      function scheduleHydration(ids) {
        if(hydrationBusy || !uid || document.hidden)return;
        const id=ids.find(id=>!hydrated.has(id) && (!cachedDetails(id).title || !cachedDetails(id).preview));
        if(!id)return;
        hydrationBusy=true;const owner=uid;
        void hydrateMissing(id,owner).finally(()=>setTimeout(()=>{hydrationBusy=false;if(uid===owner && enabled)queue();},1000));
      }

      function unreadSnapshot(uid, folders, rows) {
        const getters=chatGetters(uid);
        const chatFor=getters?.['chats/get'];
        const domCounts=new Map(), mutedInDom=new Set(), totals=new Map(), titles=new Map();
        const knownIds=new Set(rows.map(entry=>entry.id).filter(Boolean));
        const nativeRecent=getters?.['recent/getRecentCollection'];
        if(Array.isArray(nativeRecent)) for(const row of nativeRecent) {
          const id=dialogId(row?.dialogId);if(id) knownIds.add(id);
        }
        for(const folder of folders) for(const id of folder.chats) knownIds.add(id);
        for(const entry of rows) {
          if(!entry.id) continue;
          const badge=entry.row.querySelector('.bx-im-list-recent-item__counter_number');
          if(!badge) continue;
          if(badge.closest('.--muted') || entry.row.classList.contains('--muted')) mutedInDom.add(entry.id);
          const text=badge.textContent.trim().replace(/\s/g,'');
          if(/^\d{1,9}\+?$/.test(text)) {
            const value=Math.min(100,Number.parseInt(text,10)+(text.endsWith('+')?1:0));
            domCounts.set(entry.id,Math.max(value,domCounts.get(entry.id)||0));
          }
        }
        const ids=[], notMuted=new Map();
        let total=0;
        for(const id of knownIds) {
          let chat;
          try { if(typeof chatFor==='function') chat=chatFor(id,true); } catch { /* No matching native model. */ }
          const mute=chat?.muteList;
          const known=Array.isArray(mute) && mute.every(member=>/^[1-9]\d{0,14}$/.test(String(member)));
          const muted=mutedInDom.has(id) || (known && mute.some(member=>String(member)===uid));
          const counter=chat?.counter;
          const value=Number.isSafeInteger(counter) && counter>=0 ? Math.min(100,counter) : domCounts.get(id)||0;
          // Use the same rule for the smart folder and its badge. If model mute
          // status is unavailable, only a native visible unmuted badge qualifies.
          const audible=muted ? 0 : known ? value : domCounts.get(id)||0;
          if(audible>0) {
            ids.push(id);
            const title=chat?.name || chat?.title;
            if(typeof title==='string' && title.trim()) titles.set(id,title.trim().slice(0,160));
          }
          notMuted.set(id,audible);total=Math.min(100,total+audible);
        }
        totals.set(unreadID,total);
        for(const folder of folders) totals.set(folder.id,Math.min(100,folder.chats.reduce((sum,id)=>sum+(notMuted.get(id)||0),0)));
        return {totals,ids,titles,notMuted};
      }

      const create=(tag,cls='',text='')=>{
        const node=document.createElement(tag); if(cls) node.className=cls; if(text) node.textContent=text; return node;
      };
      const btn=(text,action,cls='')=>{
        const node=create('button',cls,text); node.type='button'; node.addEventListener('click',action); return node;
      };
      const style=create('style');
      style.textContent=[
        '['+hidden+']{display:none!important}',
        '.bb-folderbar,.bb-folderbox,.bb-folderextras{color:var(--bb-chat-text,#172f43);font:13px/1.35 Arial,sans-serif}',

        '.bb-folderbar{box-sizing:border-box;position:relative;align-self:stretch;flex:0 0 70px;width:70px;min-width:70px;min-height:0;border-inline-end:1px solid var(--bb-chat-border,#dce5ed);background:var(--bb-chat-bg,#f1f5f9);color:var(--bb-chat-muted,#4b6176)}',
        '.bb-folderrailinner{position:absolute;inset:0;display:flex;flex-direction:column;align-items:stretch;min-height:0}',
        '.bb-foldertabs{display:flex;flex:1 1 auto;min-height:0;flex-direction:column;align-items:stretch;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-block:4px}',
        '.bb-foldercontrols{flex:none;padding:3px 0;border-top:1px solid var(--bb-chat-border,#dce5ed)}',
        '.bb-folderbar button,.bb-folderbox button,.bb-folderextras button{font:inherit;color:inherit;background:transparent;border:0;border-radius:6px;cursor:pointer;padding:7px;white-space:nowrap}',
        '.bb-folderbar button:hover,.bb-folderbox button:hover,.bb-folderextras button:hover{background:var(--bb-chat-hover,#e2eaf2)}',
        '.bb-folderbar button{display:flex;position:relative;flex:0 0 auto;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;min-height:57px;box-sizing:border-box;padding:4px 3px;border-radius:0;font:600 10.5px/1.15 Arial,sans-serif}',
        '.bb-foldercontrols button{min-height:38px;gap:1px}',
        '.bb-folderbar button[aria-pressed=true]{color:var(--bb-chat-link,#165e85);background:var(--bb-chat-raised,#dfeaf4)}',
        '.bb-folderbar button[aria-pressed=true]::before{content:"";position:absolute;inset-block:4px;inset-inline-start:0;width:2px;background:currentColor;border-radius:0 3px 3px 0}',
        '.bb-foldericon{position:relative;display:grid;place-items:center;width:25px;height:24px}',
        '.bb-foldericon svg{width:24px;height:24px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',
        '.bb-foldercontrols svg{width:17px;height:17px}',

        '.bb-folderlabel{max-width:100%;overflow:hidden;text-overflow:ellipsis}',
        '.bb-foldertabs [draggable=true]{cursor:grab}',
        '.bb-foldertabs .bb-folderdrag{opacity:.55;cursor:grabbing}',
        '.bb-foldertabs .bb-folderdrop-before{box-shadow:inset 0 2px var(--bb-chat-link,#2380ac)}',
        '.bb-foldertabs .bb-folderdrop-after{box-shadow:inset 0 -2px var(--bb-chat-link,#2380ac)}',
        '.bb-foldericons{margin:0;padding:0;border:0;min-inline-size:0}',
        '.bb-foldericons legend{padding:0 0 7px;color:var(--bb-chat-muted,#485e70);font-size:12px;font-weight:600}',
        '.bb-foldericon-grid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:5px}',
        '.bb-folderbox .bb-foldericon-grid button{display:grid;place-items:center;height:35px;min-width:0;padding:0;border-radius:7px;border-color:transparent;background:var(--bb-chat-raised,#f1f5f9)}',
        '.bb-folderbox .bb-foldericon-grid button:hover{background:var(--bb-chat-hover,#e2eaf2)}',
        '.bb-folderbox .bb-foldericon-grid button[aria-pressed=true]{color:var(--bb-chat-link,#126393);background:var(--bb-chat-raised,#e9f4fc);border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor}',
        '.bb-folderbox .bb-foldericon-grid svg,.bb-foldernav-icon svg,.bb-folderpicker-avatar svg,.bb-folder-preview-icon svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',

        '.bb-foldercount{position:absolute;inset-block-start:-4px;inset-inline-start:17px;display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:20px;background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 10px/1 Arial,sans-serif;box-shadow:0 0 0 1px var(--bb-chat-bg,#f1f5f9)}',
        '.bb-foldercount[hidden],.bb-foldercontrols button[hidden]{display:none!important}',
        '.bb-folderbar button:focus-visible,.bb-folderbox button:focus-visible,.bb-folderextras button:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
        '.page__workarea-content > div:has(> .bx-im-messenger__container .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__container:has(.bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_container:has(> .bx-im-messenger__layout_content > .bb-folderbar:not([hidden])),.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
        '.bx-im-messenger__layout_content:has(> .bb-folderbar:not([hidden])){display:flex!important}',
        '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list{flex:1 1 0%!important;inline-size:auto!important;min-inline-size:0!important;max-inline-size:none!important}',
        '.bx-im-messenger__layout_content > .bb-folderbar:not([hidden]) ~ .bx-im-messenger__content_container.--with-list :is(.bx-im-content-default-chat__container,.bx-im-content-chat__container,.bx-im-embedded-chat-start__container){box-sizing:border-box;inline-size:100%!important;min-inline-size:0!important;max-inline-size:none!important}',
        '.bb-folderextras{padding:9px 10px;color:var(--bb-chat-muted,#485e70);display:grid;gap:3px}',
        '.bb-folderextras button{text-align:start;overflow:hidden;text-overflow:ellipsis}',
        '.bb-folderextras .bb-folder-native-card{min-width:0;cursor:pointer}',
        '.bb-folderextras:has(.bb-folder-native-card){padding:0;gap:0}',
        '.bb-folder-native-card:focus-visible{outline:2px solid var(--bb-chat-link,#17699a);outline-offset:-2px}',
        '.bb-folderextras .bb-folderchat{display:flex;align-items:center;width:100%;min-height:60px;gap:10px;padding:8px;box-sizing:border-box}',
        '.bb-folderchat-avatar{width:42px;height:42px;flex:0 0 42px;border-radius:50%;display:grid;place-items:center;overflow:hidden;color:#fff;font-weight:700;font-size:15px;position:relative}',
        '.bb-folderchat-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
        '.bb-folderchat-copy{display:grid;gap:4px;flex:1;min-width:0}',
        '.bb-folderchat-title,.bb-folderchat-preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}',
        '.bb-folderchat-title{color:var(--bb-chat-text,#172f43);font-weight:600}',
        '.bb-folderchat-preview,.bb-folderchat-date{color:var(--bb-chat-muted,#485e70);font-size:12px}',
        '[data-betterbitrix-compact-chat-list] .bb-folderchat-date{display:none}',
        '.bb-folderchat-badge{background:var(--bb-alt-action,#06749d);color:var(--bb-alt-ink,#fff);font:700 11px/1 Arial,sans-serif;border-radius:16px;padding:4px 6px}',
        '[data-betterbitrix-compact-chat-list] .bb-folderextras .bb-folderchat{padding:6px;justify-content:center;position:relative}',
        '[data-betterbitrix-compact-chat-list] .bb-folderchat-copy{display:none}',
        '[data-betterbitrix-compact-chat-list] .bb-folderchat-badge{position:absolute;inset:1px 2px auto auto}',
        '.bb-folderbox{--bb-fm-accent:var(--bb-chat-link,#165e85);--bb-fm-line:var(--bb-chat-border,#dce5ed);--bb-fm-surface:var(--bb-chat-panel,#fff);--bb-fm-muted:var(--bb-chat-muted,#485e70);box-sizing:border-box;width:min(890px,calc(100vw - 32px));height:min(740px,calc(100vh - 40px));max-width:none;max-height:none;padding:0;border:1px solid var(--bb-fm-line);border-radius:16px;background:var(--bb-fm-surface);box-shadow:0 24px 80px #0006;overflow:hidden;font:14px/1.35 Arial,sans-serif}',
        '.bb-folderbox[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}',
        '[data-betterbitrix-chat-theme="dark"] .bb-folderbox{color-scheme:dark}',
        '.bb-folderbox::backdrop{background:#10182085}',
        '.bb-folderbox *{box-sizing:border-box}',
        '.bb-folderbox h2,.bb-folderbox h3,.bb-folderbox p{margin:0}',
        '.bb-folderbox h2{font:700 20px/1.2 Arial,sans-serif;letter-spacing:-.3px}',
        '.bb-folderbox h3{font:700 15px/1.25 Arial,sans-serif}',
        '.bb-folderbox p{color:var(--bb-fm-muted)}',
        '.bb-folderbox button{border:1px solid var(--bb-fm-line);font-weight:600;border-radius:8px;min-height:34px;padding:7px 12px}',
        '.bb-folderbox [hidden]{display:none!important}.bb-folderbox button:disabled{opacity:.42;cursor:default}',
        '.bb-folderbox input:not([type=checkbox]){padding:10px 12px;border:1px solid var(--bb-fm-line);border-radius:8px;background:var(--bb-fm-surface);color:inherit;font:inherit;min-width:0;width:100%;height:40px}',
        '.bb-folderbox input::placeholder{color:var(--bb-fm-muted);opacity:.85}',
        '.bb-folderbox input:focus-visible{outline:2px solid var(--bb-fm-accent);outline-offset:1px}',
        '.bb-folderbox .bb-folderheader{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:17px 22px;border-bottom:1px solid var(--bb-fm-line)}',
        '.bb-folderheader p{font-size:12px;margin-top:3px}',
        '.bb-folderbox .bb-folderclose{width:36px;height:36px;font:400 25px/1 Arial,sans-serif;padding:0;border:0;color:var(--bb-fm-muted)}',
        '.bb-folderbody{display:grid;grid-template-columns:minmax(180px,235px) minmax(0,1fr);min-height:0;overflow:hidden}',
        '.bb-foldernav{display:flex;flex-direction:column;min-height:0;gap:10px;padding:15px 12px;background:var(--bb-chat-bg,#f3f6fa);border-right:1px solid var(--bb-fm-line)}',
        '.bb-foldernav h3{padding:2px 6px;font-size:12px;color:var(--bb-fm-muted)}',
        '.bb-foldernavlist{display:flex;flex:1;min-height:0;flex-direction:column;gap:4px;overflow:auto;scrollbar-width:thin;padding:2px}',
        '.bb-folderbox .bb-foldernavitem{width:100%;display:flex;align-items:center;gap:10px;text-align:left;border:1px solid transparent;padding:8px;min-height:48px;white-space:normal}',
        '.bb-folderbox .bb-foldernavitem[aria-pressed=true]{background:var(--bb-chat-raised,#e2edf7);color:var(--bb-chat-text,#172f43);border-color:var(--bb-fm-accent)}',
        '.bb-folderbox .bb-foldernavitem[aria-pressed=true] .bb-foldernav-icon{color:var(--bb-fm-accent)}',
        '.bb-foldernav-icon{width:28px;height:28px;display:grid;place-items:center;flex:none;color:var(--bb-fm-muted)}',
        '.bb-foldernav-copy{display:grid;min-width:0;gap:2px;flex:1}',
        '.bb-foldernav-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600}',
        '.bb-foldernav-copy small{color:var(--bb-fm-muted);font-size:11px;font-weight:400}',
        '.bb-folderbox .bb-foldernew{display:flex;align-items:center;justify-content:center;gap:8px;color:var(--bb-fm-accent);border:1px dashed var(--bb-fm-line);min-height:38px;flex:none;background:var(--bb-fm-surface)}',
        '.bb-foldernew[aria-pressed=true]{border-style:solid!important;box-shadow:inset 0 0 0 1px var(--bb-fm-accent)}',
        '.bb-foldernav .bb-folderorder{display:flex;gap:6px;flex:none}',
        '.bb-folderorder button{flex:1;padding:6px 5px}',
        '.bb-foldersystem{border-top:1px solid var(--bb-fm-line);padding:10px 6px 0;font-size:11px;color:var(--bb-fm-muted);line-height:1.45}',
        '.bb-foldersystem strong{display:block;color:var(--bb-chat-text,#172f43);font-size:12px;margin-bottom:3px}',
        '.bb-folderdetail{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden;padding:18px 22px 12px;gap:13px}',
        '.bb-folderdetail-header{display:flex;align-items:center;gap:12px}',
        '.bb-folderbox .bb-folder-preview-icon{display:flex;align-items:center;justify-content:center;gap:7px;min-width:66px;height:40px;padding:5px 10px;background:var(--bb-chat-raised,#e8f1f8);color:var(--bb-fm-accent);border-radius:8px;flex:none}',
        '.bb-folder-preview-icon::after{content:"";width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin-top:-3px}',
        '.bb-folder-preview-icon[aria-expanded=true]{border-color:var(--bb-fm-accent)!important}',
        '.bb-folder-preview-icon svg{width:25px;height:25px}',
        '.bb-folderdetail-header p{margin-top:3px;font-size:12px}',
        '.bb-folderidentity{display:grid;grid-template-columns:74px minmax(0,1fr);gap:10px;align-items:end}',
        '.bb-folderidentity > div{display:grid;gap:6px;min-width:0}',
        '.bb-folderidentity label{font-size:12px;color:var(--bb-fm-muted);font-weight:600}',
        '.bb-folderchat-section{display:flex;flex-direction:column;flex:1;min-height:0;gap:7px}',
        '.bb-folderchat-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}',
        '.bb-folderchat-heading > span.bb-folderchosen{margin-left:auto}',
        '.bb-folderchat-heading .bb-folderchosen{font-size:12px;color:var(--bb-fm-accent);font-weight:600;white-space:nowrap}',
        '.bb-folderbox .bb-folderchosen[aria-pressed=true]{background:var(--bb-chat-raised,#e8f1f8);border-color:var(--bb-fm-accent)}',
        '.bb-foldersearch{position:relative;display:flex;align-items:center}',
        '.bb-foldersearch svg{position:absolute;left:11px;width:18px;height:18px;stroke:var(--bb-fm-muted);fill:none;stroke-width:1.8;pointer-events:none}',
        '.bb-folderbox .bb-foldersearch input{padding-left:36px}',
        '.bb-folderresults{flex:1;min-height:0;border:1px solid var(--bb-fm-line);border-radius:10px;overflow:hidden;background:var(--bb-fm-surface)}',
        '.bb-folderpick{overflow:auto;height:100%;padding:4px;scrollbar-width:thin}',
        '.bb-folderpick label{display:flex;align-items:center;gap:10px;padding:7px 9px;min-height:43px;border-radius:7px;cursor:pointer;margin:1px 0;overflow-wrap:anywhere}',
        '.bb-folderpick label:hover{background:var(--bb-chat-hover,#edf2f7)}',
        '.bb-folderpick label:has(input:checked){background:var(--bb-chat-raised,#e9f2f9)}',
        '.bb-folderpick label:has(input:checked)+label:not(:has(input:checked)){border-top:1px solid var(--bb-fm-line);margin-top:6px}',
        '.bb-folderpick label:focus-within{outline:2px solid var(--bb-fm-accent);outline-offset:-2px}',
        '.bb-folderpick input{flex:none;width:17px;height:17px;margin:0;accent-color:var(--bb-alt-action,#2177a4);cursor:pointer}',
        '.bb-folderpicker-avatar{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:50%;width:30px;height:30px;flex:none;color:var(--bb-fm-accent);background:var(--bb-chat-raised,#dceaf5)}',
        '.bb-folderpicker-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
        '.bb-folderpick p{padding:15px 10px;text-align:center}',
        '.bb-folderhelp{min-height:16px;font-size:11px;color:var(--bb-fm-muted)}',
        '.bb-folderbox .bb-folderfooter{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid var(--bb-fm-line);background:var(--bb-fm-surface)}',
        '.bb-folderfooter .bb-folderfeedback{flex:1 0 100%;font-size:12px;color:var(--bb-fm-muted)}',
        '.bb-folderfooter .bb-folderfeedback:empty{display:none}',
        '.bb-folderfooter .bb-folderguard{display:flex;flex:1 0 100%;gap:8px;align-items:center;flex-wrap:wrap}',
        '.bb-folderguard p{flex:1;font-size:12px}',
        '.bb-folderfooter .bb-folder-spacer{flex:1}',
        '.bb-folderbox button.bb-folderapply{background:var(--bb-alt-action,#2177a4);color:var(--bb-alt-ink,#fff);border-color:transparent;min-width:112px}',
        '.bb-folderbox button.bb-folderapply:hover{background:var(--bb-alt-action-hover,#17648d)}',
        '.bb-folderbox .bb-folderremove{color:#b43e42;border-color:transparent}',
        '[data-betterbitrix-chat-theme="dark"] .bb-folderbox .bb-folderremove{color:#ffaaa8}',
        '.bb-folder-native-results{height:100%;min-height:0;overflow:hidden}',
        '.bb-folder-native-results[hidden],.bb-folderpick[hidden]{display:none!important}',
        '.bb-folder-native-results > .bx-im-scroll-with-gradient__container{height:100%;max-height:100%}',
        '.bb-folder-native-results .bx-im-chat-search__container{height:auto;min-height:0}',
        '.bb-folder-native-results .bx-im-search-item__container{min-height:48px}',
        '@media(max-height:650px){.bb-folderbox{height:calc(100vh - 20px)}.bb-folderdetail{padding:12px 16px;gap:8px}.bb-folderheader{padding:12px 18px!important}.bb-foldericon-grid{gap:3px}.bb-folderbox .bb-foldericon-grid button{height:30px}.bb-folderfooter{padding:9px 16px!important}}',
        '@media(max-width:720px){.bb-folderbody{grid-template-columns:165px minmax(0,1fr)}.bb-folderdetail{padding-inline:12px}.bb-foldernav{padding-inline:7px}.bb-foldericon-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}',
        '.bb-folderbar[hidden],.bb-folderextras[hidden]{display:none!important}'
      ].join('\n');
      (document.head ?? document.documentElement).append(style);

      let enabled=read(chatFoldersEnabledKey)!==false;
      let list=null, root=null, controller=null, uid=null, state=normalize(null);
      let rows=[], available=new Map(), details=new Map(), hydrated=new Set(), hydrationBusy=false, renderStamp='', extrasStamp='', pending=0;
      let editor=null, opener=null, tabFocus=null;
      const tabs=create('div','bb-foldertabs'); tabs.setAttribute('aria-label','Папки чатов');
      const bar=create('nav','bb-folderbar'); bar.setAttribute('aria-label','Папки BetterBitrix');
      const more=tile('Править','settings',()=>openEditor(state.folders.find(f=>f.id===state.active)?.id || state.folders[0]?.id || null),'bb-folderset');
      more.title='Управление папками';more.setAttribute('aria-label',more.title);
      const add=tile('Создать','add',()=>openEditor(null),'bb-folderadd');
      add.title='Создать папку';add.setAttribute('aria-label',add.title);
      const rail=create('div','bb-folderrailinner');
      const controls=create('div','bb-foldercontrols');controls.append(add,more);
      rail.append(tabs,controls);bar.append(rail);
      const extras=create('div','bb-folderextras');
      const extraApps=new Map();
      function clearExtras(){for(const app of extraApps.values()){try{app.unmount();}catch{}}extraApps.clear();extras.replaceChildren();extrasStamp='';}

      function save(next) {
        if(!uid || composer.account(window)!==uid) return false;
        const value=normalize(next);
        try { localStorage.setItem(keyFor(uid),JSON.stringify(value)); } catch { return false; }
        state=value; renderStamp=''; refresh(); return true;
      }
      function select(id) {
        tabFocus=id;
        if(!save({...state,active:id})) refresh();
      }


      function tile(label,icon,activate,cls='') {
        const button=btn('',activate,cls);
        const graphic=create('span','bb-foldericon');graphic.setAttribute('aria-hidden','true');
        paintIcon(graphic,icon);
        button.append(graphic,create('span','bb-folderlabel',label));
        return button;
      }

      let dragging=null;
      function clearDropMark() {
        for(const node of tabs.querySelectorAll('.bb-folderdrop-before,.bb-folderdrop-after'))
          node.classList.remove('bb-folderdrop-before','bb-folderdrop-after');
      }
      function clearDrag() {
        dragging?.node.classList.remove('bb-folderdrag');
        dragging=null;clearDropMark();
      }
      function bindDrag(button,id) {
        button.draggable=true;
        button.addEventListener('dragstart',event=>{
          if(!enabled || !uid || composer.account(window)!==uid || !event.dataTransfer){event.preventDefault();return;}
          clearDrag();dragging={id,owner:uid,node:button};
          event.dataTransfer.effectAllowed='move';
          event.dataTransfer.setData('text/plain','BetterBitrix');
          button.classList.add('bb-folderdrag');
        });
        button.addEventListener('dragend',clearDrag);
      }
      function dropTarget(event) {
        const node=event.target instanceof Element ? event.target.closest('button[data-folder-id]') : null;
        const id=node?.dataset.folderId;
        if(!enabled || !dragging || dragging.owner!==uid || !id || id===unreadID || id===dragging.id || !tabs.contains(node)) return null;
        const box=node.getBoundingClientRect();
        return {node,id,after:event.clientY>=box.top+box.height/2};
      }
      tabs.addEventListener('dragover',event=>{
        if(!dragging) return;
        const target=dropTarget(event);
        clearDropMark();
        if(!target) return;
        event.preventDefault();
        if(event.dataTransfer) event.dataTransfer.dropEffect='move';
        target.node.classList.add(target.after?'bb-folderdrop-after':'bb-folderdrop-before');
        const box=tabs.getBoundingClientRect();
        if(event.clientY>box.bottom-18) tabs.scrollTop+=8;
        if(event.clientY<box.top+18) tabs.scrollTop-=8;
      });
      tabs.addEventListener('dragleave',event=>{if(!tabs.contains(event.relatedTarget))clearDropMark();});
      tabs.addEventListener('drop',event=>{
        if(!dragging) return;
        event.preventDefault();
        const target=dropTarget(event);
        const from=dragging.id;
        clearDrag();
        if(!target) return;
        const folder=state.folders.find(f=>f.id===from);
        const folders=state.folders.filter(f=>f.id!==from);
        const index=folders.findIndex(f=>f.id===target.id);
        if(!folder||index<0) return;
        folders.splice(index+(target.after?1:0),0,folder);
        if(folders.some((f,i)=>f!==state.folders[i])) save({...state,folders});
      });

      function renderBar() {
        const stamp=JSON.stringify([state.active,state.folders.map(f=>[f.id,f.name,f.icon])]);
        if(stamp===renderStamp) return;
        const focused=tabs.contains(document.activeElement);
        clearDrag();renderStamp=stamp;tabs.replaceChildren();
        for(const f of [{id:'',name:'Все чаты'},{id:unreadID,name:'Непрочитанное',icon:'unread'},...state.folders]) {
          const button=tile(f.name,f.id?f.icon:'chats',()=>select(f.id));button.title=f.name;
          if(f.id){const badge=create('span','bb-foldercount');badge.hidden=true;badge.setAttribute('aria-hidden','true');button.querySelector('.bb-foldericon').append(badge);}
          button.dataset.folderId=f.id;
          button.setAttribute('aria-pressed',String(f.id===state.active));
          if(f.id && f.id!==unreadID) {bindDrag(button,f.id);button.addEventListener('contextmenu',event=>{event.preventDefault();openEditor(f.id);});}
          tabs.append(button);
          if((focused || tabFocus===f.id) && f.id===state.active) {if(focused) button.focus({preventScroll:true});button.scrollIntoView({block:'nearest',inline:'nearest'});}
        }
        more.hidden=!state.folders.length;
      }


      function syncUnread() {
        if(!uid || composer.account(window)!==uid) return null;
        const snapshot=unreadSnapshot(uid,state.folders,rows);
        const counts=snapshot.totals;
        [...tabs.children].forEach(button=>{
          const badge=button.querySelector('.bb-foldercount');
          if(!badge) return;
          const name=button.title;
          const count=counts.get(button.dataset.folderId)||0;
          const value=count>99?'99+':count?String(count):'';
          if(badge.textContent!==value) badge.textContent=value;
          badge.hidden=!count;
          const label=value ? name+', непрочитанных: '+value : name;
          if(button.getAttribute('aria-label')!==label) button.setAttribute('aria-label',label);
        });
        return snapshot;
      }

      function currentChat() {
        const sidebarRoot=root ?? document.querySelector(sidebar);
        const chatPane=sidebarRoot?.parentElement?.querySelector('.bx-im-messenger__content_container');
        const inputs=chatPane ? composer.composers(document).filter(node=>chatPane.contains(node)) : [];
        const header=chatPane?.querySelector('.bx-im-chat-header__container,.bx-im-chat-header__title');
        const contextNode=inputs.length===1?inputs[0]:header;
        if(!contextNode || !uid)return null;
        const current=composer.context(window,contextNode,false);
        const raw=current?.startsWith(uid+':')?current.slice(uid.length+1):'';
        let id=dialogId(raw.replace(/^room:/,'chat'));
        if(!id)return null;
        if(raw.startsWith('room:')) {
          // Prefer the model's canonical dialog ID (a private chat can have a room ID too).
          try {
            const chat=chatGetters(uid)?.['chats/get']?.(id,true);
            const canonical=dialogId(chat?.dialogId ?? chat?.dialog_id);
            if(canonical)id=canonical;
            else if(!chat || !['chat','channel','openChannel','group','open','sonetGroup','crm'].includes(chat.type))return null;
          }catch{return null;}
        }
        const heading=chatPane.querySelector('.bx-im-chat-header__title .bx-im-chat-title__text, .bx-im-chat-header__container .bx-im-chat-title__text');
        const title=shortText(heading?.getAttribute('title')||heading?.textContent||cachedDetails(id).title);
        return {id,title:title||'Чат '+id};
      }
      function model() {
        const map=modelRows(uid);
        for(const row of rows) if(row.id && row.name) map.set(row.id,row.name.slice(0,160));
        const current=currentChat();
        if(current && !map.has(current.id))map.set(current.id,current.title);
        for(const [id,title] of map) available.set(id,title);
        return map;
      }

      async function openChat(id, owner, control) {
        if(composer.account(window)!==owner) return;
        const native=rows.find(entry=>entry.id===id);
        if(native) { native.row.click();return; }
        try {
          const BX=window.BX;
          const loaded=await BX?.Runtime?.loadExtension?.('im.public');
          if(composer.account(window)!==owner) return;
          const api=loaded?.Messenger;
          if(typeof api?.openChat==='function') { await api.openChat(id);return; }
          if(typeof BX?.IM?.openMessenger==='function'){BX.IM.openMessenger(id);return;}
        } catch { /* Do not navigate to a guessed URL. */ }
        if(control.isConnected) control.textContent='Открой этот чат через поиск Битрикса';
      }

      // RecentItem is the exact native component used by RecentList. Keep its
      // template and all child components; supply local data only for dialogs
      // not in the native recent model, without inserting fake store records.
      function mountNativeCard(id,card,owner,host,fallback) {
        const BX=window.BX,native=BX?.Messenger?.v2?.Component?.List?.RecentItem;
        const Vue=BX?.Vue3?.BitrixVue,store=nativeStore(owner);
        if(!card.native || !native?.components?.MessageText || !native.components.MessageStatus || typeof Vue?.createApp!=='function'||!store)return false;
        const {entry,message,last}=nativeDetails(id);
        const actual=card.nativeRecent && entry && message;
        const itemData=actual?entry:{dialogId:id,messageId:card.message?.id||last||0,draft:{text:'',date:null},invitation:{isActive:false},pinned:false,unread:false,liked:false};
        const msg=card.message;
        const localMessage={id:msg?.id||0,text:msg?.text||'',authorId:msg?.authorId||0,isDeleted:Boolean(msg?.isDeleted),sending:Boolean(msg?.sending),viewedByOthers:Boolean(msg?.viewedByOthers)};
        const localDate=msg?.date?new Date(msg.date):null;
        const adaptChild=(component,computed)=>({...component,computed:{...component.computed,...computed}});
        const recentComponent=actual?native:{
          ...native,name:'BetterBitrixFolderRecentItem',
          components:{...native.components,
            MessageStatus:adaptChild(native.components.MessageStatus,{message:()=>localMessage}),
            MessageText:adaptChild(native.components.MessageText,{
              message:()=>localMessage,
              messageText(){
                if(!this.showLastMessage)return this.hiddenMessageText;
                if(localMessage.isDeleted)return this.loc('IM_LIST_RECENT_DELETED_MESSAGE');
                if(!localMessage.text)return this.hiddenMessageText;
                try{return BX.Messenger.v2.Lib.Parser.purifyText(localMessage.text)||this.hiddenMessageText;}catch{return localMessage.text;}
              }
            })
          },
          computed:{...native.computed,message:()=>localMessage,itemDate:()=>localDate,
            formattedDate(){return localDate?this.formatDate(localDate):'';}}
        };
        let app;
        const recover=()=>queueMicrotask(()=>{
          if(extraApps.get(host)!==app)return;
          extraApps.delete(host);try{app.unmount();}catch{}
          if(host.isConnected&&uid===owner)host.replaceWith(fallback);
        });
        try {
          app=Vue.createApp({name:'BetterBitrixFolderRecentHost',components:{FolderRecentItem:recentComponent},
            data:()=>({entry:itemData}),template:'<FolderRecentItem :item="entry" />'});
          app.config.unwrapInjectedRef=true;app.config.errorHandler=recover;
          extraApps.set(host,app);app.use(store).mount(host);
          if(!host.querySelector(item)){extraApps.delete(host);try{app.unmount();}catch{}return false;}
          host.addEventListener('click',()=>void openChat(id,owner,host));
          host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void openChat(id,owner,host);}});
          return true;
        } catch {extraApps.delete(host);try{app?.unmount();}catch{}return false;}
      }

      function applyRows(snapshot) {
        const smart=state.active===unreadID;
        if(smart && snapshot) for(const [id,title] of snapshot.titles) available.set(id,title);
        const folder=smart?{id:unreadID,chats:snapshot?.ids ?? []}:state.folders.find(f=>f.id===state.active);
        const members=folder ? new Set(folder.chats) : null;
        const searchPanel=root?.querySelector(search);
        const searching=searchPanel?.getClientRects().length>0;
        for(const row of rows) {
          const excluded=Boolean(uid && members && !searching && !members.has(row.id));
          row.surface.toggleAttribute(hidden,excluded);
        }
        bar.hidden=!uid || searching;
        const rendered=new Set(rows.map(r=>r.id).filter(Boolean));
        const missing=members && !searching ? folder.chats.filter(id=>!rendered.has(id)) : [];
        const cards=missing.map(id=>[id,cachedDetails(id),snapshot?.notMuted?.get(id)||0]);
        const stamp=JSON.stringify([uid,folder?.id,searching,folder?.chats.length,cards]);
        if(stamp!==extrasStamp) {
          clearExtras();extrasStamp=stamp;
          if(folder && !searching && !folder.chats.length) extras.append(create('p','',smart?'Нет непрочитанных сообщений.':'В папке пока нет чатов.'));
          if(folder && !searching && missing.length) {
            for(const [id,card,count] of cards) {
              const owner=uid,title=card.title || 'Чат '+id;
              const link=btn('',()=>void openChat(id,owner,link),'bb-folderchat');
              link.title=title;link.dataset.dialogId=id;link.setAttribute('aria-label',title);
              const avatar=create('span','bb-folderchat-avatar',title.slice(0,2).toLocaleUpperCase());
              avatar.style.backgroundColor=card.color;
              if(card.avatar) {
                const img=create('img');img.alt='';img.src=card.avatar;avatar.append(img);
                img.addEventListener('error',()=>img.remove(),{once:true});
              }
              const copy=create('span','bb-folderchat-copy');
              copy.append(create('span','bb-folderchat-title',title));
              if(card.preview)copy.append(create('span','bb-folderchat-preview',card.preview));
              link.append(avatar,copy);
              if(card.message?.date) {
                const date=new Date(card.message.date);
                if(Number.isFinite(date.getTime())) {
                  const time=create('span','bb-folderchat-date',new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(date));
                  time.title=date.toLocaleString();link.append(time);
                }
              }
              if(count)link.append(create('span','bb-folderchat-badge',count>99?'99+':String(count)));
              const host=create('div','bb-folder-native-card');
              host.dataset.dialogId=id;host.tabIndex=0;host.setAttribute('role','button');host.setAttribute('aria-label',title);
              extras.append(host);
              if(!mountNativeCard(id,card,owner,host,link))host.replaceWith(link);
            }
          }
        }
        extras.hidden=!uid || searching || !extras.childElementCount;
        if(!searching && members) scheduleHydration(missing);
      }

      function refresh() {
        pending=0;
        if(!enabled) {
          clearDrag();editor?.close();controller?.disconnect();controller=null;
          for(const row of rows) row.surface.removeAttribute(hidden);
          rows=[];list=null;root=null;bar.remove();clearExtras();extras.remove();
          return;
        }
        const activeList=document.querySelector(sidebar+' '+recent);
        const activeRoot=activeList?.closest(sidebar);
        const nextUser=composer.account(window);
        if(nextUser!==uid) {
          editor?.close();uid=nextUser;state=uid?load(uid):normalize(null);
          available.clear();details.clear();hydrated.clear();renderStamp='';clearExtras();
        }
        if(activeList!==list || activeRoot!==root || (activeList && !bar.isConnected)) {
          controller?.disconnect();
          for(const row of rows) row.surface.removeAttribute(hidden);
          rows=[];bar.remove();clearExtras();extras.remove();list=activeList;root=activeRoot;
          if(!list || !root) return;
          root.before(bar);
          const target=list.querySelector('.bx-im-list-recent__scroll-container') ?? list;
          target.prepend(extras);
          controller=new MutationObserver(records=>{
            if(records.some(r=>!bar.contains(r.target)&&!extras.contains(r.target)&&!editor?.contains(r.target))) queue();
          });
          controller.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:[...domNames,'data-id','data-chat-id','data-im-chat-id','style','class','hidden']});
        }
        if(!list) return;
        rows=readRows(list);
        if(uid && (state.active || editor?.open)) model();
        renderBar();applyRows(syncUnread());
      }
      function queue(){if(!pending) pending=requestAnimationFrame(refresh);}
      function openEditor(id) {
        if(!uid || !list || editor?.open) return;
        const owner=uid;
        rows=readRows(list);
        const known=model();
        opener=document.activeElement;
        const modal=create('dialog','bb-folderbox');editor=modal;
        const title=create('h2','','Папки чатов');
        title.id='bb-folder-editor-heading';modal.setAttribute('aria-labelledby',title.id);
        const chooser=create('select');chooser.hidden=true;chooser.tabIndex=-1;chooser.setAttribute('aria-hidden','true');
        const folderName=create('input');folderName.maxLength=40;folderName.placeholder='Например, Работа';folderName.setAttribute('aria-label','Название папки');
        const filter=create('input');filter.type='search';filter.placeholder='Найти чат';filter.setAttribute('aria-label','Найти чат для папки');
        const pick=create('div','bb-folderpick');
        const count=create('span','bb-folderchosen');count.setAttribute('aria-live','polite');
        const help=create('p','bb-folderhelp','Введи название чата или сотрудника.');
        const nativeHost=create('div','bb-folder-native-results');nativeHost.hidden=true;
        const feedback=create('p','bb-folderfeedback');feedback.setAttribute('role','status');
        let draft=new Set(), confirming=false,draftIcon='folder',selectedOnly=false,lastPicked='';
        let nativeApp=null,nativeVm=null,nativeLoading=false,nativeEpoch=0,nativeFailed=false;


        const previewIcon=btn('',()=>toggleIcons(iconPicker.hidden),'bb-folder-preview-icon');
        previewIcon.setAttribute('aria-label','Выбрать иконку папки');previewIcon.setAttribute('aria-expanded','false');
        previewIcon.setAttribute('aria-controls','bb-folder-icon-picker');
        const detailTitle=create('h3','','Новая папка');
        const detailHint=create('p','','Название, иконка и чаты в одной папке.');
        const folderNav=create('div','bb-foldernavlist');
        const createFolder=btn('+  Новая папка',()=>requestEdit(''),'bb-foldernew');
        const selectedToggle=btn('Только выбранные',()=>{
          if(filter.value.trim())return;
          selectedOnly=!selectedOnly;showItems();
        },'bb-folderchosen');selectedToggle.setAttribute('aria-pressed','false');
        const iconPicker=create('fieldset','bb-foldericons');iconPicker.id='bb-folder-icon-picker';iconPicker.hidden=true;
        function toggleIcons(open){iconPicker.hidden=!open;previewIcon.setAttribute('aria-expanded',String(open));}
        iconPicker.append(create('legend','','Иконка папки'));
        const iconGrid=create('div','bb-foldericon-grid');iconPicker.append(iconGrid);
        function chooseIcon(value) {
          draftIcon=iconKey(value);paintIcon(previewIcon,draftIcon);
          for(const control of iconGrid.children) control.setAttribute('aria-pressed',String(control.dataset.iconChoice===draftIcon));
        }
        for(const [key,label] of Object.entries(iconLabels)) {
          const control=btn('',()=>{chooseIcon(key);toggleIcons(false);previewIcon.focus();});
          control.title=label;control.setAttribute('aria-label',label);control.dataset.iconChoice=key;
          paintIcon(control,key);iconGrid.append(control);
        }
        const actions=create('footer','bb-folderfooter');
        const order=create('div','bb-folderorder');
        const countLabel=n=>n+' '+(n%100>=11&&n%100<=14?'чатов':n%10===1?'чат':n%10>=2&&n%10<=4?'чата':'чатов');
        function renderFolderNav(){
          folderNav.replaceChildren(...state.folders.map(f=>{
            const row=btn('',()=>requestEdit(f.id),'bb-foldernavitem');
            row.dataset.folderTarget=f.id;row.title=f.name;row.setAttribute('aria-pressed',String(f.id===chooser.value));
            const icon=create('span','bb-foldernav-icon');paintIcon(icon,f.icon);
            const copy=create('span','bb-foldernav-copy');copy.append(create('strong','',f.name),create('small','',countLabel(f.chats.length)));
            row.append(icon,copy);return row;
          }));
          createFolder.setAttribute('aria-pressed',String(!chooser.value));
          if(!state.folders.length)folderNav.append(create('p','bb-folderhelp','Создай первую папку для важных чатов.'));
        }
        const guard=create('div','bb-folderguard');guard.hidden=true;
        const guardText=create('p','','Есть несохранённые изменения.');
        let pendingAction=null;
        const discard=btn('Не сохранять',()=>{const action=pendingAction;clearGuard();action?.();});
        const stay=btn('Остаться',()=>clearGuard());
        guard.append(guardText,discard,stay);
        function clearGuard(){pendingAction=null;guard.hidden=true;}
        function dirty(){
          const saved=state.folders.find(f=>f.id===chooser.value);
          return cleanName(folderName.value)!==(saved?.name??'')||draftIcon!==iconKey(saved?.icon)||
            draft.size!==(saved?.chats.length??0)||[...draft].some(id=>!saved?.chats.includes(id));
        }
        function guardAction(action){
          if(!dirty()){clearGuard();action();return;}
          pendingAction=action;guard.hidden=false;discard.focus();
        }
        function requestEdit(next){if(next!==chooser.value)guardAction(()=>edit(next));}
        function requestClose(){guardAction(()=>modal.close());}

        function refreshOrder() {
          const index=state.folders.findIndex(f=>f.id===chooser.value);
          order.hidden=index<0;renderFolderNav();
          left.disabled=index<=0; right.disabled=index<0||index>=state.folders.length-1;
        }
        function move(step) {
          const index=state.folders.findIndex(f=>f.id===chooser.value);
          const target=index+step;
          if(index<0||target<0||target>=state.folders.length) return;
          const folders=state.folders.slice();
          [folders[index],folders[target]]=[folders[target],folders[index]];
          if(save({...state,folders})){
            chooser.replaceChildren(new Option('Новая папка',''),...state.folders.map(f=>new Option(f.name,f.id,false,f.id===folders[target].id)));
            refreshOrder();
          } else feedback.textContent='Не удалось сохранить порядок папок.';
        }
        const left=btn('↑ Выше',()=>move(-1)),right=btn('↓ Ниже',()=>move(1));
        order.append(left,right);
        const cancel=btn('Закрыть',requestClose);
        const close=btn('×',requestClose,'bb-folderclose');close.setAttribute('aria-label','Закрыть окно');
        const apply=btn('Сохранить',()=>{
          if(owner!==uid || composer.account(window)!==owner) return;
          const name=cleanName(folderName.value);
          if(!name){feedback.textContent='Введи название папки.';folderName.focus();return;}
          if(!chooser.value && state.folders.length>=40){feedback.textContent='Можно создать не больше 40 папок.';return;}
          if(state.folders.some(f=>f.id!==chooser.value && cleanName(f.name).toLocaleLowerCase()===name.toLocaleLowerCase())){
            feedback.textContent='Папка с таким названием уже есть.';folderName.focus();return;
          }
          const folder={id:chooser.value || crypto.randomUUID(),name,icon:draftIcon,chats:[...draft]};
          const folders=chooser.value ? state.folders.map(f=>f.id===folder.id?folder:f) : [...state.folders,folder];
          if(save({folders,active:folder.id})) modal.close();else feedback.textContent='Не удалось сохранить папку в браузере.';
        },'bb-folderapply');
        const remove=btn('Удалить папку',()=>{
          if(!chooser.value || owner!==uid || composer.account(window)!==owner) return;
          if(!confirming){confirming=true;remove.textContent='Подтвердить удаление';feedback.textContent='Удалится только папка. Чаты останутся.';return;}
          const folders=state.folders.filter(f=>f.id!==chooser.value);
          if(save({folders,active:state.active===chooser.value?'':state.active})) modal.close();
        },'bb-folderremove');
        function updateCount(){count.textContent='Выбрано: '+draft.size;selectedToggle.setAttribute('aria-pressed',String(selectedOnly));selectedToggle.disabled=Boolean(filter.value.trim());if(nativeVm) nativeVm.selection=[...draft];}
        function showItems() {
          const q=filter.value.trim().toLocaleLowerCase();
          const names=new Map(known);
          for(const value of draft) if(!names.has(value)) names.set(value,available.get(value)||'Чат '+value);
          const frag=document.createDocumentFragment();
          const ordered=[...names].map(([value,name],index)=>({value,name,index}))
            .sort((a,b)=>Number(draft.has(b.value))-Number(draft.has(a.value))||Number(b.value===lastPicked)-Number(a.value===lastPicked)||a.index-b.index);
          for(const {value,name,index} of ordered) {
            if(q && !name.toLocaleLowerCase().includes(q)) continue;
            if(!q&&selectedOnly&&!draft.has(value))continue;
            const label=create('label');label.dataset.folderOrder=String(index);label.dataset.folderChatId=value;
            const box=create('input');box.type='checkbox';box.checked=draft.has(value);
            box.addEventListener('change',()=>{
              if(box.checked) draft.add(value);else {draft.delete(value);if(lastPicked===value)lastPicked='';}
              if(selectedOnly&&!filter.value.trim()){const focused=document.activeElement===box;const index=[...pick.querySelectorAll('input')].indexOf(box);showItems();if(focused){const visible=pick.querySelectorAll('input');(visible[Math.min(index,visible.length-1)]??selectedToggle).focus({preventScroll:true});}return;}
              // Move only the changed row. Keep the existing checkbox, focus and filter.
              const compare=(a,b)=>Number(b.querySelector('input').checked)-Number(a.querySelector('input').checked)||
                Number(b.dataset.folderChatId===lastPicked)-Number(a.dataset.folderChatId===lastPicked)||Number(a.dataset.folderOrder)-Number(b.dataset.folderOrder);
              const others=[...pick.querySelectorAll('label[data-folder-order]')].filter(row=>row!==label);
              const next=others.find(row=>compare(label,row)<0)??null;
              const focused=document.activeElement===box;
              if(label.nextElementSibling!==next)pick.insertBefore(label,next);
              if(focused)box.focus({preventScroll:true});
              updateCount();
            });
            const avatar=create('span','bb-folderpicker-avatar');avatar.setAttribute('aria-hidden','true');
            paintIcon(avatar,/^\d+$/.test(value)?'person':'chats');
            const image=cachedDetails(value).avatar;
            if(image){const img=create('img');img.alt='';img.src=image;img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});avatar.append(img);}
            label.append(box,avatar,create('span','',name));frag.append(label);
          }
          if(!frag.childNodes.length) frag.append(create('p','',q?'Ничего не найдено':selectedOnly?'В папке пока нет выбранных чатов.':'Нет доступных чатов.'));
          pick.replaceChildren(frag);updateCount();
        }
        // The portal's registry exports ChatSearch, including its real SearchService,
        // native result rows, highlighting, dates, cache and server debounce. Mount an
        // isolated instance; never modify the live messenger or its search results.
        function stopNativeSearch() {
          ++nativeEpoch;nativeLoading=false;
          const app=nativeApp;nativeApp=null;nativeVm=null;
          try{app?.unmount();}catch{/* Already unmounted */}
          nativeHost.replaceChildren();nativeHost.hidden=true;nativeHost.removeAttribute('aria-busy');pick.hidden=false;
        }
        function nativeError() {
          stopNativeSearch();nativeFailed=true;
          help.textContent='Штатный поиск недоступен. Показаны известные чаты.';
          showItems();
        }
        function chooseNative(event) {
          if(!modal.open || editor!==modal || owner!==uid || composer.account(window)!==owner)return;
          const id=dialogId(event?.dialogId);
          if(!id)return;
          // This callback replaces the native open-chat action. Do not send,
          // join, open or update recent search history.
          event.nativeEvent?.stopPropagation?.();
          const modelTitle=cachedDetails(id).title;
          const title=modelTitle||known.get(id)||'Чат '+id;
          const added=!draft.has(id);
          if(added){draft.add(id);known.set(id,title);available.set(id,title);lastPicked=id;}
          else {draft.delete(id);if(lastPicked===id)lastPicked='';}
          // Selection is confirmed in the reliable local checkbox list, not in
          // the native results. Clear the query and close the isolated search.
          filter.value='';selectedOnly=false;
          stopNativeSearch();showItems();
          pick.scrollTop=0;
          help.textContent=added?'Чат добавлен в список. Нажми «Сохранить», чтобы применить.':'Чат убран из списка. Нажми «Сохранить», чтобы применить.';
          filter.focus({preventScroll:true});
        }
        async function showNativeSearch() {
          showItems();
          const query=filter.value.trim();
          if(!query) {
            pick.hidden=false;nativeHost.hidden=true;
            if(nativeVm)nativeVm.query='';
            help.textContent='Введи название чата или сотрудника.';
            return;
          }
          if(nativeFailed)return;
          if(nativeVm) {
            nativeVm.query=query;pick.hidden=true;nativeHost.hidden=false;
            return;
          }
          if(nativeLoading)return;
          nativeLoading=true;const epoch=++nativeEpoch;
          help.textContent='Подключаю штатный поиск…';
          try {
            const BX=window.BX;
            if(!BX?.Messenger?.v2?.Component?.ChatSearch && typeof BX?.Runtime?.loadExtension==='function') {
              await BX.Runtime.loadExtension('im.v2.component.search');
            }
            if(epoch!==nativeEpoch || !modal.open || editor!==modal || owner!==uid || composer.account(window)!==owner)return;
            const native=BX?.Messenger?.v2?.Component?.ChatSearch;
            const Vue=BX?.Vue3?.BitrixVue;
            const store=nativeStore(owner);
            if(!native?.components?.SearchItem || typeof native.methods?.onClickItem!=='function' || typeof native.template!=='string' || typeof Vue?.createApp!=='function' || !store)throw Error('Native ChatSearch unavailable');
            // Keep the native template and native SearchItem component. Only mark
            // selected items and order them before unselected ones.
            const template=native.template
              .replace('v-for="item in searchResult"','v-for="item in folderResults" :selected="folderSelection.includes(String(item.dialogId))"');
            if(template===native.template)throw Error('Unsupported native template');
            const adapted={
              ...native,name:'BetterBitrixFolderNativeSearch',template,
              props:{...native.props,folderSelection:{type:Array,default:()=>[]}},
              computed:{...native.computed,folderResults(){
                const selected=new Set(this.folderSelection);
                return [...this.searchResult].sort((a,b)=>Number(selected.has(String(b.dialogId)))-Number(selected.has(String(a.dialogId))));
              }},
              methods:{...native.methods,
                onClickItem:chooseNative,
                onOpenContextMenu(){},
                onKeyPressed(){},
                searchOnServer(query){
                  if(epoch===nativeEpoch && filter.value.trim() && modal.open && editor===modal && owner===uid && composer.account(window)===owner)
                    return native.methods.searchOnServer.call(this,query);
                },
              }
            };
            const app=Vue.createApp({
              name:'BetterBitrixFolderSearchHost',components:{FolderNativeSearch:adapted},
              data(){return {query:'',selection:[...draft]};},
              created(){nativeVm=this;},
              methods:{onLoading(value){
                if(!modal.open||editor!==modal||owner!==uid)return;
                nativeHost.setAttribute('aria-busy',String(Boolean(value)));
                if(filter.value.trim())help.textContent=value?'Поиск по Битриксу…':'Нажми на найденный чат, чтобы выбрать или убрать его.';
              }},
              template:'<FolderNativeSearch :query="query" :searchMode="false" :folderSelection="selection" @loading="onLoading" />'
            });
            nativeApp=app;
            app.config.unwrapInjectedRef=true;
            app.config.errorHandler=()=>{queueMicrotask(()=>{if(nativeApp===app)nativeError();});};
            app.use(store).mount(nativeHost);
            if(!nativeVm)throw Error('Native app did not mount');
            const latest=filter.value.trim();
            nativeHost.hidden=!latest;pick.hidden=Boolean(latest);nativeVm.query=latest;
            help.textContent='Нажми на найденный чат, чтобы выбрать или убрать его.';
          } catch {
            if(epoch===nativeEpoch && modal.open && editor===modal)nativeError();
          } finally {if(epoch===nativeEpoch)nativeLoading=false;}
        }
        function edit(current) {
          const folder=state.folders.find(f=>f.id===current);
          clearGuard();selectedOnly=false;lastPicked='';draft=new Set(folder?.chats ?? []);chooseIcon(folder?.icon);toggleIcons(false);
          detailTitle.textContent=folder?'Редактирование папки':'Новая папка';detailHint.textContent=folder?'Измени оформление или состав чатов.':'Название, иконка и чаты в одной папке.';
          folderName.value=folder?.name ?? '';chooser.value=folder?.id ?? '';
          stopNativeSearch();nativeFailed=false;filter.value='';help.textContent='Введи название чата или сотрудника.';feedback.textContent='';confirming=false;remove.textContent='Удалить папку';remove.hidden=!folder;
          showItems();refreshOrder();
        }
        chooser.add(new Option('Новая папка',''));
        for(const f of state.folders) chooser.add(new Option(f.name,f.id));
        chooser.onchange=()=>edit(chooser.value);filter.oninput=()=>void showNativeSearch();
        const header=create('header','bb-folderheader');
        const headerCopy=create('div');headerCopy.append(title,create('p','','Организуй рабочие чаты так, как удобно тебе.'));header.append(headerCopy,close);
        const body=create('div','bb-folderbody');
        const nav=create('aside','bb-foldernav');nav.setAttribute('aria-label','Управление папками');
        const system=create('div','bb-foldersystem');system.append(create('strong','','Системные папки'),document.createTextNode('Все чаты и Непрочитанное доступны всегда.'));
        nav.append(create('h3','','Мои папки'),createFolder,folderNav,order,system);
        const detail=create('div','bb-folderdetail');
        const detailHeader=create('div','bb-folderdetail-header'),detailCopy=create('div');detailCopy.append(detailTitle,detailHint);detailHeader.append(detailCopy);
        const identity=create('div','bb-folderidentity');const fieldLabel=create('label','','Название папки');
        folderName.id='bb-folder-name';fieldLabel.htmlFor=folderName.id;
        const iconField=create('div'),iconLabel=create('label','','Иконка');previewIcon.id='bb-folder-icon-select';iconLabel.htmlFor=previewIcon.id;iconField.append(iconLabel,previewIcon);
        const nameField=create('div');nameField.append(fieldLabel,folderName);identity.append(iconField,nameField);
        const chats=create('div','bb-folderchat-section'),chatHeading=create('div','bb-folderchat-heading');
        const chatHeadingTitle=create('h3','','Чаты в папке');chatHeading.append(chatHeadingTitle,count,selectedToggle);
        const searchField=create('div','bb-foldersearch');searchField.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m16 16 5 5"/></svg>';searchField.append(filter);
        const results=create('div','bb-folderresults');results.append(pick,nativeHost);
        chats.append(chatHeading,searchField,results,help);
        detail.append(detailHeader,identity,iconPicker,chats);body.append(nav,detail);
        actions.append(feedback,guard,remove,create('span','bb-folder-spacer'),cancel,apply);
        modal.append(header,chooser,body,actions);
        modal.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
        modal.addEventListener('close',()=>{stopNativeSearch();modal.remove();if(editor===modal)editor=null;if(opener?.isConnected) opener.focus();});
        modal.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===folderName){event.preventDefault();apply.click();}});
        document.body.append(modal);edit(id);modal.showModal();folderName.focus();
      }

      window.addEventListener(chatFoldersSettingEvent,event=>{
        enabled=event.detail!==false;refresh();
      });
      window.addEventListener('storage',event=>{
        if(event.key===PREFIX+chatFoldersEnabledKey || event.key===null) {
          enabled=read(chatFoldersEnabledKey)!==false;refresh();
        }
        if(uid && (event.key===keyFor(uid) || event.key===null)){
          const incoming=load(uid);state=normalize({...incoming,active:state.active});renderStamp='';queue();
        }
      });
      const shell=new MutationObserver(()=>{if(enabled&&!list?.isConnected) queue();});
      shell.observe(document.body,{childList:true,subtree:true});
      setInterval(()=>{
        if(!enabled||document.hidden) return;
        if(composer.account(window)!==uid) queue();
        else if(root?.isConnected) {
          const snapshot=syncUnread();
          if(state.active) applyRows(snapshot);
        }
      },1200);
      refresh();
    })();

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

      function defaults(account, origin) {
        return { diskFolderId: account && origin === 'https://b24.entgld.com' ? '2619463' : '' };
      }

      function load(storage, account, legacyFolder, origin) {
        const saved = read(storage, account);
        if (saved || !account || !validFolder(legacyFolder)) return saved ?? defaults(account, origin);
        return write(storage, account, { diskFolderId: String(legacyFolder) });
      }

      const api = { key, read, write, load, defaults, validFolder };
      if (typeof window === 'undefined') module.exports = api;
      else editorModules.settings = api;
    })();

    (() => {
      'use strict';

      const examples = {
        comparison: {
          title: 'Сравнение визуальных направлений',
          text: [
            '[size=10][color=#9299A5]BETTERBITRIX / VISUAL COMPARISON[/color][/size]',
            '[size=24][b]Сравнение визуальных направлений[/b][/size]',
            '',
            'https://picsum.photos/id/1018/1200/400.jpg',
            '',
            '[size=18][b]Два варианта исполнения[/b][/size]',
            '',
            'https://picsum.photos/id/1015/600/400.jpg\u2003https://picsum.photos/id/1016/600/400.jpg',
            '[size=12][color=#D95B5B][b]BEFORE[/b][/color] / [color=#36A269][b]AFTER[/b][/color][/size]',
            '',
            '[size=14][color=#9299A5]────────────────────────[/color][/size]',
            '',
            '[size=18][b]Основное направление[/b][/size]',
            '',
            'https://picsum.photos/id/1018/600/400.jpg',
            '',
            '>>[color=#4799DC][b]КЛЮЧЕВАЯ МЫСЛЬ[/b][/color]',
            '>>Изображения должны дополнять информацию, а не отвлекать от неё.'
          ].join('\n')
        },
        product: {
          title: 'Анонс BetterBitrix Editor',
          text: [
            '[size=11][color=#4799DC][b]BETTERBITRIX LABS / PRODUCT ANNOUNCEMENT[/b][/color][/size]',
            '',
            '[size=28][b]А что, если Битрикс',
            'может быть удобным?[/b][/size]',
            '',
            '[size=12][color=#9299A5][i]Однажды мы решили задать себе этот опасный вопрос.[/i][/color][/size]',
            '',
            'Мечтали ли вы когда-нибудь о Битриксе 2.0, в котором можно оформить сообщение, вставить картинку между абзацами и расставить акценты?',
            '',
            'https://api.memegen.link/images/fine/Когда_отправил_важное_сообщение/И_его_никто_не_прочитал.png',
            '',
            '[size=11][color=#9299A5][i]Типичная рабочая коммуникация.[/i][/color][/size]',
            '',
            'Но зачем ждать официального обновления, если можно сделать своё?',
            '',
            '[size=30][color=#4799DC][b]BetterBitrix Editor[/b][/color][/size]',
            '[size=13]Визуальный редактор сообщений нового поколения.[/size]',
            '[size=11][color=#9299A5]Звучит дорого. Планируется бесплатно.[/color][/size]',
            '',
            'https://picsum.photos/id/1018/1200/400.jpg',
            '',
            '[color=#9299A5]────────────────────────[/color]',
            '',
            '[size=20][b]Что появится?[/b][/size]',
            '',
            '[b]01. Нормальное форматирование текста[/b]',
            '',
            '[b]Жирный[/b], [i]курсив[/i], [u]подчёркивание[/u], [s]переделать всё с нуля[/s], [color=#4799DC]цветовые акценты[/color] и заголовки разных размеров.',
            '',
            '[b]02. Изображения там, где они нужны[/b]',
            '',
            '[icon=https://i.imgflip.com/1bij.jpg size=100 title=One_Does_Not_Simply] [icon=https://i.imgflip.com/26am.jpg size=100 title=Grumpy_Cat] [icon=https://i.imgflip.com/1g8my4.jpg size=100 title=Roll_Safe]',
            '',
            '[size=11][color=#9299A5][i]В том числе для критически важных рабочих референсов.[/i][/color][/size]',
            '',
            '[b]03. Понятная структура[/b]',
            '',
            '• Маркированные списки.',
            '• Нумерованные инструкции.',
            '• Заголовки и смысловые блоки.',
            '• Чек-листы перед сдачей задачи.',
            '',
            '[b]04. Информационные блоки[/b]',
            '',
            '>>[color=#4799DC][b]ⓘ ИНФОРМАЦИЯ[/b][/color]',
            '>>Здесь можно разместить полезное пояснение.',
            '',
            '>>[color=#D49B32][b]⚠ ВАЖНО[/b][/color]',
            '>>А здесь — информацию, которую хотелось бы, чтобы действительно прочитали.',
            '',
            '>>[color=#D95B5B][b]✕ КРИТИЧНО[/b][/color]',
            '>>А здесь — информацию для тех, кто пропустил предыдущий блок.',
            '',
            '[b]05. Красивые гиперссылки[/b]',
            '',
            '[url=https://www.google.com]Открыть поисковик →[/url]',
            '[url=https://www.figma.com]Перейти к дизайну →[/url]',
            '[url=https://apidocs.bitrix24.ru]Изучить документацию →[/url]',
            '',
            '[b]06. Быстрые шаблоны на каждый день[/b]',
            '',
            '[color=#36A269]✓[/color] Итоги встречи',
            '[color=#36A269]✓[/color] Важное объявление',
            '[color=#36A269]✓[/color] Инструкция для коллег',
            '',
            '[color=#9299A5]────────────────────────[/color]',
            '',
            '[size=20][b]Как это будет работать?[/b][/size]',
            '',
            '[size=18][color=#4799DC][b]01[/b][/color][/size]  Пишете обычное сообщение.',
            '[size=18][color=#4799DC][b]02[/b][/color][/size]  Оформляете его в визуальном редакторе.',
            '[size=18][color=#4799DC][b]03[/b][/color][/size]  Отправляете в чат от своего лица.',
            '',
            'https://api.memegen.link/images/rollsafe/Не_нужно_учить_BBCode/Если_редактор_делает_это_за_тебя.png',
            '',
            '>>[size=17][b]Просто пишите.',
            '>>Остальное сделает редактор.[/b][/size]',
            '',
            '[size=26][b]Ну что, делаем?[/b][/size]',
            '',
            'Если идея нравится, поставьте реакцию на сообщение.',
            '',
            '👍 Поддержать идею',
            '💡 Предложить функцию',
            '🧪 Стать тестировщиком',
            '',
            '[color=#9299A5]━━━━━━━━━━━━━━━━━━━━━━━━[/color]',
            '',
            '[size=12][color=#4799DC][b]BETTERBITRIX LABS[/b][/color][/size]',
            '[size=10][color=#9299A5]Делаем будущее, не дожидаясь официальных обновлений.[/color][/size]'
          ].join('\n')
        }
      };

      if (typeof window === 'undefined') module.exports = examples;
      else editorModules.examples = examples;
    })();

    (() => {
      'use strict';

      // These are the brands' own public product icons, not user-supplied image links.
      const iconSize = 20;
      const items = Object.freeze([
        ['miro', 'Miro', '', 'миро доска схема', 'https://framerusercontent.com/images/6FBG66PBxjV2QFaDfIdUi5mi9A.png'],
        ['jira', 'Jira', '', 'джира задача тикет', 'https://jira.atlassian.com/images/64jira.png'],
        ['slack', 'Slack', '', 'слак слэк slack чат канал', 'https://a.slack-edge.com/9cc0056/img/icons/favicon-32.png'],
        ['youtube', 'YouTube', '', 'ютуб ютьюб youtube видео ролик', 'https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144_v2.png'],
        ['call', 'Созвон', '📞', 'звонок встреча call'],
        ['deadline', 'Дедлайн', '🗓️', 'срок расписание календарь'],
        ['important', 'Важно', '📌', 'объявление прочитать информация'],
        ['info', 'Информация', 'ℹ️', 'инфо справка статус'],
        ['review', 'На ревью', '💬', 'фидбек проверка review'],
        ['approved', 'Согласовано', '✅', 'готово принято approved'],
        ['progress', 'В работе', '🚧', 'статус progress'],
        ['blocker', 'Блокер', '⛔', 'стоп блокирует blocker'],
        ['fix', 'Нужны правки', '🛠️', 'исправить исправления fixes'],
        ['files', 'Материалы', '📎', 'референс файл ссылка'],
        ['art', 'Арт', '🎨', 'левел арт art'],
        ['release', 'Релиз', '🚀', 'релиз публикация выкладка release']
      ].map(([id, title, emoji, tags, url]) => Object.freeze({
        id, title, emoji, tags, url, code: url ? `[icon=${url} size=${iconSize}]` : null
      })));
      const byCode = new Map(items.filter(item => item.code).map(item => [item.code, item]));
      const normalize = value => String(value).toLocaleLowerCase('ru').replaceAll('ё', 'е');
      function search(query) {
        const words = normalize(query).trim().split(/\s+/).filter(Boolean);
        return items.filter(item => words.every(word => normalize([item.title, item.emoji, item.tags].join(' ')).includes(word)));
      }
      function splitInline(text) {
        return text.split(/(\[icon=[^\]\r\n]+\])/g).filter(Boolean).map(part => byCode.get(part) ?? part);
      }
      function plainPart({ text, marks }) {
        return marks.some(mark => mark.tag === 'code') ? text :
          splitInline(text).filter(part => typeof part === 'string').join('');
      }

      const api = { items, iconSize, search, splitInline, plainPart };
      if (typeof window === 'undefined') module.exports = api;
      else editorModules.workEmoji = api;
    })();

    (() => {
      'use strict';

      const categories = Object.freeze({
        team: 'Команда',
        meetings: 'Созвоны',
        resources: 'Ресурсы',
        work: 'Арт и процессы'
      });
      const colors = { info: '#4799DC', done: '#36A269', warn: '#D49B32', alert: '#D95B5B' };
      const make = (id, category, title, detail, label, tone, heading, lines) => Object.freeze({
        id, category, title, detail, own: false,
        text: [
          `[size=11][color=${colors[tone]}][b]${label}[/b][/color][/size]`,
          `[size=22][b]${heading}[/b][/size]`, '', ...lines
        ].join('\n')
      });

      // The concrete messages are curated from the supplied BetterBitrix Templates v1.0.
      const builtins = Object.freeze([
        make('update', 'team', 'Информация', 'Обновление библиотеки материалов', 'ИНФОРМАЦИЯ', 'info', 'Обновление библиотеки материалов', [
          'В общую библиотеку добавлены новые материалы. Можно использовать в текущих задачах.',
          '', '[b]Что добавилось:[/b]', '• Бетон и штукатурка', '• Обновлённые вариации дерева', '• Дополнительные маски загрязнений',
          '', '[url=https://example.com]Открыть библиотеку →[/url]'
        ]),
        make('important', 'team', 'Важное объявление', 'Временно не интегрируем изменения', 'ВАЖНО ДЛЯ ВСЕХ', 'alert', 'Временно не интегрируем изменения', [
          'Обнаружена проблема с зависимостями материалов.', '',
          '>>[b]Что делать сейчас[/b]', '>>Продолжаем работу локально. Изменения в основной уровень пока не переносим.',
          '', 'Сообщу отдельно, когда можно будет продолжить интеграцию.'
        ]),
        make('reminder', 'team', 'Напоминание', 'Обновить задачи до конца дня', 'НАПОМИНАНИЕ', 'warn', 'Не забудьте обновить задачи', [
          'До конца рабочего дня необходимо:', '', '• Актуализировать статусы.', '• Добавить последние скриншоты.',
          '• Указать оставшееся время.', '', 'Спасибо!'
        ]),
        make('reaction-vote', 'team', 'Голосование реакциями', 'Перенос общего ревью', 'ВОПРОС КОМАНДЕ', 'info', 'Переносим ревью на четверг?', [
          'Есть предложение перенести общее ревью на четверг, чтобы у всех было больше времени на подготовку.',
          '', '👍 [b]Четверг подходит.[/b]', '👎 [b]Лучше оставить как есть.[/b]', '',
          '[size=12][color=#9299A5]Ответьте одной реакцией на сообщение.[/color][/size]'
        ]),
        make('person', 'team', 'Карточка человека', 'К кому обращаться по материалам', 'КОНТАКТ', 'info', 'Кто помогает с материалами', [
          '[b]Анна, художник по окружению[/b]', 'Ведёт библиотеку материалов и помогает с подключением общих наборов.',
          '', '[b]С чем обращаться:[/b] выбор трима, варианты дерева, маски загрязнений.',
          '[b]Где обсудить:[/b] в чате команды или на ближайшем арт-ревью.'
        ]),
        make('meeting', 'meetings', 'Инфо о созвоне', 'Общее ревью команды', 'СОЗВОН', 'info', 'Общее ревью команды', [
          '[size=26][b]16:30[/b][/size]  Сегодня · 30 минут', '', '[b]Обсудим:[/b]',
          '• Текущие результаты.', '• Вопросы по визуальному направлению.', '• Блокеры и дальнейшие планы.',
          '', '[url=https://zoom.us]Подключиться к созвону →[/url]',
          '[size=12][color=#9299A5]Подготовьте актуальные скриншоты своих задач.[/color][/size]'
        ]),
        make('meeting-change', 'meetings', 'Изменение созвона', 'Новое время общего ревью', 'ИЗМЕНЕНИЕ РАСПИСАНИЯ', 'warn', 'Перенос общего ревью', [
          '[size=20][s]15:00[/s][/size] → [size=24][b]17:00[/b][/size]', '',
          'Остальное без изменений.', '', '[url=https://zoom.us]Ссылка на встречу →[/url]'
        ]),
        make('resource', 'resources', 'Полезный материал', 'Одна ссылка с пояснением', 'ПОЛЕЗНЫЙ МАТЕРИАЛ', 'info', 'Библиотека бесплатных материалов', [
          'Хороший источник текстур, HDRI и моделей. Может пригодиться в текущих задачах.',
          '', '[url=https://polyhaven.com]Открыть Poly Haven →[/url]', '[size=12][color=#9299A5]Бесплатные ресурсы · CC0[/color][/size]'
        ]),
        make('resources', 'resources', 'Сборник ресурсов', 'Текстуры, модели и референсы', 'ПОДБОРКА', 'info', 'Полезное для художников', [
          '[b]01. Poly Haven[/b]', 'Текстуры, модели и HDRI. [url=https://polyhaven.com]Открыть →[/url]', '',
          '[b]02. ambientCG[/b]', 'Библиотека PBR-материалов. [url=https://ambientcg.com]Открыть →[/url]', '',
          '[b]03. PureRef[/b]', 'Удобная организация референсов. [url=https://www.pureref.com]Открыть →[/url]'
        ]),
        make('onboarding', 'resources', 'Быстрый доступ для новичка', 'Материалы, контакты и встречи', 'БЫСТРЫЙ СТАРТ', 'info', 'Быстрый доступ', [
          '[b]Рабочие материалы[/b]', '[url=https://example.com]Текущие задачи →[/url]',
          '[url=https://example.com]Документация проекта →[/url]', '[url=https://example.com]Арт-дирекшен и библиотека референсов →[/url]', '',
          '[b]Контакты и встречи[/b]', 'Куратор по доступам отвечает в чате команды.',
          '[url=https://example.com]Календарь командных встреч →[/url]', '[url=https://example.com]Правила интеграции →[/url]'
        ]),
        make('pipeline', 'work', 'Апдейт в пайплайне', 'Новый порядок сдачи задач', 'ПРОЦЕСС', 'info', 'Новый порядок сдачи задач', [
          'Начиная со следующей недели немного меняем процесс ревью.', '',
          '[b]Раньше:[/b] показывали работу после завершения детализации.',
          '[b]Теперь:[/b] согласовываем крупные формы и материалы до финальной детализации.',
          '', '>>[b]Зачем[/b]', '>>Меньше переделок, больше времени на качественный результат.'
        ]),
        make('checklist', 'work', 'Чек-лист', 'Самопроверка перед сдачей', 'ПРОВЕРКА', 'warn', 'Перед сдачей задачи', [
          '□ Проверены основные игровые ракурсы.', '□ Материалы соответствуют бенчмарку.',
          '□ Нет лишних уникальных ассетов.', '□ Объекты корректно интегрированы.', '□ Скриншоты добавлены в задачу.',
          '', '>>Посмотрите на работу в контексте всего уровня, а не только отдельного объекта.'
        ]),
        make('gallery', 'work', 'Галерея с комментариями', 'Сравнение двух вариантов', 'СРАВНЕНИЕ ВАРИАНТОВ', 'info', 'Выбираем направление', [
          'https://picsum.photos/id/1015/600/400.jpg https://picsum.photos/id/1016/600/400.jpg', '',
          '[b]А.[/b] Более спокойная композиция.', '[b]Б.[/b] Больше контраста и выразительности.',
          '', '>>[b]Что обсуждаем[/b]', '>>Общее направление, а не конкретные детали.'
        ]),
        make('visual-direction', 'work', 'Визуальный дирекшн', 'Референсы и принципы', 'АРТ-НАПРАВЛЕНИЕ', 'done', 'Визуальное направление', [
          'https://picsum.photos/id/1018/1200/400.jpg', '', '[b]Композиция и атмосфера[/b]',
          'https://picsum.photos/id/1015/400/400.jpg https://picsum.photos/id/1016/400/400.jpg https://picsum.photos/id/1019/400/400.jpg',
          '', '• Соотношение крупных и средних форм.', '• Распределение визуальных акцентов.', '• Общая цветовая палитра.',
          '', '>>Переносим принципы, а не копируем референсы напрямую.'
        ]),
        make('in-progress', 'work', 'Незавершённые процессы', 'Что уже принято и что ещё открыто', 'В РАБОТЕ', 'warn', 'Что осталось после ревью', [
          '[b]Уже решили:[/b] сохраняем архитектурное направление и используем общую библиотеку материалов.', '',
          '[b]Осталось согласовать:[/b] финальную палитру и наполнение прилегающих территорий.',
          '[b]Следующий шаг:[/b] вынести два варианта палитры на ближайшее визуальное ревью.',
          '', '[url=https://example.com]Материалы встречи →[/url]'
        ])
      ]);
      const limit = 40;
      const bodyLimit = 12000;
      const accountKey = id => /^[1-9]\d{0,14}$/.test(String(id ?? '')) ? 'betterbitrix-editor:template-library:v1:' + id : null;
      const isCategory = key => Object.hasOwn(categories, key);
      const titleOf = title => typeof title === 'string' ? title.replace(/\s+/gu, ' ').trim().slice(0, 60) : '';
      const usable = text => typeof text === 'string' && Boolean(text.trim()) && text.length <= bodyLimit &&
        !/\[\[local-image:/i.test(text);
      function load(storage, account) {
        const key = accountKey(account);
        if (!key) return [];
        const raw = storage.getItem(key);
        if (raw === null) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw Error('Не удалось прочитать свои шаблоны.');
        const seen = new Set();
        return parsed.filter(item => {
          if (!item || !/^own-[a-f0-9-]{36}$/.test(item.id) || !titleOf(item.title) ||
              !isCategory(item.category) || !usable(item.text) || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        }).slice(0, limit).map(item => ({ id:item.id, title:titleOf(item.title), category:item.category, text:item.text, own:true }));
      }
      function save(storage, account, patch, createId = () => 'own-' + crypto.randomUUID()) {
        const key = accountKey(account);
        if (!key) throw Error('Для своих шаблонов нужна открытая сессия Битрикса.');
        const items = load(storage, account);
        const previous = patch.id && items.find(item => item.id === patch.id);
        if (patch.id && !previous) throw Error('Этот шаблон уже изменён или удалён.');
        const title = titleOf(patch.title);
        const category = patch.category;
        const text = patch.text ?? previous?.text;
        if (!title || !isCategory(category) || !usable(text)) throw Error('Укажите название и текст шаблона.');
        if (!previous && items.length >= limit) throw Error('Сначала удалите один из своих шаблонов: их может быть до 40.');
        const id = previous?.id ?? createId();
        if (!/^own-[a-f0-9-]{36}$/.test(id)) throw Error('Не удалось создать шаблон.');
        const entry = { id, title, category, text };
        storage.setItem(key, JSON.stringify([entry, ...items.filter(item => item.id !== id)]));
        return entry;
      }
      function remove(storage, account, id) {
        const key = accountKey(account);
        if (!key) return false;
        const items = load(storage, account);
        const next = items.filter(item => item.id !== id);
        if (next.length === items.length) return false;
        storage.setItem(key, JSON.stringify(next));
        return true;
      }
      const normalized = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
      function filter(own, scope, query) {
        const words = normalized(query).split(/\s+/u).filter(Boolean);
        return [...builtins, ...own].filter(item => {
          if (scope === 'own' ? !item.own : scope && item.category !== scope) return false;
          const title = normalized([item.title, item.detail, categories[item.category]].join(' '));
          return words.every(word => title.includes(word));
        });
      }

      const api = { categories, builtins, filter, load, save, remove, accountKey, bodyLimit };
      if (typeof window === 'undefined') module.exports = api;
      else editorModules.templateLibrary = api;
    })();

    (() => {
      'use strict';

      const darkStyles = `
          :host { color-scheme:dark; color:var(--bb-chat-text,#f2f7fc); }
          .mention-chip {color:var(--bb-chat-link,#88cbff);background:var(--bb-chat-raised,#24374a);}
          .center,.command-palette,.selection-toolbar,.quick-toolbar,dialog,.inline-form { background:var(--bb-chat-panel,#1a2836); border-color:var(--bb-chat-border,#41586d); }
          dialog::backdrop { background:var(--bb-chat-scrim,#09111bb8); }
          header,footer,.toolbar { background:var(--bb-chat-panel,#1a2836); border-color:var(--bb-chat-border,#41586d); }
          button,input,select { color:var(--bb-chat-text,#f2f7fc); background:var(--bb-chat-raised,#24374a); border-color:var(--bb-chat-border,#41586d); }
          .template-library,.work-emoji-bar,.style-menu summary,.style-options,.settings-panel,.draft-picker summary,.draft-list,.disk-attachment,.handoff-notice {
            background:var(--bb-chat-raised,#24374a); border-color:var(--bb-chat-border,#41586d);
          }
          .template-list > p {color:var(--bb-alt-editor-muted,#59647c);}
          .preview {border-color:var(--bb-alt-editor-edge,#d3e6ee);}
          .template-toolbar {border-color:var(--bb-chat-border,#41586d);}
          .command-group > p,.command-palette > small,.template-status,.template-open small {color:var(--bb-chat-muted,#bdcfdf);}
          .template-status[data-error] {color:var(--bb-chat-error-text,#ffa9ba);}
          .handoff-notice { color:var(--bb-chat-text,#f2f7fc); }
          .manual-sizes,.bar,.toolbar .group + .group { border-color:var(--bb-chat-border,#41586d); }
          .center,.canvas,.source {color:var(--bb-chat-text,#f2f7fc);background:var(--bb-chat-bg,#0e1621);}
          .quick-group + .quick-group {border-color:var(--bb-chat-border,#41586d);}
          .quick-button[aria-pressed="true"] {background:var(--bb-chat-selected,#315a80);}
          .command-item[aria-current="true"] {background:var(--bb-chat-selected,#315a80);}

          .preview { background:var(--bb-chat-in,#253647); }
          .canvas:empty::before,input::placeholder,.style-option small,.size-option small,.settings-panel p,.draft-open small,
          .quote,.status,.disk-help,.preview-note,.media-tools span,.media-list figcaption { color:var(--bb-chat-muted,#bdcfdf); }
          button:not(:disabled):hover { background:var(--bb-chat-hover,#30475e); border-color:var(--bb-chat-border,#41586d); }
          .launch,.tab[aria-pressed="true"],.width[aria-pressed="true"],button[aria-expanded="true"] {
            color:var(--bb-chat-text,#f2f7fc); background:var(--bb-chat-selected,#315a80); border-color:var(--bb-chat-border,#41586d);
          }
          .canvas a,.delivery a,.quote-mark { color:var(--bb-chat-link,#88cbff); }
          .canvas code { background:var(--bb-chat-raised,#24374a); }
          .quote { border-color:var(--bb-chat-link,#88cbff); }
          .status[data-error],button.draft-remove { color:var(--bb-chat-error-text,#ffa9ba); }
          .primary { color:var(--bb-alt-ink,#fff); background:var(--bb-alt-action,var(--bb-chat-accent,#32628b)); border-color:var(--bb-alt-action,var(--bb-chat-accent,#32628b)); }
          .primary:not(:disabled):hover { color:var(--bb-alt-ink,#fff); background:var(--bb-alt-action-hover,var(--bb-chat-accent-hover,#3c6b95)); border-color:var(--bb-alt-action-hover,var(--bb-chat-accent-hover,#3c6b95)); }
          :focus-visible { outline-color:var(--bb-chat-link,#88cbff); }
      `;
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`
        :host { color-scheme: light; color: #242a3b; font: 14px/1.45 "Segoe UI", system-ui, sans-serif; }
        *, *::before, *::after { box-sizing: border-box; }
        button, input, select, textarea { font: inherit; }
        button, select { cursor: pointer; }
        button:disabled { cursor: default; opacity: .48; }
        :focus-visible { outline: 2px solid #5364d8; outline-offset: 2px; }
        [hidden] { display: none !important; }
        button {
          background: #fff; color: inherit; border: 1px solid #dfe3ef; border-radius: 7px;
          padding: 6px 10px; white-space: nowrap;
        }
        button:not(:disabled):hover { background: #f0f2ff; border-color: #b7c1f1; }
        .launch {
          display: inline-flex; align-items: center; gap: 6px; margin: 3px 4px; padding: 5px 9px;
          font-weight: 600; color: #37419a; background: #f1f3ff; border-color: #d8ddfb;
        }
        :host([data-betterbitrix-inline]) { display: inline-flex; flex: 0 0 24px; align-self: center; }
        button.launch-icon, button.launch-icon:not(:disabled):hover {
          display: grid; place-items: center; width: 24px; height: 24px; padding: 0;
          border: 0; border-radius: 4px; background: transparent; color: #bdc1c6;
        }
        button.launch-icon:not(:disabled):hover { color: #8f959a; }
        .launch-icon svg {
          width: 21px; height: 21px; fill: none; stroke: currentColor;
          stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
        }
        dialog {
          width: min(940px, calc(100vw - 32px)); max-width: none; max-height: min(90vh, 880px);
          padding: 0; border: 1px solid #dbe1ef; border-radius: 16px; overflow: hidden;
          color: inherit; background: #f4f6fb; box-shadow: 0 24px 80px #17204445;
        }
        dialog::backdrop { background: #17204470; }
        dialog[data-library-open] {width:min(1210px,calc(100vw - 32px));}
        .frame {
          display:flex;position:relative;min-width:0;height:min(78vh,730px);
          max-height:min(90vh,880px);
        }
        .editor-main {position:relative;display:flex;flex-direction:column;flex:1 1 0;min-width:0;min-height:0;}
        .sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}


        header, footer {
          display: flex; align-items: center; gap: 10px; justify-content: space-between;
          padding:8px 12px;background:#fff;flex:none;
        }
        header { border-bottom: 1px solid #e6e9f2; }
        header h2 { margin: 0; font-size: 18px; font-weight: 650; letter-spacing: -.025em; }
        header > .group { flex: none; align-items: stretch; flex-wrap: nowrap; gap: 8px; }
        button.close {
          display:grid;place-items:center;inline-size:36px;min-block-size:34px;padding:0;
          color: #fff; background: #c43856; border-color: #c43856;
        }
        button.close:not(:disabled):hover { background: #a92945; border-color: #a92945; }
        .close::before, .close::after {
          content: ""; grid-area: 1 / 1; inline-size: 16px; border-block-start: 2px solid currentColor;
        }
        .close::before { transform: rotate(45deg); }
        .close::after { transform: rotate(-45deg); }
        .center {flex:1 1 0;min-width:0;overflow:auto;min-height:0;scrollbar-gutter:stable;}
        .editor-main > .delivery, .editor-main > footer {flex:none;}

        .mode-switch,.mode-switch > .group {display:flex;align-items:center;flex-wrap:wrap;gap:3px;min-width:0;}
        .mode-switch .tab,.mode-switch .width {border-color:transparent;padding:4px 8px;line-height:1.35;}
        .mode-switch .tab:not([aria-pressed="true"]),.mode-switch .width:not([aria-pressed="true"]) {background:transparent;}
        .group {display:flex;flex-wrap:wrap;gap:5px;align-items:center;}
        .tab[aria-pressed="true"],.width[aria-pressed="true"],button[aria-expanded="true"] {
          color:#35409e;font-weight:650;background:#e8ebff;border-color:#cdd5fa;
        }
        .utility-strip {position:relative;z-index:5;flex:none;}
        .quick-toolbar {
          display:flex;align-items:center;gap:7px;min-width:0;padding:4px 10px;background:#fff;
          border-block-end:1px solid #e6e9f2;overflow-x:auto;overscroll-behavior-inline:contain;
        }
        .quick-group {display:flex;flex:0 0 auto;align-items:center;gap:2px;}
        .quick-group + .quick-group {border-inline-start:1px solid #dfe3ef;padding-inline-start:7px;}
        .quick-button,.quick-style,.quick-size,.commands-toggle {
          box-sizing:border-box;min-height:30px;border-radius:5px;border-color:transparent;padding:3px 6px;line-height:1.2;
        }
        .quick-button {display:grid;place-items:center;inline-size:30px;flex:none;font-size:14px;}
        .quick-button svg {inline-size:17px;block-size:17px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
        .quick-button[aria-pressed="true"] {background:#e8ebff;}
        .quick-style,.quick-size {cursor:pointer;font-size:13px;width:73px;}
        .quick-button.quick-labeled {display:flex;align-items:center;gap:3px;inline-size:auto;font-size:12px;padding-inline:5px;}
        .quick-labeled svg {inline-size:15px;block-size:15px;}

        .quick-toolbar :focus-visible {outline-offset:-2px;}
        @media (pointer:coarse) {
          .quick-button {inline-size:38px;min-height:38px;}
          .quick-style,.quick-size,.commands-toggle {min-height:38px;}
        }
        .editor-chrome {position:absolute;inset:0;z-index:4;pointer-events:none;}
        .selection-toolbar {
          position:absolute;display:flex;align-items:center;flex-wrap:wrap;gap:3px;pointer-events:auto;
          max-width:calc(100% - 16px);background:#fff;border:1px solid #dfe3ef;border-radius:8px;
          padding:3px;box-shadow:0 6px 20px #17204430;
        }
        .selection-toolbar button,.selection-toolbar summary {min-height:27px;padding:3px 6px;line-height:1.25;font-size:13px;}
        .selection-toolbar button.icon {min-width:26px;}
        .editor-popups {position:absolute;z-index:5;inset:calc(100% + 4px) 10px auto 10px;pointer-events:none;}
        .editor-popups > :not([hidden]) {
          pointer-events:auto;max-height:min(350px,48vh);overflow:auto;border:1px solid #dfe3ef;
          border-radius:10px;box-shadow:0 8px 24px #17204435;
        }
        .editor-popups:has(> :not([hidden])) {display:block;}
        .command-palette {
          position:absolute;z-index:6;display:flex;flex-direction:column;gap:4px;
          background:#fff;padding:6px;border:1px solid #dfe3ef;border-radius:8px;
          box-shadow:0 6px 18px #17204430;overflow:hidden;
        }
        .command-palette input {width:100%;flex:none;min-height:30px;}
        .command-list {min-height:0;overflow:auto;overscroll-behavior:contain;}
        .command-palette.at-caret > small {display:none;}
        .command-palette.at-caret .command-group > p {display:none;}
        .command-palette.at-caret .command-item {padding-block:3px;}
        .command-group {display:grid;grid-template-columns:minmax(0,1fr);}
        .command-group > p,.command-palette > small {font-size:11px;color:#59647c;margin:5px 5px 3px;}
        .command-item {width:100%;text-align:left;border-color:transparent;padding:4px 6px;font-size:13px;}
        .command-item[aria-current="true"] {background:#e8ebff;border-color:#cdd5fa;}
        button.commands-toggle {font-weight:600;}
        .mention-chip { color:#1769a3;background:#e6f3ff;border-radius:4px;padding:0 3px;white-space:nowrap; }
        .template-library {
          display:flex;flex-direction:column;align-self:stretch;
          flex:0 0 320px;width:320px;max-width:42%;min-width:0;min-height:0;overflow:hidden;
          background:#f9faff;border-inline-start:1px solid #e6e9f2;
        }
        .template-toolbar {flex:none;padding:14px 14px 8px;border-block-end:1px solid #e6e9f2;}
        .template-heading {display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;}
        .template-heading h3 {margin:0;font-size:15px;}
        .template-close {min-width:30px;padding:3px 7px;}
        .template-filters,.template-tools {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-bottom:6px;}
        .template-filters input,.template-filters select,.template-tools select,.template-tools button {width:100%;min-width:0;}
        .template-tools button {white-space:normal;padding-inline:5px;}
        .template-list {
          display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:5px;
          padding:8px 14px 14px;min-height:0;overflow:auto;overscroll-behavior:contain;
        }
        .template-row {display:flex;gap:4px;min-width:0;align-items:center;}
        .template-open {flex:1;min-width:0;text-align:left;white-space:normal;}
        .template-open small {display:block;color:#59647c;text-wrap:pretty;}
        .template-list > p,.template-status {margin:5px 0;color:#59647c;font-size:12px;}
        .template-status[data-error] {color:#b43b46;}
        .template-status:empty {display:none;}
        .template-form {display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0;}
        .template-form label {font-size:12px;}
        .work-emoji-bar { padding: 8px 20px; background: #f9faff; border-bottom: 1px solid #e6e9f2; }
        .work-emoji-bar input { width: min(320px, 100%); }
        .work-emoji-grid {
          display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;
          max-height: min(112px, 23vh); overflow: auto; overscroll-behavior: contain;
        }
        .work-emoji-tile { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px; }
        .work-emoji-glyph { font: 17px/1.2 "Segoe UI Emoji", "Apple Color Emoji", sans-serif; }
        .work-picker-icon, .canvas img.work-inline-icon { width: 20px; height: 20px; object-fit: contain; display: inline-block; vertical-align: middle; }
        .style-menu { position: relative; }
        .style-menu summary {
          padding: 5px 9px; border: 1px solid #dfe3ef; border-radius: 7px; background: #fff; cursor: pointer;
        }
        .style-menu[open] summary { border-color: #b7c1f1; }
        .style-options {
          position: absolute; z-index: 3; inset: calc(100% + 4px) auto auto 0;
          width: min(258px, calc(100vw - 54px)); max-height: min(410px, 53vh);
          padding: 6px; border: 1px solid #dfe3ef; border-radius: 10px; background: #fff;
          overflow: auto; box-shadow: 0 8px 26px #17204430;
        }
        .style-option, .size-option { border-color: transparent; padding: 3px 6px; }
        .style-option {
          display: flex; width: 100%; align-items: baseline; justify-content: space-between;
          gap: 5px; text-align: left;
        }
        .style-option small, .size-option small { color: #53617b; font-size: 11px; }
        .manual-sizes {
          display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2px;
          margin-top: 5px; padding-top: 5px; border-top: 1px solid #dfe3ef;
        }
        .size-option { display: grid; justify-items: center; align-content: end; line-height: 1.15; }
        .bold { font-weight: 800; } .italic { font-style: italic; }
        .underline { text-decoration: underline; } .strikeThrough { text-decoration: line-through; }
        input, select {
          min-height: 33px; color: inherit; border: 1px solid #dfe3ef; border-radius: 7px;
          background: #fff; padding: 4px 7px;
        }
        .hex { width: 84px; letter-spacing: .015em; }
        .inline-form {
          display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
          padding: 10px 20px; background: #edf0fc; border-bottom: 1px solid #e0e5f7;
        }
        .inline-form input[inputmode="url"] { flex: 1 1 240px; min-width: 0; }
        .palette { gap: 7px; }
        .palette input[type="color"] { width: 41px; padding: 3px; cursor: pointer; }
        .swatch::before {
          display: inline-block; vertical-align: -.1em; width: .85em; height: .85em; margin-right: .4em;
          border-radius: 50%; background: var(--swatch); content: "";
        }
        .disk-help { flex-basis: 100%; color: #4b536b; margin: 0; }
        .folder { width: 115px; }
        .thumbnail-option { display: flex; align-items: center; gap: 5px; cursor: pointer; }
        .thumbnail-option input { margin: 0; min-height: auto; }
        .settings-panel { padding: 12px 20px; background: #fff; border-bottom: 1px solid #e6e9f2; }
        .settings-panel h3 { margin: 0 0 8px; font-size: 16px; }
        .settings-panel p { margin: 6px 0 0; max-width: 65ch; color: #4b536b; }
        .settings-panel .status:empty { display: none; }
        .center {background:#fff;}
        .workspace {display:flex;flex-direction:column;min-height:100%;min-width:0;}
        .workspace > .canvas:not(.preview),.workspace > .source {flex:1 0 auto;}


        .canvas, .source {
          width:100%;min-height:160px;padding:clamp(14px,2.4vw,25px);
          border:0;border-radius:0;background:#fff;
          color: #242a3b; line-height: 1.48; font-size: 15px; overflow-wrap: anywhere;
          white-space: pre-wrap;
        }
        .canvas > div { min-height: 1.48em; }
        .workspace > .canvas:focus,.workspace > .source:focus {outline:0;}
        .workspace > .source {resize:none;}

        .canvas:empty::before { content: attr(aria-placeholder); color: #677188; pointer-events: none; }
        .canvas a { color: #344cb2; text-decoration: underline; }
        .canvas code { font: .93em/1.5 ui-monospace, Consolas, monospace; background: #e8ecf5; padding-inline: .25em; }
        .quote { border-inline-start: 3px solid #8da1e7; color: #44536d; padding-inline-start: 10px; }
        .canvas .quote + .quote { padding-top: 1px; }
        .quote-mark { color: #5263a0; }
        .source { resize: vertical; font: 13px/1.6 ui-monospace, Consolas, monospace; }
        .preview-area {display:grid;justify-items:start;gap:10px;padding:14px;}
        .preview {
          width:min(100%,650px);min-height:90px;background:#eaf4fb;border:1px solid #d3e6ee;border-radius:10px;
          transition: width 150ms ease;
        }
        .preview[data-narrow] { width: min(100%, 300px); }
        .preview-note { margin: 0; color: #4d5771; font-size: 13px; }
        .media-row { margin-block: 8px; min-width: 0; user-select: all; }
        .media-list { display: flex; gap: 8px; flex-wrap: wrap; }
        .media-list.gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 125px), 1fr)); }
        .media-list figure { position: relative; min-width: 0; max-width: 100%; margin: 0; }
        .remove-image { position: absolute; inset: 3px 3px auto auto; padding: 1px 5px; line-height: 1.15; }
        .media-list figcaption { color: #4b536b; font-size: 12px; }
        .media-list img { display: block; width: auto; height: auto; max-width: 100%; max-height: 200px; object-fit: contain; border-radius: 8px; }
        .canvas:not(.preview) .media-list.single img { max-height: min(42vh, 360px); }
        .media-list img[draggable="true"] { cursor: grab; }
        .media-list .broken { display: block; min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
        .media-list .broken[hidden] { display: none; }
        .media-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; user-select: none; }
        .media-tools button { font-size: 12px; padding: 4px 7px; }
        .media-tools span { color: #495470; font-size: 12px; }
        .media-tools .media-layout { font-weight: 650; margin-right: 3px; }
        .disk-attachment { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block: 4px; font-size: .9em; }
        .delivery { flex: none; border-top: 1px solid #dfe4f1; }
        .delivery a { color: #344cb2; }
        .handoff-notice {
          position: fixed; z-index: 2147483647; inset: auto 16px 16px auto; max-width: min(420px, 85vw);
          margin: 0; padding: 10px 13px; border: 1px solid #bec8ea; border-radius: 9px;
          color: #232d51; background: #f0f3ff; box-shadow: 0 8px 22px #17204430; pointer-events: none;
        }
        footer {position:relative;z-index:3;border-top:1px solid #e6e9f2;flex-wrap:wrap;gap:6px;}
        footer > .group {margin-left:auto;}
        footer > .status:empty {display:none;}
        .draft-picker summary {
          display: flex; align-items: center; gap: 9px; list-style: none; cursor: pointer;
          padding: 6px 10px; white-space: nowrap; border: 1px solid #dfe3ef; border-radius: 7px; background: #fff;
        }
        .draft-picker summary::-webkit-details-marker { display: none; }
        .draft-picker summary::after {
          content: ""; width: 7px; height: 7px; margin-block-end: 4px; transform: rotate(45deg);
          border-block-end: 1px solid currentColor; border-inline-end: 1px solid currentColor;
        }
        .draft-picker[open] summary::after { transform: rotate(225deg); margin-block: 4px 0; }
        .draft-list {
          position: absolute; z-index: 4; inset: auto 20px calc(100% + 6px) auto;
          width: min(340px, calc(100% - 40px)); max-height: min(260px, 42vh); padding: 5px;
          margin: 0; list-style: none; overflow: auto; overscroll-behavior: contain;
          border: 1px solid #dfe3ef; border-radius: 10px; background: #fff; box-shadow: 0 8px 26px #17204430;
        }
        .draft-row { display: grid; grid-template-columns: minmax(0, 1fr) 36px; align-items: center; gap: 4px; }
        .draft-open { display: grid; gap: 2px; min-width: 0; text-align: left; }
        .draft-open span { overflow: hidden; text-overflow: ellipsis; }
        .draft-open small { font-size: 11px; color: #53617b; }
        button.draft-open, button.draft-remove { border-color: transparent; background: transparent; }
        button.draft-remove { padding: 0; min-height: 36px; font-size: 21px; line-height: 1; color: #a42443; }
        @media (hover: hover) {
          .draft-row:not(:hover):not(:focus-within) .draft-remove { opacity: 0; }
        }
        .status { margin: 0; flex: 1 1 200px; color: #465474; font-size: 13px; overflow-wrap: anywhere; }
        .status[data-error] { color: #a42443; }
        .primary { color: #fff; background: #495acc; border-color: #495acc; font-weight: 650; }
        .primary:not(:disabled):hover { color: #fff; background: #3d4cbb; border-color: #3d4cbb; }
        @media (max-width: 690px) {
          .template-library {
            position:absolute;z-index:5;inset:0 0 0 auto;width:min(330px,100%);max-width:100%;
            box-shadow:-8px 0 24px #17204430;
          }
        }
        @media (max-width: 600px) {
          dialog,dialog[data-library-open] {width:calc(100vw - 12px);}
          .frame {height:min(88vh,730px);}
          header, footer, .bar, .inline-form { padding-inline: 10px; }
          .settings-panel { padding-inline: 10px; }
          header {flex-wrap:wrap;gap:4px;}
          .mode-switch button {font-size:12px;padding-inline:5px;}
          header > .group {gap:3px;}
          header > .group button {font-size:12px;padding-inline:5px;}

          footer { gap: 5px; }
          .draft-list { right: 10px; width: min(340px, calc(100% - 20px)); }
          .status { flex-basis: 100%; }
        }
        @media (prefers-color-scheme: dark) { ${darkStyles} }
        @media (prefers-reduced-motion: reduce) { .preview { transition: none; } }
      `);
      editorModules.sheet = sheet;
      const darkSheet = new CSSStyleSheet();
      darkSheet.replaceSync(darkStyles);
      editorModules.darkSheet = darkSheet;
    })();

    (() => {
      'use strict';

      const { core, disk, composer, settings, examples, workEmoji, templateLibrary, sheet, darkSheet } = editorModules;
      const origin = location.origin;
      const mounts = new Map();
      const memory = new Map();
      const uploadJobs = new Map();
      const sendWatchers = new Map();
      const deletingDrafts = new Set();
      let state;
      let scanFrame;
      let mentionPicker;
      let backupTimer;

      const element = (tag, properties = {}) => Object.assign(document.createElement(tag), properties);
      function button(label, action, className = '', title = label) {
        const node = element('button', { type: 'button', textContent: label, className, title });
        node.dataset.action = action;
        node.setAttribute('aria-label', title);
        return node;
      }
      function group(...nodes) {
        const wrapper = element('div', { className: 'group' });
        wrapper.append(...nodes);
        return wrapper;
      }
      function field(tag, label, properties = {}) {
        const node = element(tag, properties);
        node.setAttribute('aria-label', label);
        return node;
      }
      function select(label, options) {
        const node = field('select', label);
        for (const [value, text] of options) node.add(new Option(text, value));
        return node;
      }
      function attachShadow() {
        const host = element('div');
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [sheet];
        return { host, shadow };
      }

      const { host, shadow } = attachShadow();
      host.dataset.betterbitrixEditor = 'dialog';
      const themeRoot = document.documentElement;
      const syncEditorTheme = () => {
        shadow.adoptedStyleSheets = themeRoot.getAttribute('data-betterbitrix-chat-theme') === 'dark' ? [sheet, darkSheet] : [sheet];
      };
      syncEditorTheme();
      new MutationObserver(syncEditorTheme).observe(themeRoot, {
        attributes: true, attributeFilter: ['data-betterbitrix-chat-theme']
      });
      const dialog = element('dialog');
      dialog.setAttribute('aria-labelledby', 'editor-title');
      const mentionPortal = element('div', { slot: 'native-mention-picker' });
      mentionPortal.dataset.betterbitrixMentionPortal = '';
      mentionPortal.style.cssText = 'position:fixed;inset:0;z-index:1000;pointer-events:none';
      const mentionAnchor = element('span', { className:'bb-native-mention-anchor' });
      mentionAnchor.style.cssText = 'position:absolute;display:block;width:1px;pointer-events:none';
      mentionAnchor.setAttribute('aria-hidden','true');
      const mentionPortalStyle = element('style', { textContent:
        '[data-betterbitrix-mention-portal] > :not(.bb-native-mention-anchor){pointer-events:auto}' });
      document.head.append(mentionPortalStyle);
      const mentionSlot = element('slot', { name: 'native-mention-picker' });
      host.append(mentionPortal);
      const frame = element('div', { className: 'frame' });
      const header = element('header');
      const settingsToggle = button('Настройки', 'settings');
      settingsToggle.setAttribute('aria-controls', 'editor-settings');
      const headerActions = group(settingsToggle, button('', 'close', 'close', 'Закрыть'));
      header.append(element('h2', { id: 'editor-title', className:'sr-only', textContent: 'Редактор сообщения' }), headerActions);

      const center = element('div', { className: 'center' });
      const nav = element('nav', { className:'mode-switch' });
      const tabs = group(button('Редактор', 'visual', 'tab'), button('Предпросмотр', 'preview', 'tab'), button('BBCode', 'source', 'tab'));
      const widths = group(button('Широкий', 'wide', 'width'), button('Узкий', 'narrow', 'width'));
      const clearEditor = button('Очистить', 'clear-editor', 'clear-editor', 'Очистить поле (можно отменить)');
      nav.append(tabs, widths);
      header.insertBefore(nav, headerActions);

      const toolbar = element('div', { className:'toolbar selection-toolbar', hidden:true });
      toolbar.setAttribute('aria-label', 'Форматирование');
      const styles = [['B', 'bold', 'Жирный'], ['I', 'italic', 'Курсив'], ['U', 'underline', 'Подчёркнутый'], ['S', 'strikeThrough', 'Зачёркнутый']];
      const styleMenu = element('details', { className: 'style-menu' });
      const styleSummary = element('summary', { textContent: 'Стиль' });
      styleSummary.setAttribute('aria-label', 'Стиль абзаца и размер текста');
      const styleOptions = element('div', { className: 'style-options' });
      for (const [value, label, size, bold] of [
        ['normal', 'Обычный текст', 15], ['heading', 'Заголовок', 24, true], ['section', 'Раздел', 18, true], ['caption', 'Подпись', 12]
      ]) {
        const option = button('', 'style', 'style-option', label);
        option.dataset.style = value;
        const sample = element('span', { textContent: label });
        sample.style.fontSize = size + 'px';
        if (bold) sample.style.fontWeight = '700';
        option.append(sample, element('small', { textContent: value === 'normal' ? 'По умолчанию' : size + ' px' }));
        styleOptions.append(option);
      }
      const manualSizes = element('div', { className: 'manual-sizes' });
      for (let size = 8; size <= 30; size++) {
        const option = button('', 'style', 'size-option', size + ' px');
        option.dataset.style = size;
        const sample = element('span', { textContent: 'Аа' });
        sample.style.fontSize = size + 'px';
        option.append(sample, element('small', { textContent: String(size) }));
        manualSizes.append(option);
      }
      styleOptions.append(manualSizes);
      styleMenu.append(styleSummary, styleOptions);
      const hex = field('input', 'Цвет HEX', { className: 'hex', placeholder: '#RRGGBB', maxLength: 7, spellcheck: false });
      const picker = field('input', 'Выбрать цвет на палитре', { type: 'color', value: '#4799dc' });
      const accent = select('Пресет', [['', 'Пресеты']]);
      for (const [prefix, label, entries] of [['callout', 'Информационные блоки', core.callouts], ['template', 'Шаблоны сообщений', core.templates],
        ['example', 'Примеры сообщений', examples]]) {
        const options = element('optgroup', { label });
        for (const [key, { title, symbol }] of Object.entries(entries)) {
          options.append(new Option([symbol, title].filter(Boolean).join(' '), `${prefix}:${key}`));
        }
        accent.append(options);
      }
      const colorToggle = button('Цвет', 'palette');
      const mentionToggle = button('+ Сотрудник', 'mention', '', 'Упомянуть сотрудника');
      mentionToggle.setAttribute('aria-haspopup', 'dialog');
      mentionToggle.setAttribute('aria-expanded', 'false');
      const templateToggle = button('Шаблоны', 'template-library');
      templateToggle.setAttribute('aria-controls', 'editor-template-library');
      templateToggle.setAttribute('aria-expanded', 'false');
      const templatePanel = element('aside', { id:'editor-template-library', className:'template-library', hidden:true });
      templatePanel.setAttribute('aria-label', 'Библиотека шаблонов');
      const categoryChoices = Object.entries(templateLibrary.categories);
      const templateScope = select('Группа шаблонов', [['', 'Все'], ...categoryChoices, ['own', 'Мои']]);
      const templateQuery = field('input', 'Поиск шаблонов', { type:'search', placeholder:'Найти шаблон…', maxLength:60, autocomplete:'off' });
      const templateSave = button('Сохранить', 'template-create', '', 'Сохранить текущий черновик как шаблон');
      const templateList = element('div', { className:'template-list' });
      const templateStatus = element('p', { className:'template-status' });
      templateStatus.setAttribute('role', 'status');
      const templateForm = element('form', { className:'template-form', hidden:true });
      const templateName = field('input', 'Название шаблона', { type:'text', placeholder:'Название шаблона', maxLength:60, required:true, autocomplete:'off' });
      const templateCategory = select('Категория своего шаблона', categoryChoices);
      const templateUseDraft = field('input', 'Обновить текст из редактора', { type:'checkbox' });
      const templateUseDraftLabel = element('label');
      templateUseDraftLabel.append(templateUseDraft, ' Обновить текст из редактора');
      const templateSubmit = button('Сохранить', 'template-submit');
      templateSubmit.type = 'submit';
      const templateRemove = button('Удалить', 'template-remove');
      templateForm.append(templateName, templateCategory, templateUseDraftLabel, templateSubmit, button('Отмена', 'template-cancel'), templateRemove);
      const templateHeading = element('div', { className:'template-heading' });
      templateHeading.append(element('h3', { textContent:'Библиотека' }),
        button('×', 'template-close', 'template-close', 'Скрыть библиотеку'));
      const templateFilters = group(templateQuery, templateScope);
      templateFilters.classList.add('template-filters');
      const templateTools = group(accent, templateSave);
      templateTools.classList.add('template-tools');
      const templateToolbar = element('div', { className:'template-toolbar' });
      templateToolbar.append(templateHeading, templateFilters, templateTools, templateForm, templateStatus);
      templatePanel.append(templateToolbar, templateList);
      headerActions.prepend(templateToggle);
      const workToggle = button('Эмодзи', 'work-emoji', '', 'Рабочие эмодзи');
      workToggle.setAttribute('aria-controls', 'editor-work-emoji');
      workToggle.setAttribute('aria-expanded', 'false');
      const workBar = element('section', { id: 'editor-work-emoji', className: 'work-emoji-bar', hidden: true });
      workBar.setAttribute('aria-label', 'Рабочие эмодзи');
      const workFilter = field('input', 'Поиск рабочих эмодзи', {
        type: 'search', placeholder: 'Jira, созвон, дедлайн…', maxLength: 80, autocomplete: 'off'
      });
      const workGrid = element('div', { className: 'work-emoji-grid' });
      workBar.append(workFilter, workGrid);
      const linkToggle = button('Ссылка', 'link');
      const quoteToggle = button('❞', 'quote', 'icon', 'Цитата');
      toolbar.append(...styles.map(([label, action, title]) => button(label, action, `icon ${action}`, title)), linkToggle, quoteToggle, colorToggle, styleMenu);
      const commandControls = element('div', { hidden:true });
      commandControls.append(button('↶', 'undo', 'icon', 'Отменить'), button('↷', 'redo', 'icon', 'Повторить'),
        clearEditor, button('Изображения', 'media'), mentionToggle, workToggle);
      const commandsToggle = button('Ещё ▾', 'editor-commands', 'commands-toggle', 'Команды редактора');
      commandsToggle.setAttribute('aria-controls', 'editor-command-palette');
      commandsToggle.setAttribute('aria-expanded', 'false');
      // Visible shortcuts and the command palette invoke the same editor actions.
      const quickBar = element('div', { className:'quick-toolbar' });
      quickBar.setAttribute('role','toolbar');
      quickBar.setAttribute('aria-label','Инструменты редактора');
      quickBar.setAttribute('aria-orientation','horizontal');
      const quickIcons = {
        undo:'<path d="M8 5 3 10l5 5M3 10h10a5 5 0 0 1 5 5v2"/>',
        redo:'<path d="m16 5 5 5-5 5m5-5H11a5 5 0 0 0-5 5v2"/>',
        palette:'<path d="m5 17 5-12h2l5 12M7 13h8m-11 7h16"/>',
        link:'<path d="M10 13.9a3.4 3.4 0 0 0 4.8 0l3.6-3.6a3.4 3.4 0 0 0-4.8-4.8l-1.6 1.6m2 3a3.4 3.4 0 0 0-4.8 0l-3.6 3.6a3.4 3.4 0 0 0 4.8 4.8l1.6-1.6"/>',
        media:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/>',
        mention:'<circle cx="11" cy="11.5" r="3.1"/><path d="M14.2 8.4v5a2 2 0 0 0 4 0v-2a7 7 0 1 0-2.9 5.5"/>',
        'work-emoji':'<circle cx="12" cy="12" r="8"/><path d="M8.5 13.5c1.8 2.5 5.2 2.5 7 0M9 10h.1m5.8 0h.1"/>',
        quote:'<path d="M6 9h4v4H6zm8 0h4v4h-4zM10 13c0 2-1 3-2.5 4M18 13c0 2-1 3-2.5 4"/>',
        bullet:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
        number:'<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 11a1.5 1.5 0 1 1 2.4 1.2L3.5 14h3M3.5 17h2.7l-1.6 1.5c2.6-.3 2.2 2.8-1 2"/>',
        separator:'<path d="M4 12h16"/>'
      };
      const makeQuick = (action, label, glyph = '') => {
        const node = button(glyph, 'quick-tool', 'quick-button', label);
        node.dataset.quick = action;
        if (quickIcons[action]) node.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + quickIcons[action] + '</svg>';
        if (['bold','italic','underline','strikeThrough'].includes(action)) {
          node.classList.add(action);
          node.setAttribute('aria-pressed','false');
        }
        return node;
      };
      const quickGroup = (label, ...controls) => {
        const node = element('div',{ className:'quick-group' });
        node.setAttribute('role','group');
        node.setAttribute('aria-label',label);
        node.append(...controls);
        return node;
      };
      const quickStyle = select('Стиль абзаца', [
        ['', 'Стиль'], ['normal','Обычный'], ['heading','Заголовок'], ['section','Раздел'], ['caption','Подпись']
      ]);
      quickStyle.className = 'quick-style';
      const quickSize = select('Размер текста', [['','Размер'], ...Array.from({ length:23 }, (_, i) => [String(i+8), String(i+8) + ' px'])]);
      quickSize.className = 'quick-size';
      const quickColor = makeQuick('palette','Цвет текста');
      quickColor.classList.add('quick-labeled');
      quickColor.append(element('span',{ textContent:'Цвет' }));
      const historyTools = quickGroup('История',makeQuick('undo','Отменить'),makeQuick('redo','Повторить'));
      const textTools = quickGroup('Форматирование',quickStyle,quickSize,
        ...styles.map(([glyph,action,label])=>makeQuick(action,label,glyph)),
        quickColor,makeQuick('bullet','Маркированный список'),makeQuick('number','Нумерованный список'),
        makeQuick('quote','Цитата'),makeQuick('separator','Разделитель'));
      const insertTools = quickGroup('Вставка',makeQuick('link','Ссылка'),makeQuick('media','Изображения'),
        makeQuick('mention','Упомянуть сотрудника'),makeQuick('work-emoji','Рабочие эмодзи'));
      quickBar.append(historyTools,textTools,insertTools,quickGroup('Другие действия',commandsToggle));
      historyTools.firstElementChild.tabIndex = 0;
      for (const control of [...quickBar.querySelectorAll('button,select')].slice(1)) control.tabIndex = -1;

      function quickAvailability(mode) {
        utilityStrip.hidden = mode === 'preview';
        textTools.hidden = insertTools.hidden = mode !== 'visual';
        if (utilityStrip.hidden) return;
        const available = quickFocusable();
        if (!available.some(node=>node.tabIndex===0)) quickFocusAt(available[0]);
      }
      function quickFocusable() {
        return [...quickBar.querySelectorAll('button,select')].filter(el=>!el.disabled && !el.closest('[hidden]'));
      }
      function quickFocusAt(node, focus = false) {
        if (!node) return;
        for (const el of quickBar.querySelectorAll('button,select')) el.tabIndex = el === node ? 0 : -1;
        if (focus) node.focus();
      }
      function refreshQuickFormatting() {
        const selected = getSelection();
        const available = state?.mode==='visual' && state.ready && !!selected?.anchorNode && canvas.contains(selected.anchorNode);
        for (const node of textTools.querySelectorAll('[aria-pressed]')) {
          let active = false;
          if (available) {
            try { active = document.queryCommandState(node.dataset.quick); } catch { /* Browser-specific formatting state. */ }
          }
          node.setAttribute('aria-pressed',String(active));
        }
      }

      const commandPanel = element('section', { id:'editor-command-palette', className:'command-palette', hidden:true });
      commandPanel.setAttribute('aria-label', 'Команды редактора');
      const commandQuery = field('input', 'Поиск команды', { type:'search', placeholder:'Ссылка, галерея, список…', autocomplete:'off' });
      const commandList = element('div', { className:'command-list' });
      const commandHint = element('small', { textContent:'↑ ↓ выбор · Enter выполнить · Esc закрыть' });
      commandPanel.append(commandQuery, commandList, commandHint);
      const commandGroups = [
        ['Вставить', [['link','Ссылка','url'],['media','Изображения','картинка фото галерея'],['mention','Упомянуть сотрудника','имя тег'],['work-emoji','Рабочие эмодзи','jira miro смайл'],['quote','Цитата','блок']]],
        ['Формат', [['style-heading','Заголовок','стиль h1'],['style-normal','Обычный текст','без размера'],['bullet','Маркированный список','буллет'],['number','Нумерованный список','цифры'],['todo','Пункты задач','чеклист'],['done','Отметить выполненным','чеклист'],['separator','Разделитель','линия'],['code','Блок кода','моноширинный code']]],
        ['Черновик', [['undo','Отменить','ctrl z undo'],['redo','Повторить','redo'],['clear-editor','Очистить поле','удалить текст']]]
      ];
      let commandTrigger = null;
      let commandPositionAnchor = null;
      let activeCommand = 0;
      const paletteBar = element('div', { className: 'inline-form palette', hidden: true });
      for (const { title, color } of core.palette) {
        const swatch = button(title, 'swatch', 'swatch');
        swatch.dataset.color = color;
        swatch.style.setProperty('--swatch', color);
        paletteBar.append(swatch);
      }
      paletteBar.append(picker, hex, button('Применить HEX', 'color'), button('Без цвета', 'clear-color'));

      const urlBar = element('form', { className: 'inline-form', hidden: true });
      const urlField = field('input', 'Адрес ссылки', { type: 'text', inputMode: 'url', placeholder: 'https://…', spellcheck: false, autocomplete: 'off' });
      const urlLabel = field('input', 'Текст ссылки', { type: 'text', placeholder: 'Текст ссылки' });
      const files = field('input', 'Выбрать файлы', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp', hidden: true });
      const chooseFiles = button('Выбрать файлы', 'files');
      const thumbnails = field('input', 'Миниатюры', { type: 'checkbox' });
      const thumbnailsLabel = element('label', { className: 'thumbnail-option' });
      thumbnailsLabel.append(thumbnails, 'Миниатюры');
      const urlOk = button('Вставить', 'url-ok');
      urlOk.type = 'submit';
      const mediaHelp = element('span', { className: 'disk-help', textContent: 'Одна картинка — отдельная строка. Несколько адресов или файлов за раз — галерея.' });
      urlBar.append(urlField, urlLabel, urlOk, chooseFiles, thumbnailsLabel, button('Отмена', 'url-cancel'), files, mediaHelp);

      const diskBar = element('div', { className: 'inline-form', hidden: true });
      const diskFolder = element('span', { className: 'disk-help' });
      const diskSettings = button('Указать папку', 'settings');
      const upload = button('Загрузить на Диск', 'upload');
      diskBar.append(upload, diskSettings, diskFolder);
      const settingsPanel = element('section', { id: 'editor-settings', className: 'settings-panel', hidden: true });
      settingsPanel.setAttribute('aria-labelledby', 'disk-settings-title');
      const settingsForm = element('form', { className: 'settings-form' });
      const folder = field('input', 'ID папки Диска', { id: 'editor-disk-folder', className: 'folder', inputMode: 'numeric', placeholder: 'ID папки', maxLength: 15 });
      const folderHelp = element('p', { id: 'editor-disk-help', textContent: 'Укажите папку с доступом для получателей. Настройка общая для всех чатов этого аккаунта на портале. Пустое поле сбрасывает выбор.' });
      folder.setAttribute('aria-describedby', folderHelp.id);
      const saveSetting = button('Сохранить', 'settings-save', 'primary');
      saveSetting.type = 'submit';
      const settingsMessage = element('p', { className: 'status' });
      settingsMessage.setAttribute('role', 'status');
      settingsForm.append(group(element('label', { htmlFor: folder.id, textContent: 'ID папки Диска' }), folder, saveSetting, button('Отмена', 'settings-close')),
        folderHelp, settingsMessage);
      settingsPanel.append(element('h3', { id: 'disk-settings-title', textContent: 'Диск Битрикс24' }), settingsForm);
      const delivery = element('div', { className: 'inline-form delivery', hidden: true });
      const deliveryNote = element('p', { className: 'disk-help' });
      const confirmDelivery = button('Перенести текст', 'confirm-text');
      const nativeImage = button('Вложение через Ctrl+V', 'native-image');
      const deliveryDownloads = group();
      delivery.append(deliveryNote, confirmDelivery, nativeImage, button('К загрузке на Диск', 'disk-options'), deliveryDownloads);
      const handoffNotice = element('p', { className: 'handoff-notice', hidden: true });
      handoffNotice.setAttribute('role', 'status');

      const workspace = element('div', { className: 'workspace' });
      const canvas = field('div', 'Текст сообщения', { className: 'canvas', contentEditable: 'true', spellcheck: true });
      canvas.setAttribute('role', 'textbox');
      canvas.setAttribute('aria-multiline', 'true');
      canvas.setAttribute('aria-placeholder', 'Напишите сообщение или вставьте изображение');
      const source = field('textarea', 'Исходный BBCode', { className: 'source', spellcheck: false, hidden: true });
      const previewArea = element('div', { className: 'preview-area', hidden: true });
      const preview = element('div', { className: 'canvas preview' });
      previewArea.append(preview, element('p', { className: 'preview-note', textContent: 'Приблизительный вид. Размер превью и перенос изображений зависят от клиента Битрикс24.' }));
      workspace.append(canvas, source, previewArea);
      const editorChrome = element('div', { className: 'editor-chrome' });
      editorChrome.append(toolbar);
      const editorPopups = element('div', { className:'editor-popups' });
      editorPopups.append(workBar, paletteBar, urlBar);
      center.append(diskBar, settingsPanel, workspace);

      const footer = element('footer');
      const status = element('p', { className: 'status' });
      status.setAttribute('role', 'status');
      const apply = button('В поле чата', 'apply', 'primary');
      const send = button('Отправить', 'send', 'primary');
      const recover = button('Восстановить черновик', 'recover');
      recover.hidden = true;
      const draftPicker = element('details', { className: 'draft-picker' });
      const draftSummary = element('summary', { textContent: 'Открыть черновик…' });
      const draftList = element('ul', { className: 'draft-list' });
      draftList.setAttribute('aria-label', 'Сохранённые черновики');
      draftPicker.append(draftSummary, draftList);
      draftPicker.hidden = true;
      footer.append(status, group(recover, draftPicker, apply, send));
      const utilityStrip = element('div', { className:'utility-strip' });
      utilityStrip.append(quickBar, editorPopups);
      const editorMain = element('div', { className:'editor-main' });
      editorMain.append(header, utilityStrip, center, delivery, footer, editorChrome, commandPanel, commandControls);
      frame.append(editorMain, templatePanel);
      dialog.append(frame, mentionSlot);
      shadow.append(dialog, handoffNotice);
      document.body.append(host);

      function say(message = '', error = false) {
        status.textContent = message;
        status.toggleAttribute('data-error', error);
      }

      function pictureRow(row, editable) {
        const wrapper = element('div', { className: 'media-row' });
        wrapper.dataset.images = core.mediaSource(row);
        wrapper.contentEditable = 'false';
        const allIcons = row.every(image => image.icon);
        const list = element('div', { className: `media-list ${allIcons ? 'thumbnails' : row.length === 1 ? 'single' : 'gallery'}` });
        const controls = element('div', { className: 'media-tools' });
        const layout = element('span', { className: 'media-layout', textContent: allIcons ? `Миниатюры · ${row.length}` :
          row.length === 1 ? 'Одиночное изображение' : `Галерея · ${row.length}` });
        for (const [index, image] of row.entries()) {
          const local = state.files.get(image.id);
          const displayUrl = image.url ?? local?.view;
          const objectUrl = local?.objectUrl;
          const href = displayUrl ?? objectUrl;
          const label = local?.file.name ?? image.icon?.title?.replaceAll('_', ' ') ?? 'Изображение';
          const figure = element('figure');
          figure.dataset.position = index;
          if (href) {
            const pic = element('img', { alt: label, draggable: false, referrerPolicy: 'same-origin', src: editable ? objectUrl ?? href : href });
            if (image.icon) {
              pic.style.maxWidth = `min(100%, ${image.icon.width ?? image.icon.size ?? 100}px)`;
              pic.style.maxHeight = `${image.icon.height ?? image.icon.size ?? 100}px`;
              if (image.icon.title) pic.title = label;
            }
            const link = element('a', { href, target: '_blank', rel: 'noopener noreferrer', title: 'Открыть изображение' });
            if (editable) {
              figure.append(pic);
              pic.draggable = true;
            }
            else { link.append(pic); figure.append(link); }
            const fallback = element('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: displayUrl ?? label, className: 'broken', hidden: true });
            figure.append(fallback);
            const status = uploadJobs.has(image.id) ? (local?.diskId ? 'Проверяем ссылку Диска…' : 'Загружаем на Диск…') :
              local?.error || (local?.uncertain ? 'Диск не подтвердил загрузку.' : local && !displayUrl ? 'Локальный файл' : '');
            if (status) figure.append(element('figcaption', { textContent: status }));
          } else {
            figure.append(element('span', { textContent: 'Файл недоступен. Добавьте изображение заново.' }));
          }
          if (editable && row.length > 1) {
            const remove = button('×', 'remove-image', 'remove-image', `Удалить изображение ${index + 1}`);
            figure.append(remove);
          }
          list.append(figure);
          if (editable && local) {
            if (!local.view) {
              const resolve = button(local.diskId ? `Ссылка для файла №${local.diskId}` : 'Указать ссылку', 'resolve');
              resolve.dataset.id = image.id;
              controls.append(resolve);
              if (local.diskId && local.error) {
                const attach = button('Вставить вложение Диска', 'disk-attachment');
                attach.dataset.id = image.id;
                controls.append(attach);
              }
            }
            const save = element('a', { href: objectUrl, download: local.file.name, textContent: 'Скачать оригинал' });
            if (local.view) controls.append(element('a', { href: local.view, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ссылка Диска' }));
            controls.append(save);
          }
        }
        wrapper.append(list);
        if (editable) {
          controls.prepend(layout);
          controls.append(button('Добавить в строку', 'append-row'), button('Подпись', 'caption-row'));
          if (row.length > 1) controls.append(button('Разнести по строкам', 'split-row'));
          controls.append(button('Удалить строку', 'remove-row'));
          wrapper.append(controls);
        }
        return wrapper;
      }

      function workLogo(item, inline = false) {
        const icon = element('img', { alt: '', draggable: false, decoding: 'async', referrerPolicy: 'no-referrer',
          className: inline ? 'work-inline-icon' : 'work-picker-icon', src: item.url });
        if (inline) icon.dataset.workIcon = item.code;
        return icon;
      }

      function renderWorkChoices() {
        const choices = workEmoji.search(workFilter.value).map(item => {
          const tile = button('', 'insert-work-emoji', 'work-emoji-tile', item.title);
          tile.dataset.emoji = item.id;
          const symbol = item.url ? workLogo(item) : element('span', { className: 'work-emoji-glyph', textContent: item.emoji });
          symbol.setAttribute('aria-hidden', 'true');
          tile.append(symbol, element('span', { textContent: item.title }));
          return tile;
        });
        workGrid.replaceChildren(...(choices.length ? choices : [element('span', { textContent: 'Ничего не найдено.' })]));
      }

      function closeCommands(focus = false) {
        if (commandPanel.hidden) return;
        commandPanel.hidden = true;
        commandTrigger = null;
        const anchor = commandPositionAnchor?.button;
        commandPositionAnchor = null;
        commandsToggle.setAttribute('aria-expanded', 'false');
        if (focus) {
          if (anchor?.isConnected) anchor.focus({ preventScroll:true });
          else if (state?.mode === 'source') source.focus();
          else restoreSelection();
        }
      }

      function renderCommands() {
        const words = commandQuery.value.toLocaleLowerCase('ru').replace(/ё/g,'е').trim().split(/\s+/u).filter(Boolean);
        let nextIndex = 0;
        const groups = commandGroups.flatMap(([label, entries]) => {
          if (state?.mode === 'source' && label !== 'Черновик') return [];
          const matches = entries.filter(row => words.every(word => (label + ' ' + row.join(' ')).toLocaleLowerCase('ru').replace(/ё/g,'е').includes(word)));
          if (!matches.length) return [];
          const section = element('div', { className:'command-group' });
          section.append(element('p', { textContent:label }));
          for (const [action, title] of matches) {
            const node = button(title, 'run-command', 'command-item');
            node.dataset.command = action;
            node.setAttribute('aria-current', String(nextIndex++ === activeCommand));
            section.append(node);
          }
          return [section];
        });
        commandList.replaceChildren(...(groups.length ? groups : [element('p', { textContent:'Нет такой команды.' })]));
      }

      function rangeAnchor(range) {
        if (!range || !canvas.contains(range.commonAncestorContainer)) return null;
        const rect = range.getBoundingClientRect();
        return rect.height > 0 ? rect : null;
      }

      function positionCommands() {
        if (commandPanel.hidden || !commandPositionAnchor) return;
        const { button: anchorButton, range, caret } = commandPositionAnchor;
        const area = editorMain.getBoundingClientRect();
        const writing = center.getBoundingClientRect();
        const buttonRect = anchorButton?.getBoundingClientRect();
        const anchor = (buttonRect?.height ? buttonRect : null) ?? rangeAnchor(range) ??
          { left:writing.left + 18, right:writing.left + 18, top:writing.top + 16, bottom:writing.top + 34 };
        const inset = 8, gap = 6;
        const width = Math.min(caret ? 272 : 322, Math.max(100, writing.width - inset * 2));
        const maxHeight = caret ? 180 : 260;
        const belowStart = Math.max(writing.top + 4, anchor.bottom + gap);
        const aboveEnd = Math.min(writing.bottom - 4, anchor.top - gap);
        const below = Math.max(0, writing.bottom - inset - belowStart);
        const above = Math.max(0, aboveEnd - writing.top - inset);
        const flip = caret && below < maxHeight && above > below;
        const room = flip ? above : below;
        const height = Math.min(maxHeight, Math.max(46, room));
        const x = Math.max(writing.left + inset, Math.min(writing.right - width - inset, anchor.left));
        commandPanel.style.width = width + 'px';
        commandPanel.style.maxHeight = height + 'px';
        commandPanel.style.left = x - area.left + 'px';
        const y = flip ? aboveEnd - commandPanel.offsetHeight : belowStart;
        commandPanel.style.top = Math.max(writing.top + 4, Math.min(writing.bottom - commandPanel.offsetHeight - 4, y)) - area.top + 'px';
        commandPanel.dataset.placement = flip ? 'above' : 'below';
      }

      function openCommands(trigger = null, anchorButton = null) {
        if (!state?.ready || state.transferring || state.mode === 'preview') return;
        if (!commandPanel.hidden) { closeCommands(true); return; }
        closeWork();
        closeUrl();
        closeMention();
        paletteBar.hidden = true;
        colorToggle.setAttribute('aria-expanded', 'false');
        styleMenu.open = false;
        commandTrigger = trigger;
        commandPositionAnchor = { button:anchorButton, range:trigger ?? state.range?.cloneRange(), caret:!anchorButton };
        commandPanel.classList.toggle('at-caret', !anchorButton);
        commandQuery.value = '';
        activeCommand = 0;
        commandPanel.hidden = false;
        toolbar.hidden = true;
        commandsToggle.setAttribute('aria-expanded', 'true');
        renderCommands();
        commandList.scrollTop = 0;
        positionCommands();
        commandQuery.focus({ preventScroll:true });
      }

      function runCommand(action) {
        if (commandPanel.hidden || !state?.ready || state.mode === 'preview' ||
            (state.mode === 'source' && !['undo','redo','clear-editor'].includes(action))) return;
        const owner = state;
        if (location.href !== owner.location || composer.context(window, owner.native) !== owner.key ||
            composer.account(window) !== owner.account || !composer.composers(document).includes(owner.native)) {
          closeCommands();
          say('Диалог изменился. Откройте редактор снова.', true);
          return;
        }
        const trigger = commandTrigger;
        closeCommands();
        if (trigger && canvas.contains(trigger.commonAncestorContainer) && trigger.toString() === '/') {
          trigger.deleteContents();
          trigger.collapse(true);
          state.range = trigger;
          restoreSelection();
          record();
        }
        if (action === 'style-heading' || action === 'style-normal') { lineStyle(action.slice(6)); return; }
        if (action === 'code') { lineStyle('code'); return; }
        if (['bullet','number','todo','done','separator'].includes(action)) { lineAction(action); return; }
        const target = [...commandControls.querySelectorAll('button'), linkToggle, quoteToggle].find(button => button.dataset.action === action);
        target?.click();
      }

      let toolbarFrame = 0;
      function syncSelectionToolbar() {
        if (toolbarFrame) return;
        toolbarFrame = requestAnimationFrame(() => {
          toolbarFrame = 0;
          if (!dialog.open || !state?.ready || state.mode !== 'visual' || !commandPanel.hidden) {
            toolbar.hidden = true;
            return;
          }
          if (!toolbar.hidden && (toolbar.contains(shadow.activeElement) || styleMenu.open)) return;
          const selection = getSelection();
          const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
          if (!range || range.collapsed || !canvas.contains(range.commonAncestorContainer) ||
              shadow.activeElement !== canvas || !range.toString().trim()) {
            toolbar.hidden = true;
            return;
          }
          const text = range.getBoundingClientRect(), within = center.getBoundingClientRect(), area = editorMain.getBoundingClientRect();
          if (!text.width || text.bottom < within.top || text.top > within.bottom) {
            toolbar.hidden = true;
            return;
          }
          toolbar.hidden = false;
          const width = toolbar.offsetWidth, height = toolbar.offsetHeight;
          const x = Math.max(8, Math.min(area.width - width - 8, (text.left + text.right - width) / 2 - area.left));
          const above = text.top - height - 8;
          const y = above >= within.top + 2 ? above : Math.min(within.bottom - height - 4, text.bottom + 8);
          toolbar.style.left = x + 'px';
          toolbar.style.top = Math.max(within.top + 2, y) - area.top + 'px';
        });
      }

      function closeTemplatePanel(focus = false) {
        if (templatePanel.hidden) return;
        templatePanel.hidden = true;
        dialog.removeAttribute('data-library-open');
        if (state) state.templateTrial = null;
        templateToggle.setAttribute('aria-expanded', 'false');
        templateForm.hidden = true;
        templateForm.dataset.templateId = '';
        if (focus) templateToggle.focus({ preventScroll:true });
      }

      function templateNotice(message, error = false) {
        templateStatus.textContent = message;
        templateStatus.toggleAttribute('data-error', error);
      }

      function userTemplates() {
        try { return templateLibrary.load(window.localStorage, state?.account); }
        catch {
          templateNotice('Не удалось прочитать свои шаблоны. Готовые по-прежнему доступны.', true);
          return [];
        }
      }

      function renderTemplates() {
        if (templatePanel.hidden) return;
        const entries = templateLibrary.filter(userTemplates(), templateScope.value, templateQuery.value);
        const children = entries.map(item => {
          const row = element('div', { className:'template-row' });
          const insert = button('', 'template-insert', 'template-open', 'Вставить: ' + item.title);
          insert.dataset.templateId = item.id;
          insert.append(element('strong', { textContent:item.title }),
            element('small', { textContent:item.detail ?? templateLibrary.categories[item.category] }));
          row.append(insert);
          if (item.own) {
            const edit = button('Изменить', 'template-edit', '', 'Изменить: ' + item.title);
            edit.dataset.templateId = item.id;
            row.append(edit);
          }
          return row;
        });
        templateList.replaceChildren(...(children.length ? children : [
          element('p', { textContent:templateScope.value === 'own' && !templateQuery.value ?
            'Здесь будут твои шаблоны. Сохрани текущий черновик, чтобы добавить первый.' : 'Ничего не найдено.' })
        ]));
      }

      function templateEntry(id) {
        return templateLibrary.builtins.find(item => item.id === id) ?? userTemplates().find(item => item.id === id);
      }

      function validTemplateSession() {
        return state?.ready && state.mode === 'visual' && !state.transferring &&
          location.href === state.location && composer.account(window) === state.account &&
          composer.context(window, state.native) === state.key && composer.composers(document).includes(state.native);
      }

      function insertTemplate(item) {
        if (!item || !validTemplateSession()) return;
        const before = value();
        const trial = state.templateTrial;
        const replacing = trial?.inserted === before;
        const original = replacing ? trial.original : before;
        const prefix = original.trim() ? original + '\n\n' : '';
        const combined = prefix + item.text;
        if (combined.length > 20000) {
          templateNotice('Шаблон не влезает в черновик. Сократи текст перед вставкой.', true);
          return;
        }
        state.history.stopGrouping();
        record();
        setVisual(combined);
        canvas.focus();
        if (!item.own) {
          const row = prefix ? prefix.split('\n').length : 1;
          const title = canvas.children[row];
          if (title) {
            const range = document.createRange();
            range.selectNodeContents(title);
            state.range = range;
          }
        }
        restoreSelection();
        record();
        state.history.stopGrouping();
        state.templateTrial = { original, inserted:combined };
        templateNotice(item.title + ': другой шаблон заменит этот пример, пока он не отредактирован.');
        say(replacing ? 'Заменил только вставленный шаблон.' : 'Шаблон вставлен в черновик.');
      }

      function showTemplateForm(item = null) {
        if (!validTemplateSession() || !state.account) {
          templateNotice('Сохранение своих шаблонов доступно после входа в Битрикс.', true);
          return;
        }
        if (!item && !value().trim()) {
          templateNotice('Сначала напиши сообщение или вставь готовый шаблон.', true);
          return;
        }
        templateForm.dataset.templateId = item?.id ?? '';
        templateName.value = item?.title ?? '';
        templateCategory.value = item?.category ?? (Object.hasOwn(templateLibrary.categories, templateScope.value) ? templateScope.value : 'team');
        templateUseDraft.checked = false;
        templateUseDraftLabel.hidden = !item;
        templateRemove.hidden = !item;
        templateRemove.textContent = 'Удалить';
        templateRemove.dataset.confirm = '';
        templateForm.hidden = false;
        templateNotice(item ? 'Можно изменить название и группу или взять текст из редактора.' : 'Сохраняется текст из редактора. Сообщение не отправляется.');
        templateName.focus();
      }

      function templateDraftText() {
        const text = value().trim();
        if (!text || text.length > templateLibrary.bodyLimit) throw Error('Для шаблона нужен текст длиной до 12 000 символов.');
        if (/\[disk=\d+\]/i.test(text)) throw Error('Убери отдельные вложения Диска. В шаблоне можно сохранить ссылки на материалы.');
        return core.outgoing(text, knownAttachments(), origin, state.known);
      }

      function closeWork(focus = false) {
        if (workBar.hidden) return;
        workBar.hidden = true;
        workToggle.setAttribute('aria-expanded', 'false');
        workGrid.replaceChildren();
        if (focus) restoreSelection();
      }

      function insertWork(item) {
        if (!item || workBar.hidden || !state?.ready || state.transferring || state.mode !== 'visual') return;
        if (location.href !== state.location || composer.account(window) !== state.account ||
          composer.context(window, state.native) !== state.key || !composer.composers(document).includes(state.native)) {
          closeWork();
          say('Диалог изменился. Откройте редактор снова.', true);
          return;
        }
        const range = restoreSelection();
        state.history.stopGrouping();
        let inserted;
        if (item.url && !range.startContainer.parentElement?.closest('code')) {
          const frag = document.createDocumentFragment();
          frag.append(workLogo(item, true), document.createTextNode(' ' + item.title));
          inserted = insertFragment(frag, range);
        } else {
          inserted = document.execCommand('insertText', false, item.emoji || item.title);
        }
        state.history.stopGrouping();
        if (!inserted) { say('Не удалось вставить эмодзи.', true); return; }
        closeWork();
        say('Эмодзи вставлено в черновик.');
      }

      function mentionToken(id, name) {
        const chip = element('span', { className: 'mention-chip', textContent: name.replace(/\s+/gu, ' ').trim(),
          contentEditable: 'false' });
        chip.dataset.mentionId = String(id);
        return chip;
      }

      function closeMention(focus = false) {
        const picker = mentionPicker;
        if (!picker) return;
        mentionPicker = null;
        mentionToggle.setAttribute('aria-expanded', 'false');
        try { picker.native?.destroy?.(); } catch { /* The portal may have already closed its popup. */ }
        mentionPortal.replaceChildren();
        if (focus && dialog.open) canvas.focus({ preventScroll: true });
      }

      function mentionContext(owner) {
        return state === owner && owner.ready && !owner.transferring && owner.mode === 'visual' &&
          location.href === owner.location && composer.context(window, owner.native) === owner.key &&
          composer.account(window) === owner.account && composer.composers(document).includes(owner.native);
      }

      async function openMention(triggerRange = null, anchorButton = null) {
        if (!state?.ready || state.transferring || state.mode !== 'visual') return;
        if (mentionPicker) { closeMention(true); return; }
        if (!mentionContext(state) || !state.account) { say('Откройте редактор из нужного чата.', true); return; }
        closeWork();
        const picker = { owner: state, range: triggerRange ?? state.range?.cloneRange(), native: null };
        mentionPicker = picker;
        mentionToggle.setAttribute('aria-expanded', 'true');
        const fail = () => {
          if (mentionPicker !== picker) return;
          closeMention(true);
          say('Штатный поиск сотрудников недоступен. Используйте + в поле чата.', true);
        };
        try {
          if (typeof window.BX?.UI?.EntitySelector?.Dialog !== 'function') {
            if (typeof window.BX?.Runtime?.loadExtension !== 'function') { fail(); return; }
            await window.BX.Runtime.loadExtension('ui.entity-selector');
          }
          const Native = window.BX?.UI?.EntitySelector?.Dialog;
          if (mentionPicker !== picker) return;
          if (typeof Native !== 'function' || !mentionContext(picker.owner)) { fail(); return; }
          const reference = anchorButton?.getBoundingClientRect();
          const bounds = reference?.height ? reference : rangeAnchor(triggerRange ?? picker.range);
          const area = center.getBoundingClientRect();
          mentionPortal.replaceChildren(mentionAnchor);
          const viewport = mentionPortal.getBoundingClientRect();
          const x = bounds?.left ?? area.left + 18;
          const y = bounds?.top ?? area.top + 10;
          mentionAnchor.style.left = Math.max(area.left + 4, Math.min(area.right - 4,x)) - viewport.left + 'px';
          mentionAnchor.style.top = Math.max(8,Math.min(innerHeight - 18,y)) - viewport.top + 'px';
          mentionAnchor.style.height = Math.min(34,Math.max(14,bounds?.height ?? 20)) + 'px';
          picker.native = new Native({
            targetNode: mentionAnchor,
            context: 'BETTERBITRIX_EDITOR_MENTION',
            multiple: false,
            enableSearch: true,
            dropdownMode: true,
            entities: [{ id: 'user', options: { intranetUsersOnly: true } }],
            popupOptions: { targetContainer: mentionPortal },
            events: {
              'Item:onSelect': event => {
                if (mentionPicker !== picker) return;
                const item = event.getData()?.item;
                const id = item?.getId?.(), name = item?.getTitle?.();
                if (item?.getEntityId?.() !== 'user' || !core.mentionSource(id, name)) return;
                if (!mentionContext(picker.owner)) {
                  closeMention();
                  say('Диалог изменился. Откройте редактор снова.', true);
                  return;
                }
                closeMention();
                state.range = picker.range;
                const range = restoreSelection();
                if (range.startContainer.parentElement?.closest('code')) {
                  say('Упоминание нельзя вставить внутрь блока кода.', true);
                  return;
                }
                const fragment = document.createDocumentFragment();
                const trailingSpace = document.createTextNode(' ');
                fragment.append(mentionToken(id, name), trailingSpace);
                state.history.stopGrouping();
                range.deleteContents();
                range.insertNode(fragment);
                range.setStartAfter(trailingSpace);
                range.collapse(true);
                const selection = getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                rememberSelection();
                record();
                state.history.stopGrouping();
                say('Упоминание вставлено в черновик.');
              },
              onHide: () => queueMicrotask(() => { if (mentionPicker === picker) closeMention(); }),
              onLoadError: fail
            }
          });
          picker.native.show();
        } catch { fail(); }
      }

      function render(text, editable) {
        const fragment = document.createDocumentFragment();
        if (!text) return fragment;
        for (const line of core.inlineLines(text, origin, state.known)) {
          if (line.gallery) {
            fragment.append(pictureRow(line.gallery, editable));
            continue;
          }
          const attachment = !line.quote && line.parts.length === 1 && !line.parts[0].marks.length &&
            /^\[disk=([1-9]\d{0,14})\]$/i.exec(line.parts[0].text.trim());
          if (attachment) {
            const row = element('div', { className: 'disk-attachment', contentEditable: 'false' });
            row.dataset.diskAttachment = attachment[1];
            row.append(element('span', { textContent: `Вложение Диска №${attachment[1]}` }));
            if (editable) row.append(button('Убрать', 'remove-row'));
            fragment.append(row);
            continue;
          }
          const block = element('div', { className: line.quote ? 'quote' : '' });
          if (line.quote) block.dataset.quote = 'true';
          for (const { text: part, marks } of line.parts) {
            let node = document.createDocumentFragment();
            const content = marks.some(mark => mark.tag === 'code') ? [part] : workEmoji.splitInline(part);
            node.append(...content.map(bit => typeof bit === 'string' ? document.createTextNode(bit) : workLogo(bit, true)));
            for (const { tag, value } of [...marks].reverse()) {
              const wrapper = element(({ b: 'b', i: 'i', u: 'u', s: 's', url: 'a', code: 'code' })[tag] ?? 'span');
              if (tag === 'size') wrapper.style.fontSize = value + 'px';
              if (tag === 'user') {
                node = mentionToken(value, part);
                continue;
              }
              if (tag === 'color') wrapper.style.color = value;
              if (tag === 'url') {
                wrapper.href = core.safeUrl(value, origin);
                wrapper.target = '_blank';
                wrapper.rel = 'noopener noreferrer';
              }
              wrapper.append(node);
              node = wrapper;
            }
            block.append(node);
          }
          if (!block.childNodes.length) block.append(element('br'));
          fragment.append(block);
        }
        return fragment;
      }

      function getSelection() {
        return shadow.getSelection?.() ?? document.getSelection();
      }

      function rememberSelection() {
        const selection = getSelection();
        if (state && selection?.rangeCount && canvas.contains(selection.getRangeAt(0).commonAncestorContainer)) {
          state.range = selection.getRangeAt(0).cloneRange();
        }
      }

      function restoreSelection() {
        canvas.focus();
        const selection = getSelection();
        let range = state.range;
        if (!range || !canvas.contains(range.commonAncestorContainer)) {
          range = document.createRange();
          range.selectNodeContents(canvas);
          range.collapse(false);
        }
        selection.removeAllRanges();
        selection.addRange(range);
        return range;
      }

      function insertFragment(fragment, range = restoreSelection()) {
        const wrapper = element('div');
        wrapper.append(fragment);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        return document.execCommand('insertHTML', false, wrapper.innerHTML);
      }

      function visualValue() {
        const visual = core.visualSource(canvas, origin);
        return visual === state.renderedSource ? state.originalSource : visual;
      }
      function value() {
        return state.editMode === 'source' ? source.value.replace(/\r\n?/g, '\n') : visualValue();
      }
      function setVisual(text) {
        canvas.replaceChildren(render(text, true));
        state.originalSource = text;
        state.renderedSource = core.visualSource(canvas, origin);
        state.range = null;
      }

      const typingEvents = new Set(['insertText', 'deleteContentBackward', 'deleteContentForward']);
      function record(event) {
        if (!state?.ready) return;
        const text = value();
        if (state.handoffId) invalidateHandoff(state, text);
        const range = state.range;
        let cursor = state.editMode === 'source' ? source.selectionStart : null;
        if (state.editMode === 'visual' && range && canvas.contains(range.endContainer)) {
          const location = position(range.endContainer, range.endOffset);
          cursor = { line: location.line, offset: location.offset };
        }
        const group = typingEvents.has(event?.inputType) ? state.editMode + ':' + event.inputType : null;
        state.history.record({ text, cursor }, group);
        delivery.hidden = true;
        update();
      }

      function stepHistory(direction) {
        const entry = state.history.step(direction);
        if (!entry) return;
        if (state.editMode === 'source') {
          source.value = entry.text;
          source.focus();
          const offset = typeof entry.cursor === 'number' ? entry.cursor : source.value.length;
          source.setSelectionRange(offset, offset);
        } else {
          setVisual(entry.text);
          const line = canvas.children[entry.cursor?.line];
          if (line && !line.dataset.images) {
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            let remaining = entry.cursor.offset;
            while (walker.nextNode()) {
              const node = walker.currentNode;
              if (node.length >= remaining) {
                const range = document.createRange();
                range.setStart(node, remaining);
                range.collapse(true);
                state.range = range;
                break;
              }
              remaining -= node.length;
            }
          }
          restoreSelection();
        }
        update();
      }

      function usedFiles(text) {
        return [...new Set([...text.matchAll(/\[\[local-image:([a-f0-9-]{36})\]\]/gi)].map(match => match[1]))]
          .filter(id => state.files.has(id));
      }

      function save() {
        clearTimeout(backupTimer);
        if (!state?.ready) return;
        const current = state;
        const text = value();
        if (current.handoffId || current.acknowledged != null) {
          const sentContent = invalidateHandoff(current, text);
          if (current.acknowledged === sentContent) return;
        }
        current.acknowledged = null;
        const localIds = usedFiles(text);
        const savedState = JSON.stringify([text, current.handoff, current.handoffId, localIds.map(id => {
          const { view, diskId, diskName, uncertain, error, linkRevision } = current.files.get(id);
          return [id, view, diskId, diskName, uncertain, error, linkRevision];
        })]);
        if (savedState === current.savedState) return current.pendingSave;
        current.savedState = savedState;
        if (text === current.base && !current.hasDraft && !current.handoff) return;
        const draft = text === current.base && !current.handoff ? null : {
          text, base: current.base, handoff: current.handoff, handoffId: current.handoffId, updatedAt: Date.now(), known: [...current.known],
          files: localIds.map(id => {
            const { file, view, diskId, diskName, uncertain, error, linkRevision } = current.files.get(id);
            return [id, { file, view, diskId, diskName, uncertain, error, linkRevision }];
          })
        };
        current.hasDraft = Boolean(draft);
        if (draft) memory.set(current.storageKey, draft);
        else memory.delete(current.storageKey);
        if (!current.account) return;
        current.pendingSave = composer.draftStorage(current.storageKey, draft).catch(() => {
          if (state === current) say('Черновик доступен до обновления страницы. Хранилище браузера недоступно.', true);
        });
        return current.pendingSave;
      }
      function update() {
        if (!state?.ready) return;
        clearTimeout(backupTimer);
        backupTimer = setTimeout(save, 250);
        const text = value();
        clearEditor.hidden = state.mode === 'preview';
        clearEditor.disabled = !text || Boolean(state.transferring);
        const images = usedFiles(text);
        const pending = images.filter(id => !state.files.get(id).view);
        const uploading = images.some(id => uploadJobs.has(id));
        diskBar.hidden = !pending.length || (state.mode === 'preview' && !state.diskOptions);
        const configured = state.settings.diskFolderId;
        upload.hidden = !configured && !pending.some(id => state.files.get(id).diskId);
        upload.textContent = uploading ? 'Диск обрабатывает файлы…' : 'Повторить проверку';
        upload.setAttribute('aria-label', upload.textContent);
        diskSettings.textContent = configured ? 'Изменить папку' : 'Указать папку';
        diskSettings.setAttribute('aria-label', diskSettings.textContent);
        diskFolder.textContent = configured ?
          `Папка №${configured}. Изображения загружаются автоматически.` :
          'Выберите папку Диска один раз, чтобы загружать изображения для показа в тексте.';
        upload.disabled = uploading;
        apply.disabled = Boolean(uploading || state.transferring);
        send.hidden = !state.canSend || Boolean(pending.length);
        send.disabled = apply.disabled;
        apply.classList.toggle('primary', send.hidden);
      }

      function knownAttachments() {
        return new Map([...state.files].filter(([, local]) => local.view).map(([id, local]) => [id, local.view]));
      }

      function invalidateHandoff(current, text) {
        const outgoing = core.serializeMedia(text, knownAttachments(), origin, current.known);
        if (current.handoffId && outgoing !== current.handoff) {
          current.handoffId = null;
          sendWatchers.get(current.storageKey)?.();
          sendWatchers.delete(current.storageKey);
        }
        return outgoing;
      }

      function renderPreview(text) {
        const serialized = core.serializeMedia(text, knownAttachments(), origin, state.known);
        preview.replaceChildren(render(serialized, false));
      }

      function mode(name) {
        const text = value();
        state.history.stopGrouping();
        state.mode = name;
        closeTemplatePanel();
        closeMention();
        closeWork();
        canvas.hidden = name !== 'visual';
        closeCommands();
        toolbar.hidden = true;
        quickAvailability(name);
        source.hidden = name !== 'source';
        previewArea.hidden = name !== 'preview';
        paletteBar.hidden = true;
        colorToggle.setAttribute('aria-expanded', 'false');
        delivery.hidden = true;
        settingsPanel.hidden = true;
        settingsToggle.setAttribute('aria-expanded', 'false');
        styleMenu.open = false;
        widths.hidden = name !== 'preview';
        for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.action === name));
        closeUrl();
        if (name === 'preview') {
          renderPreview(text);
          widths.children[0].setAttribute('aria-pressed', String(!preview.hasAttribute('data-narrow')));
          widths.children[1].setAttribute('aria-pressed', String(preview.hasAttribute('data-narrow')));
        } else if (name === 'source') {
          const editable = core.serializeMedia(text, knownAttachments(), origin, state.known);
          if (source.value !== editable) source.value = editable;
          state.editMode = name;
          source.focus();
        } else {
          if (state.editMode === 'source' && text !== visualValue()) setVisual(text);
          state.editMode = name;
          canvas.focus();
        }
        update();
      }

      async function open(native, launch) {
        if (state) return;
        const key = composer.context(window, native);
        const account = composer.account(window);
        const prefix = composer.unboundPrefix(account ?? 'session');
        const storageKey = key ?? prefix + crypto.randomUUID();
        const canSend = Boolean(key && composer.context(window, native, false) === key && composer.sendControl(native));
        const current = state = { key, storageKey, account, native, launch, canSend, files: new Map(), known: new Set(),
          mode: 'visual', editMode: 'visual', location: location.href };
        const baseline = composer.draftText(native);
        handoffNotice.hidden = true;
        let saved;
        const [bound, unbound] = await Promise.allSettled([
          key ? composer.draftStorage(key) : undefined,
          account ? composer.unboundDrafts(account) : []
        ]);
        saved = bound.status === 'fulfilled' ? bound.value : memory.get(key);
        current.storageOff = bound.status === 'rejected' || unbound.status === 'rejected';
        const entries = unbound.status === 'fulfilled' ? unbound.value : [];
        current.unbound = new Map([...entries, ...[...memory].filter(([id]) => id.startsWith(prefix))]);
        if (state !== current) return;
        if (!native.isConnected || composer.account(window) !== account || composer.context(window, native) !== key || !composer.composers(document).includes(native)) {
          state = null;
          return;
        }
        if (saved?.handoff !== undefined && saved.handoff !== null && saved.handoff !== baseline) {
          current.recovery = saved;
          saved = null;
        }
        recover.hidden = !current.recovery;
        current.base = saved?.handoff ?? saved?.base ?? baseline;
        current.handoff = saved?.handoff ?? null;
        current.handoffId = saved?.handoffId ?? null;
        current.hasDraft = Boolean(saved);
        try { current.settings = settings.load(localStorage, account, (saved ?? current.recovery)?.folder, location.origin); }
        catch { current.settings = settings.defaults(account, location.origin); }
        const text = saved?.text ?? baseline;
        loadFiles(current, saved);
        source.value = text;
        setVisual(text);
        current.history = core.editHistory({ text, cursor: null });
        current.ready = true;
        refreshDraftPicker();
        say(current.storageOff ? 'Хранилище браузера недоступно. Черновик живёт до обновления страницы.' :
          current.base !== baseline ? 'В чате есть другая версия черновика. Код можно скопировать во вкладке BBCode.' :
          saved ? 'Черновик восстановлен.' : '');
        dialog.showModal();
        mode('visual');
        void uploadFiles();
      }

      function loadFiles(current, saved) {
        for (const [id, local] of saved?.files ?? []) {
          if (!core.collectImages({ files: [local.file] }).images.length) continue;
          const diskId = disk.validId(local.diskId) ? local.diskId : null;
          const view = core.safeUrl(local.view, origin);
          const error = (!diskId || local.linkRevision === disk.linkRevision) && typeof local.error === 'string' ? local.error : '';
          current.files.set(id, { file: local.file, view, uncertain: !diskId && local.uncertain === true,
            error, diskId, diskName: local.diskName, linkRevision: local.linkRevision, objectUrl: URL.createObjectURL(local.file) });
          if (view) current.known.add(view);
        }
        for (const url of saved?.known ?? []) {
          const normalized = core.safeUrl(url, origin);
          if (normalized) current.known.add(normalized);
        }
      }

      function showSettings() {
        closeUrl();
        paletteBar.hidden = true;
        colorToggle.setAttribute('aria-expanded', 'false');
        folder.value = state.settings.diskFolderId;
        const ready = state.account && composer.account(window) === state.account;
        folder.disabled = saveSetting.disabled = !ready;
        settingsMessage.textContent = ready ? '' : 'Откройте настройки после входа в Битрикс24.';
        settingsMessage.removeAttribute('data-error');
        settingsPanel.hidden = false;
        settingsToggle.setAttribute('aria-expanded', 'true');
        settingsPanel.scrollIntoView({ block: 'nearest' });
        (ready ? folder : settingsPanel.querySelector('[data-action=settings-close]')).focus();
      }

      function closeSettings() {
        settingsPanel.hidden = true;
        settingsToggle.setAttribute('aria-expanded', 'false');
        if (state.mode === 'visual') restoreSelection();
        else settingsToggle.focus();
      }

      function restoreDraft() {
        const draft = state.recovery;
        state.recovery = null;
        recover.hidden = true;
        loadFiles(state, draft);
        state.handoffId = null;
        state.editMode = 'visual';
        setVisual(draft.text);
        mode('visual');
        record();
        say('Черновик восстановлен.');
        void uploadFiles();
      }

      function refreshDraftPicker() {
        const entries = [...(state.unbound ?? [])].filter(([id]) => id !== state.storageKey)
          .sort(([, left], [, right]) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0));
        draftList.replaceChildren();
        for (const [id, draft] of entries) {
          const known = new Set(draft.known);
          let title = 'Изображения';
          for (const line of draft.text.split('\n')) {
            if (core.mediaLine(line, origin, known) || /^\[disk=\d+\]$/i.test(line.trim())) continue;
            const text = core.plainLine(line, origin).trim();
            if (!text) continue;
            title = text.slice(0, 100);
            break;
          }
          const time = draft.updatedAt ? new Date(draft.updatedAt).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '';
          const row = element('li', { className: 'draft-row' });
          row.dataset.id = id;
          const open = button('', 'pick-draft', 'draft-open', time ? `${title} · ${time}` : title);
          open.append(element('span', { textContent: title }));
          if (time) open.append(element('small', { textContent: time }));
          const remove = button('×', 'delete-draft', 'draft-remove', 'Удалить черновик');
          remove.setAttribute('aria-label', `Удалить черновик «${title}»`);
          row.append(open, remove);
          draftList.append(row);
        }
        updateDraftPickerVisibility();
      }

      function updateDraftPickerVisibility() {
        draftPicker.hidden = !draftList.childElementCount;
        if (draftPicker.hidden) draftPicker.open = false;
      }

      async function deleteDraft(id) {
        const current = state;
        if (!current?.unbound?.has(id) || id === current.storageKey || deletingDrafts.has(id) || current.pickingDraft ||
          current.transferring || composer.account(window) !== current.account ||
          !id.startsWith(composer.unboundPrefix(current.account ?? 'session'))) return;
        deletingDrafts.add(id);
        try {
          if (current.account) await composer.draftStorage(id, null);
          memory.delete(id);
          current.unbound.delete(id);
          sendWatchers.get(id)?.();
          sendWatchers.delete(id);
          if (!state?.ready || state.account !== current.account) return;
          state.unbound.delete(id);
          const row = [...draftList.children].find(entry => entry.dataset.id === id);
          const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
          const focused = row?.contains(shadow.activeElement);
          row?.remove();
          updateDraftPickerVisibility();
          if (focused) (neighbor?.firstElementChild ?? apply).focus();
          say('Черновик удалён.');
        } catch {
          if (state === current) say('Не удалось удалить черновик. Повторите попытку.', true);
        } finally { deletingDrafts.delete(id); }
      }

      async function pickDraft(id) {
        const current = state;
        if (!id || !current?.unbound?.has(id) || id === current.storageKey || current.transferring ||
          current.pickingDraft || deletingDrafts.has(id)) return;
        current.pickingDraft = true;
        save();
        const previous = memory.get(current.storageKey);
        if (previous && current.storageKey.startsWith(composer.unboundPrefix(current.account ?? 'session'))) {
          current.unbound.set(current.storageKey, previous);
        }
        let draft = current.unbound.get(id);
        if (current.account) {
          try { draft = await composer.draftStorage(id) ?? draft; } catch { /* Use the in-memory copy. */ }
        }
        current.pickingDraft = false;
        if (state !== current || composer.account(window) !== current.account || composer.context(window, current.native) !== current.key) return;
        for (const local of current.files.values()) URL.revokeObjectURL(local.objectUrl);
        current.files.clear();
        current.known.clear();
        current.storageKey = id;
        current.base = composer.draftText(current.native);
        current.handoff = draft.handoff ?? null;
        current.savedState = null;
        current.hasDraft = true;
        current.recovery = draft;
        current.history = core.editHistory({ text: draft.text, cursor: null });
        draftPicker.open = false;
        restoreDraft();
        refreshDraftPicker();
      }
      function close(applied = false) {
        if (!state) return;
        save();
        for (const local of state.files.values()) URL.revokeObjectURL(local.objectUrl);
        const focus = applied ? state.native : state.launch;
        closeCommands();
        toolbar.hidden = true;
        closeTemplatePanel();
        closeMention();
        closeWork();
        state = null;
        draftPicker.open = false;
        dialog.close();
        if (focus.isConnected) focus.focus();
      }

      function addPictures(row, target = state.addToLine) {
        if (Number.isInteger(target)) {
          const lines = value().split('\n');
          const current = core.mediaLine(lines[target] ?? '', origin, state.known);
          if (!current) return false;
          lines[target] = core.mediaSource([...current, ...row]);
          replaceVisual(lines, target + 1);
          return true;
        }
        const range = restoreSelection();
        const fragment = document.createDocumentFragment();
        fragment.append(pictureRow(row, true));
        appendTypingLine(fragment, range);
        return insertFragment(fragment, range);
      }

      function appendTypingLine(fragment, range) {
        const rest = document.createRange();
        rest.selectNodeContents(canvas);
        rest.setStart(range.endContainer, range.endOffset);
        if (core.visualSource(rest.cloneContents(), origin).trim()) return;
        const line = element('div');
        line.append(element('br'));
        fragment.append(line);
      }
      function addFiles(transfer, target = state.addToLine) {
        const { images, skipped } = core.collectImages(transfer);
        let bytes = [...state.files.values()].reduce((total, local) => total + local.file.size, 0);
        const row = [];
        for (const file of images) {
          if (bytes + file.size > core.fileLimits.maxDraftFilesSize) continue;
          const id = crypto.randomUUID();
          state.files.set(id, { file, objectUrl: URL.createObjectURL(file) });
          bytes += file.size;
          row.push({ id });
        }
        if (row.length && !addPictures(row, target)) {
          for (const { id } of row) {
            URL.revokeObjectURL(state.files.get(id).objectUrl);
            state.files.delete(id);
          }
          say('Не удалось вставить изображение в текущую позицию.', true);
          return;
        }
        closeUrl();
        if (skipped || row.length !== images.length) {
          say('Часть файлов пропущена. Допустимо до 10 МБ на изображение и до 30 МБ на черновик.', true);
        } else if (row.length) say('Изображения добавлены в черновик.');
        update();
        if (row.length) void uploadFiles();
      }

      function closeUrl() {
        urlBar.hidden = true;
        urlBar.dataset.action = '';
        delete urlBar.dataset.id;
        urlField.value = '';
        urlLabel.value = '';
        thumbnails.checked = false;
        if (state) state.addToLine = null;
      }

      function showUrl(action, id, row) {
        rememberSelection();
        urlBar.hidden = false;
        urlBar.dataset.action = action;
        urlLabel.hidden = action !== 'link';
        chooseFiles.hidden = action !== 'media';
        mediaHelp.hidden = action !== 'media';
        thumbnailsLabel.hidden = action !== 'media';
        state.addToLine = row;
        if (action === 'media') {
          const current = Number.isInteger(row) && core.mediaLine(value().split('\n')[row] ?? '', origin, state.known);
          thumbnails.checked = Boolean(current && current.every(image => image.icon));
          updateMediaForm();
        }
        urlField.placeholder = action === 'media' ? 'URL изображений через пробел' : 'https://…';
        if (id) urlBar.dataset.id = id;
        if (action === 'link') {
          const selected = state.range?.startContainer;
          const link = (selected?.nodeType === 1 ? selected : selected?.parentElement)?.closest('a');
          if (link && canvas.contains(link) && !link.closest('[data-images]')) {
            const range = document.createRange();
            range.selectNode(link);
            state.range = range;
            urlField.value = link.getAttribute('href');
            urlLabel.value = link.textContent;
          } else urlLabel.value = state.range?.toString() ?? '';
        }
        urlField.focus();
      }

      function updateMediaForm() {
        chooseFiles.hidden = thumbnails.checked;
        mediaHelp.textContent = thumbnails.checked ? 'Укажите URL изображений для миниатюр размером до 100 px.' :
          'Одна картинка — отдельная строка. Несколько адресов или файлов за раз — галерея.';
      }

      function refreshRows() {
        for (const node of canvas.querySelectorAll('.media-row')) {
          const row = core.mediaLine(node.dataset.images, origin, state.known);
          if (row) node.replaceChildren(...pictureRow(row, true).childNodes);
        }
        if (state.mode === 'preview') renderPreview(value());
      }

      function submitUrl() {
        const action = urlBar.dataset.action;
        const urls = urlField.value.trim().split(/\s+/u).map(url => core.safeUrl(url, origin));
        if (!urls.every(Boolean) || (action !== 'media' && urls.length !== 1)) {
          say('Укажите корректный адрес HTTP(S). Для строки изображений разделяйте адреса пробелами.', true);
          return;
        }
        if (action === 'resolve') {
          const local = state.files.get(urlBar.dataset.id);
          local.view = urls[0];
          state.known.add(urls[0]);
          refreshRows();
        } else if (action === 'link') {
          const link = element('a', { href: urls[0], textContent: urlLabel.value || urls[0], rel: 'noopener noreferrer' });
          if (!insertFragment(link)) { say('Не удалось вставить ссылку.', true); return; }
        } else {
          for (const url of urls) state.known.add(url);
          const row = urls.map(url => thumbnails.checked ? { url, icon: { size: '100' } } : { url });
          if (!addPictures(row)) { say('Не удалось вставить строку изображений.', true); return; }
        }
        closeUrl();
        say();
        update();
      }

      function rowLine(node) {
        const rows = [...canvas.querySelectorAll('[data-images]')];
        const lines = value().split('\n').flatMap((line, index) => core.mediaLine(line, origin, state.known) ? [index] : []);
        return lines[rows.indexOf(node)];
      }

      function focusLine(index) {
        const range = document.createRange();
        range.selectNodeContents(canvas.children[index] ?? canvas);
        range.collapse(false);
        state.range = range;
        restoreSelection();
      }

      function replaceVisual(lines, index) {
        setVisual(lines.join('\n'));
        focusLine(index);
        record();
      }

      function formatSelection(style, value, heading = false) {
        const range = restoreSelection();
        if (range.collapsed && style === 'color') {
          document.execCommand('foreColor', false, value);
          say();
          return;
        }
        if (range.collapsed || !range.toString().trim() || range.cloneContents().querySelector('[data-images]')) {
          say('Выделите текст, чтобы применить форматирование.', true);
          return;
        }
        const span = element(heading ? 'b' : 'span');
        span.style[style] = value;
        const selected = range.cloneContents();
        for (const node of selected.querySelectorAll('[style]')) node.style[style] = '';
        if (style === 'color') for (const node of selected.querySelectorAll('[color]')) node.removeAttribute('color');
        span.append(selected);
        const length = range.toString().length;
        if (!insertFragment(span, range)) { say('Не удалось применить форматирование.', true); return; }
        // Keep the affected text selected so consecutive toolbar actions target it.
        const selection = getSelection();
        const end = selection.getRangeAt(0).cloneRange();
        const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT, {
          acceptNode: node => node.parentElement.closest('[data-images]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
        });
        let remaining = length;
        let previous;
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (end.comparePoint(node, 0) > 0) break;
          previous = node;
        }
        if (previous) {
          const start = end.cloneRange();
          let offset = end.startContainer === previous ? end.startOffset : previous.length;
          walker.currentNode = previous;
          while (offset < remaining && walker.previousNode()) {
            remaining -= offset;
            offset = walker.currentNode.length;
          }
          start.setStart(walker.currentNode, Math.max(0, offset - remaining));
          selection.removeAllRanges();
          selection.addRange(start);
          rememberSelection();
        }
        say();
        update();
      }

      function position(node, offset) {
        const prefix = document.createRange();
        prefix.selectNodeContents(canvas);
        prefix.setEnd(node, offset);
        const fragment = prefix.cloneContents();
        const before = core.visualSource(fragment, origin);
        const last = fragment.lastChild;
        // A caret immediately after an image belongs to the following line.
        const atNewLine = node === canvas && last?.dataset?.images;
        const lines = before.split('\n');
        const display = atNewLine ? '' : lines.at(-1);
        const [{ parts }] = core.inlineLines(display, origin, state.known);
        return { line: lines.length - 1 + (atNewLine ? 1 : 0), offset: parts.reduce((total, part) => total + workEmoji.plainPart(part).length, 0) };
      }

      function lineAction(action) {
        const range = restoreSelection();
        const from = position(range.startContainer, range.startOffset).line;
        const to = position(range.endContainer, range.endOffset).line;
        const text = core.visualSource(canvas, origin);
        if (text.split('\n').slice(from, to + 1).some(line => core.mediaLine(line, origin, state.known))) {
          say('Выберите текстовую строку.', true);
          return;
        }
        if (action === 'separator') {
          const fragment = document.createDocumentFragment();
          const bar = element('div', { textContent: core.separator });
          fragment.append(bar);
          appendTypingLine(fragment, range);
          insertFragment(fragment, range);
        } else {
          setVisual(core.numberedOrQuoted(text, from, to, action));
          const range = document.createRange();
          range.selectNodeContents(canvas.children[from] ?? canvas);
          range.collapse(false);
          state.range = range;
          restoreSelection();
          record();
        }
        say();
        update();
      }

      function lineStyle(style) {
        const range = restoreSelection();
        const first = position(range.startContainer, range.startOffset).line;
        const last = position(range.endContainer, range.endOffset).line;
        const lines = value().split('\n');
        for (let index = first; index <= last && index < lines.length; index++) {
          const line = lines[index];
          if (!line || core.mediaLine(line, origin, state.known)) continue;
          if (style === 'normal') lines[index] = core.plainLine(line, origin);
          else if (style === 'clear-color') lines[index] = line.replace(/\[color=#[\da-f]{6}\]|\[\/color\]/gi, '');
          else if (style === 'code') {
            const text = core.plainLine(line, origin);
            if (!/\[\/code\]/i.test(text)) lines[index] = `[code]${text}[/code]`;
          } else {
            const match = /^(>> ?)?([\s\S]*)$/.exec(line);
            const content = match[2].replace(/\[size=\d+\]|\[\/size\]/gi, '');
            const size = { heading: 24, section: 18, caption: 12 }[style] ?? style;
            const bold = style === 'heading' || style === 'section';
            lines[index] = (match[1] ?? '') + `[size=${size}]${bold ? `[b]${content}[/b]` : content}[/size]`;
          }
        }
        replaceVisual(lines, last);
        if (style === 'normal') document.execCommand('removeFormat');
        say();
      }

      function preset(type, key) {
        const range = restoreSelection();
        const first = position(range.startContainer, range.startOffset).line;
        const last = position(range.endContainer, range.endOffset).line;
        const lines = value().split('\n');
        let start = Math.min(first, lines.length - 1);
        let remove = Number(!lines[start]);
        let body;
        if (type === 'callout' && /^>>/.test(lines[start])) {
          while (start > 0 && /^>>/.test(lines[start - 1])) start--;
          let end = start;
          while (end < lines.length && /^>>/.test(lines[end])) end++;
          const previous = lines.slice(start, end).map(line => line.replace(/^>> ?/, ''));
          const title = core.plainLine(previous[0], origin).replace(/^[ⓘ⚠✕]\uFE0F?\s*/u, '');
          if (Object.values(core.callouts).some(item => title === item.title.toUpperCase())) previous.shift();
          body = previous.join('\n') || undefined;
          remove = end - start;
        } else if (type === 'callout' && !range.collapsed &&
          !lines.slice(start, last + 1).some(line => core.mediaLine(line, origin, state.known))) {
          remove = last - start + 1;
          body = lines.slice(start, last + 1).join('\n');
        } else if (lines[start]) start++;
        const presetSource = type === 'callout' ? core.calloutSource(key, body) :
          type === 'example' ? examples[key].text : core.templateSource(key);
        const block = presetSource.split('\n');
        lines.splice(start, remove, ...block, '');
        replaceVisual(lines, start + (type === 'callout' ? 1 : 0));
        const selectText = document.createRange();
        selectText.selectNodeContents(canvas.children[start + (type === 'callout' ? 1 : 0)] ?? canvas);
        state.range = selectText;
        restoreSelection();
        say();
      }

      function nextParagraph(event) {
        if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing) return;
        const selection = getSelection();
        if (!selection?.rangeCount || !selection.isCollapsed || !canvas.contains(selection.anchorNode)) return;
        const { line: index, offset } = position(selection.anchorNode, selection.anchorOffset);
        const lines = value().split('\n');
        const raw = lines[index];
        if (!raw || core.mediaLine(raw, origin, state.known)) return;
        const [row] = core.inlineLines(raw, origin);
        const display = row.parts.map(workEmoji.plainPart).join('');
        if (offset < display.length) return;
        const list = /^( *)([•□✓]|\d+\.) +/.exec(display);
        if (!row.quote && !list && !row.parts.some(part => part.marks.length)) return;
        event.preventDefault();
        if ((row.quote && !display.trim()) || (list && !display.slice(list[0].length).trim())) {
          lines[index] = '';
          replaceVisual(lines, index);
          return;
        }
        const next = row.quote ? '>> ' : list ? list[1] +
          (/\d/.test(list[2]) ? (parseInt(list[2], 10) + 1) + '. ' : (list[2] === '✓' ? '□' : list[2]) + ' ') : '';
        lines.splice(index + 1, 0, next);
        replaceVisual(lines, index + 1);
      }

      function chooseColor(color) {
        picker.value = color.toLowerCase();
        hex.value = color.toUpperCase();
        formatSelection('color', color);
      }

      function uploadState(owner, id) {
        return state?.ready && state.storageKey === owner.storageKey && state.account === owner.account && state.files.has(id) ? state : null;
      }

      function saveFileResult(owner, id, local, changes) {
        Object.assign(local, changes);
        const active = uploadState(owner, id);
        if (active) {
          Object.assign(active.files.get(id), changes);
          if (changes.view) active.known.add(changes.view);
          return save();
        }
        const patch = draft => {
          const saved = draft.files?.find(([fileId]) => fileId === id);
          if (!saved) return undefined;
          Object.assign(saved[1], changes);
          return draft;
        };
        const cached = memory.get(owner.storageKey);
        if (cached) patch(cached);
        return composer.changeDraft(owner.storageKey, patch).catch(() => {});
      }

      async function uploadFiles(retry = false) {
        const current = state;
        if (!current?.ready || !current.account || composer.account(window) !== current.account || !current.native.isConnected ||
          composer.context(window, current.native) !== current.key || location.href !== current.location) return;
        const folderId = current.settings.diskFolderId;
        const ids = usedFiles(value());
        if (ids.some(id => uploadJobs.has(id))) return;
        if (retry) {
          for (const id of ids) {
            const local = current.files.get(id);
            local.error = '';
            local.uncertain = false;
          }
        }
        const id = ids.find(id => {
          const local = current.files.get(id);
          return !local.view && !local.error && !local.uncertain && (local.diskId || settings.validFolder(folderId));
        });
        if (!id) return;
        const owner = { storageKey: current.storageKey, account: current.account };
        const local = current.files.get(id);
        const call = (method, params) => {
          if (composer.account(window) !== owner.account) throw Error('Аккаунт портала изменился.');
          return disk.sessionRest(window, method, params);
        };
        uploadJobs.set(id, owner);
        refreshRows();
        update();
        say(local.diskId ? 'Получаем ссылку изображения с Диска…' : 'Загружаем изображение на Диск…');
        let failure;
        try {
          let uploaded = { name: local.diskName };
          if (!local.diskId) {
            uploaded = await disk.upload(local.file, folderId, {
              origin, call, fetch: window.fetch.bind(window),
              async beforePost() {
                if (composer.account(window) !== owner.account) throw Error('Аккаунт изменился до загрузки.');
                await saveFileResult(owner, id, local, { uncertain: true });
                if (composer.account(window) !== owner.account) throw Error('Аккаунт изменился до загрузки.');
              }
            });
            await saveFileResult(owner, id, local, { diskId: uploaded.id, diskName: uploaded.name, uncertain: false });
          }
          const view = await disk.resolveView(local.diskId, {
            origin, uploaded, localName: local.file.name, call,
            loadImage: url => composer.account(window) === owner.account && disk.probeImage(window, url)
          });
          if (composer.account(window) !== owner.account) throw Error('Аккаунт портала изменился.');
          if (uploadState(owner, id)?.files.get(id)?.view || local.view) return;
          if (!view) throw Error(`Файл №${local.diskId} на Диске. Адрес не открылся как изображение. Укажите адрес картинки или вставьте вложение Диска.`);
          await saveFileResult(owner, id, local, { view, error: '', linkRevision: disk.linkRevision });
        } catch (error) {
          failure = error.message;
          await saveFileResult(owner, id, local, { error: failure, uncertain: error.uncertain === true, linkRevision: disk.linkRevision });
        } finally {
          uploadJobs.delete(id);
          const active = uploadState(owner, id);
          if (active) {
            if (!failure && active.editMode === 'source') {
              const next = core.serializeMedia(source.value, knownAttachments(), origin, active.known);
              if (next !== source.value) source.value = next;
              save();
            }
            refreshRows();
            update();
            if (failure) say(failure, true);
            else {
              delivery.hidden = true;
              say('Ссылка Диска добавлена в сообщение.');
            }
          }
          void uploadFiles();
        }
      }

      function trackHandoff(current, text) {
        if (!current.key || !text.trim()) return;
        const id = crypto.randomUUID();
        current.handoffId = id;
        const key = current.storageKey;
        sendWatchers.get(key)?.();
        sendWatchers.delete(key);
        const stop = composer.watchSend(window, { key: current.key, account: current.account, text, notBefore: Date.now() - 5000 }, async () => {
          sendWatchers.delete(key);
          if (state?.storageKey === key && (state.handoffId !== id || invalidateHandoff(state, value()) !== text)) return;
          await current.pendingSave;
          const stored = memory.get(key);
          if (stored?.handoffId === id) memory.delete(key);
          const cleared = await composer.changeDraft(key, draft => draft.handoffId === id ? null : undefined).catch(() => false);
          if (cleared && state?.storageKey === key && state.handoffId === id && invalidateHandoff(state, value()) === text) {
            state.acknowledged = text;
            state.handoffId = null;
            state.handoff = null;
            state.hasDraft = false;
            state.unbound.delete(key);
            refreshDraftPicker();
          }
        });
        if (stop) sendWatchers.set(key, stop);
      }

      function notice(text) {
        handoffNotice.textContent = text;
        handoffNotice.hidden = false;
        setTimeout(() => { if (handoffNotice.textContent === text) handoffNotice.hidden = true; }, 12000);
      }

      function showDelivery(pending) {
        const png = pending.length === 1 && pending[0].file.type.toLowerCase() === 'image/png' && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write;
        deliveryNote.textContent = 'Для отправки файла используйте штатное вложение. Для показа прямо в тексте загрузите изображение на Диск.';
        const text = core.serializeMedia(value(), knownAttachments(), origin, state.known, true);
        confirmDelivery.disabled = !text.trim() && Boolean(png);
        nativeImage.hidden = !png;
        deliveryDownloads.replaceChildren(...pending.map(item => element('a', { textContent: item.file.name, href: item.objectUrl, download: item.file.name })));
        delivery.hidden = false;
        (nativeImage.hidden ? confirmDelivery : nativeImage).focus();
        say('Загрузите изображения или выберите способ переноса.');
      }

      async function transfer(confirm = false, attach = false, sendNow = false) {
        const current = state;
        if (current.transferring) return;
        if (usedFiles(value()).some(id => uploadJobs.has(id))) {
          say('Диск ещё готовит ссылки. Можно закрыть редактор и вернуться к черновику.');
          return;
        }
        let primaryNotice = 'Черновик перенесён. Отправьте его штатной кнопкой Битрикс24.';
        try {
          const pending = usedFiles(value()).map(id => current.files.get(id)).filter(local => !local.view);
          if (!confirm && pending.length) {
            showDelivery(pending);
            return;
          }
          const text = core.outgoing(value(), knownAttachments(), origin, state.known, confirm);
          if (!text.trim() && (sendNow || (!current.base && !attach && !pending.length))) throw Error('Введите текст или добавьте изображение.');
          current.transferring = true;
          update();
          if (composer.account(window) !== current.account || location.href !== current.location) throw Error('Диалог изменился. Откройте редактор из нужного чата.');
          composer.verifyHandoff(window, current.native, current.key, current.base, text);
          if (attach) {
            const [image] = pending;
            try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.file })]); }
            catch { throw Error('Браузер не записал изображение в буфер. Скачайте оригинал и добавьте его скрепкой в чате.'); }
            if (state !== current) return;
            primaryNotice = 'Изображение в буфере. Нажмите Ctrl+V в поле чата и проверьте подпись в окне вложения.';
          } else if (pending.length) primaryNotice = 'Добавьте скачанные оригиналы через скрепку в чате. Они сохранены в редакторе.';
          if (composer.account(window) !== current.account || location.href !== current.location) throw Error('Диалог изменился. Откройте редактор из нужного чата.');
          // A modal makes the native composer inert until it closes.
          dialog.close();
          try { composer.handoff(window, current.native, current.key, current.base, text); }
          catch (error) { dialog.showModal(); throw error; }
          current.handoff = text;
          if (!pending.length) trackHandoff(current, text);
          close(true);
          if (sendNow && current.canSend) {
            // Let the native composer apply its input update before resolving the send control again.
            await new Promise(resolve => setTimeout(resolve, 0));
            if (state) return;
            if (location.href !== current.location || composer.context(window, current.native, false) !== current.key ||
              !composer.composers(document).includes(current.native)) {
              notice('Диалог изменился. Черновик остался в редакторе.');
              return;
            }
            const control = composer.sendControl(current.native);
            if (control && !control.closest(':disabled, [disabled], [aria-disabled="true"], [inert]') &&
              composer.draftText(current.native) === text) {
              control.click();
              return;
            }
          }
          notice(primaryNotice);
        } catch (error) { if (state === current) say(error.message, true); }
        finally {
          current.transferring = false;
          if (state === current) update();
        }
      }

      const commands = new Set(styles.map(([, action]) => action));
      dialog.addEventListener('click', event => {
        if (event.composedPath().includes(mentionPortal)) return;
        if (!styleMenu.contains(event.target)) styleMenu.open = false;
        if (!commandPanel.contains(event.target) && !commandsToggle.contains(event.target)) closeCommands();
        if (!draftPicker.contains(event.target)) draftPicker.open = false;
        if (!workBar.contains(event.target) && !workToggle.contains(event.target)) closeWork();
        const control = event.target.closest('button[data-action]');
        if (!control || !state?.ready) return;
        const action = control.dataset.action;
        if (commands.has(action)) {
          restoreSelection();
          document.execCommand(action);
          return;
        }
        switch (action) {
          case 'undo': case 'redo': stepHistory(action === 'undo' ? -1 : 1); break;
          case 'clear-editor':
            if (state.mode === 'preview' || state.transferring || !value()) break;
            state.history.stopGrouping();
            record();
            closeUrl();
            if (state.editMode === 'source') {
              source.value = '';
              source.focus();
            } else {
              setVisual('');
              restoreSelection();
            }
            record();
            say('Поле очищено. Можно отменить через Ctrl+Z.');
            break;
          case 'settings': showSettings(); break;
          case 'settings-close': closeSettings(); break;
          case 'style': {
            const choice = control.dataset.style;
            styleMenu.open = false;
            if (/^\d+$/.test(choice) && state.range && !state.range.collapsed) formatSelection('fontSize', choice + 'px');
            else lineStyle(choice);
            break;
          }
          case 'close':
            if (state.transferring) say('Дождитесь переноса текста.');
            else close();
            break;
          case 'visual': case 'source': case 'preview': mode(action); break;
          case 'wide': case 'narrow': preview.toggleAttribute('data-narrow', action === 'narrow'); mode('preview'); break;
          case 'quote': case 'bullet': case 'number': case 'separator': lineAction(action); break;
          case 'link': case 'media': showUrl(action); break;
          case 'quick-tool': {
            const tool = control.dataset.quick;
            if (state.transferring) break;
            if (['bullet','number','separator'].includes(tool)) lineAction(tool);
            else if (tool === 'mention') void openMention(null, control);
            else {
              const target = [...toolbar.querySelectorAll('button'), ...commandControls.querySelectorAll('button')]
                .find(node=>node.dataset.action===tool);
              target?.click();
            }
            refreshQuickFormatting();
            break;
          }
          case 'editor-commands': openCommands(null, control); break;
          case 'run-command': runCommand(control.dataset.command); break;
          case 'template-library':
            if (!templatePanel.hidden) { closeTemplatePanel(true); break; }
            if (!validTemplateSession()) break;
            closeMention();
            closeWork();
            closeUrl();
            paletteBar.hidden = true;
            colorToggle.setAttribute('aria-expanded', 'false');
            templateQuery.value = '';
            templateScope.value = '';
            templateSave.disabled = !state.account;
            templatePanel.hidden = false;
            dialog.setAttribute('data-library-open', '');
            templateToggle.setAttribute('aria-expanded', 'true');
            templateNotice('Выбери пример. Перед отправкой проверь время, ссылки и контакты.');
            renderTemplates();
            templateQuery.focus({ preventScroll:true });
            break;
          case 'template-close': closeTemplatePanel(true); break;
          case 'template-insert': insertTemplate(templateEntry(control.dataset.templateId)); break;
          case 'template-create': showTemplateForm(); break;
          case 'template-edit': {
            const item = templateEntry(control.dataset.templateId);
            if (item?.own) showTemplateForm(item);
            break;
          }
          case 'template-cancel':
            templateForm.hidden = true;
            templateNotice('');
            templateQuery.focus();
            break;
          case 'template-remove':
            if (!validTemplateSession() || !templateForm.dataset.templateId) break;
            if (!templateRemove.dataset.confirm) {
              templateRemove.dataset.confirm = 'true';
              templateRemove.textContent = 'Подтвердить удаление';
              break;
            }
            try {
              templateLibrary.remove(window.localStorage, state.account, templateForm.dataset.templateId);
              templateForm.hidden = true;
              templateNotice('Шаблон удалён. Черновик не изменился.');
              renderTemplates();
              templateQuery.focus();
            } catch { templateNotice('Не удалось удалить свой шаблон.', true); }
            break;
          case 'mention': void openMention(); break;
          case 'work-emoji':
            if (!workBar.hidden) { closeWork(); break; }
            if (state.transferring || state.mode !== 'visual') break;
            closeUrl();
            paletteBar.hidden = true;
            colorToggle.setAttribute('aria-expanded', 'false');
            workFilter.value = '';
            renderWorkChoices();
            workBar.hidden = false;
            workToggle.setAttribute('aria-expanded', 'true');
            workFilter.focus({ preventScroll: true });
            break;
          case 'insert-work-emoji':
            insertWork(workEmoji.items.find(item => item.id === control.dataset.emoji));
            break;
          case 'resolve': showUrl(action, control.dataset.id); break;
          case 'disk-attachment': {
            const id = control.dataset.id;
            const file = state.files.get(id);
            const index = rowLine(control.closest('[data-images]'));
            const lines = value().split('\n');
            const row = core.mediaLine(lines[index] ?? '', origin, state.known);
            if (!file?.diskId || !row?.some(image => image.id === id)) break;
            const remaining = row.filter(image => image.id !== id);
            lines.splice(index, 1, ...(remaining.length ? [core.mediaSource(remaining)] : []));
            if (!lines.includes(`[disk=${file.diskId}]`)) lines.unshift(`[disk=${file.diskId}]`);
            replaceVisual(lines, index + 1);
            say('Битрикс24 покажет вложение Диска над текстом.');
            break;
          }
          case 'append-row': showUrl('media', null, rowLine(control.closest('[data-images]'))); break;
          case 'url-cancel': closeUrl(); restoreSelection(); break;
          case 'files': files.click(); break;
          case 'upload': {
            const uncertain = usedFiles(value()).some(id => state.files.get(id).uncertain && !uploadJobs.has(id));
            if (!uncertain || window.confirm('Диск не подтвердил прошлую загрузку. Проверьте папку, чтобы не создать дубликат. Повторить?')) {
              void uploadFiles(true);
            }
            break;
          }
          case 'apply': void transfer(); break;
          case 'send': if (!send.hidden) void transfer(false, false, true); break;
          case 'pick-draft': void pickDraft(control.closest('.draft-row').dataset.id); break;
          case 'delete-draft': void deleteDraft(control.closest('.draft-row').dataset.id); break;
          case 'confirm-text': void transfer(true); break;
          case 'native-image': void transfer(true, true); break;
          case 'disk-options':
            state.diskOptions = true;
            if (diskBar.hidden) {
              say('Для уже загруженных файлов укажите ссылку просмотра рядом с изображением.');
              mode('visual');
            } else {
              diskBar.scrollIntoView({ block: 'nearest' });
              (upload.hidden ? diskSettings : upload).focus();
            }
            break;
          case 'recover': restoreDraft(); break;
          case 'palette':
            paletteBar.hidden = !paletteBar.hidden;
            colorToggle.setAttribute('aria-expanded', String(!paletteBar.hidden));
            break;
          case 'swatch': chooseColor(control.dataset.color); break;
          case 'clear-color': lineStyle(action); break;
          case 'color':
            if (/^#[\da-f]{6}$/i.test(hex.value)) chooseColor(hex.value);
            else say('Введите цвет в формате #RRGGBB.', true);
            break;
          case 'split-row': case 'caption-row': case 'remove-image': {
            const index = rowLine(control.closest('[data-images]'));
            const lines = value().split('\n');
            const row = core.mediaLine(lines[index] ?? '', origin, state.known);
            if (!row) break;
            if (action === 'remove-image') {
              row.splice(Number(control.closest('figure').dataset.position), 1);
              lines[index] = core.mediaSource(row);
              replaceVisual(lines, index + 1);
            } else if (action === 'split-row') {
              lines.splice(index, 1, ...row.map(image => core.mediaSource([image])));
              replaceVisual(lines, index + row.length);
            } else {
              lines.splice(index + 1, 0, '[size=12]Подпись[/size]');
              replaceVisual(lines, index + 1);
              const range = document.createRange();
              range.selectNodeContents(canvas.children[index + 1]);
              state.range = range;
              restoreSelection();
            }
            break;
          }
          case 'remove-row': {
            const row = control.closest('[data-images], [data-disk-attachment]');
            const range = document.createRange();
            range.selectNode(row);
            state.range = range;
            restoreSelection();
            document.execCommand('delete');
            update();
            break;
          }
        }
      });
      quickBar.addEventListener('focusin', event => {
        if (quickFocusable().includes(event.target)) quickFocusAt(event.target);
      });
      quickBar.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey ||
            (event.target.matches('select') && ['Home','End'].includes(event.key))) return;
        const controls = quickFocusable();
        const index = controls.indexOf(event.target);
        if (index < 0) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 :
          (index + (event.key === 'ArrowRight' ? 1 : -1) + controls.length) % controls.length;
        quickFocusAt(controls[next], true);
      });
      quickBar.addEventListener('mousedown', event => {
        if (event.target.closest('button')) event.preventDefault();
      });
      quickStyle.addEventListener('change', () => {
        const style = quickStyle.value;
        quickStyle.value = '';
        if (style && state?.ready && state.mode === 'visual' && !state.transferring) lineStyle(style);
      });
      quickSize.addEventListener('change', () => {
        const size = quickSize.value;
        quickSize.value = '';
        if (!size || !state?.ready || state.mode !== 'visual' || state.transferring) return;
        if (state.range && !state.range.collapsed) formatSelection('fontSize', size + 'px');
        else lineStyle(size);
      });
      toolbar.addEventListener('mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });
      dialog.addEventListener('pointerdown', rememberSelection);
      templateQuery.addEventListener('input', renderTemplates);
      templateScope.addEventListener('change', () => {
        templateForm.hidden = true;
        templateNotice('');
        renderTemplates();
      });
      templateForm.addEventListener('submit', event => {
        event.preventDefault();
        if (!validTemplateSession()) {
          templateNotice('Диалог изменился. Открой редактор снова.', true);
          return;
        }
        const id = templateForm.dataset.templateId || null;
        try {
          const text = !id || templateUseDraft.checked ? templateDraftText() : undefined;
          templateLibrary.save(window.localStorage, state.account, {
            id, title:templateName.value, category:templateCategory.value, text
          });
          templateForm.hidden = true;
          templateScope.value = 'own';
          templateQuery.value = '';
          templateNotice('Шаблон сохранён в «Мои» в этом браузере.');
          renderTemplates();
          templateQuery.focus();
        } catch (error) { templateNotice(error.message || 'Не удалось сохранить шаблон.', true); }
      });
      templatePanel.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        closeTemplatePanel(true);
      });
      workFilter.addEventListener('input', renderWorkChoices);
      workBar.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeWork(true);
        }
      });
      document.addEventListener('selectionchange', () => { rememberSelection(); refreshQuickFormatting(); syncSelectionToolbar(); });
      center.addEventListener('scroll', () => { syncSelectionToolbar(); positionCommands(); }, { passive:true });
      quickBar.addEventListener('scroll', positionCommands, { passive:true });
      canvas.addEventListener('focus', syncSelectionToolbar);
      canvas.addEventListener('blur', syncSelectionToolbar);
      window.addEventListener('resize', () => { syncSelectionToolbar(); positionCommands(); });
      commandQuery.addEventListener('input', () => { activeCommand = 0; renderCommands(); commandList.scrollTop = 0; positionCommands(); });
      commandPanel.addEventListener('keydown', event => {
        const items = [...commandList.querySelectorAll('[data-command]')];
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeCommands(true);
        } else if (['ArrowDown','ArrowUp'].includes(event.key) && items.length) {
          event.preventDefault();
          activeCommand = (activeCommand + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items.forEach((item, index) => item.setAttribute('aria-current', String(index === activeCommand)));
          items[activeCommand].scrollIntoView({ block:'nearest' });
        } else if (event.key === 'Enter' && event.target === commandQuery && items[activeCommand]) {
          event.preventDefault();
          runCommand(items[activeCommand].dataset.command);
        }
      });
      dialog.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'p' &&
            state?.mode !== 'preview' && !event.composedPath().includes(mentionPortal)) {
          event.preventDefault();
          openCommands();
        }
      });
      for (const type of ['keydown', 'keyup', 'input', 'paste', 'drop']) {
        dialog.addEventListener(type, event => {
          if (!event.composedPath().includes(mentionPortal)) event.stopPropagation();
        });
      }
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (!commandPanel.hidden) {
          closeCommands(true);
        } else if (mentionPicker) {
          closeMention(true);
        } else if (!templatePanel.hidden) {
          closeTemplatePanel(true);
        } else if (!workBar.hidden) {
          closeWork(true);
        } else if (draftPicker.open) {
          draftPicker.open = false;
          draftSummary.focus();
        } else if (state.transferring) say('Дождитесь переноса текста.');
        else close();
      });
      styleMenu.addEventListener('keydown', event => {
        if (event.key === 'Escape' && styleMenu.open) {
          event.preventDefault();
          event.stopPropagation();
          styleMenu.open = false;
          styleSummary.focus();
        }
      });
      settingsForm.addEventListener('submit', event => {
        event.preventDefault();
        if (state.account !== composer.account(window)) {
          settingsMessage.textContent = 'Аккаунт изменился. Откройте редактор снова.';
          settingsMessage.setAttribute('data-error', '');
          return;
        }
        const id = folder.value.trim();
        try {
          if (id && !settings.validFolder(id)) throw Error('Введите положительный числовой ID папки.');
          state.settings = settings.write(localStorage, state.account, { diskFolderId: id });
        } catch (error) {
          settingsMessage.textContent = error.name === 'Error' ? error.message : 'Браузер не смог сохранить настройки.';
          settingsMessage.setAttribute('data-error', '');
          return;
        }
        closeSettings();
        say(id ? `Папка №${id} сохранена для этого аккаунта.` : 'Настройка папки очищена.');
        update();
        if (id) void uploadFiles();
      });
      accent.addEventListener('change', () => {
        if (!accent.value) return;
        if (validTemplateSession()) {
          state.templateTrial = null;
          preset(...accent.value.split(':'));
        }
        accent.value = '';
      });
      picker.addEventListener('change', () => chooseColor(picker.value));
      thumbnails.addEventListener('change', updateMediaForm);
      urlBar.addEventListener('submit', event => { event.preventDefault(); submitUrl(); });
      files.addEventListener('change', () => { addFiles(files); files.value = ''; });
      canvas.addEventListener('input', event => {
        rememberSelection();
        record(event);
        if (!['+','/'].includes(event.data) || event.isComposing || event.inputType !== 'insertText') return;
        const caret = state?.range;
        const node = caret?.startContainer, offset = caret?.startOffset;
        if (!caret?.collapsed || node?.nodeType !== 3 || offset < 1 ||
            node.data[offset - 1] !== event.data || (offset > 1 && !/\s/u.test(node.data[offset - 2])) ||
            node.parentElement?.closest('code')) return;
        const trigger = caret.cloneRange();
        trigger.setStart(node, offset - 1);
        if (event.data === '/') openCommands(trigger);
        else void openMention(trigger);
      });
      canvas.addEventListener('keydown', event => {
        nextParagraph(event);
        if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.shiftKey) return;
        const command = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
        if (!command) return;
        event.preventDefault();
        document.execCommand(command);
      });
      source.addEventListener('input', record);
      source.addEventListener('paste', event => {
        const text = event.clipboardData?.getData('text/plain');
        if (!text) return;
        const imported = core.importSource(text, origin);
        if (imported === text) return;
        event.preventDefault();
        source.setRangeText(imported, source.selectionStart, source.selectionEnd, 'end');
        record();
      });
      for (const editor of [canvas, source]) {
        editor.addEventListener('keydown', event => {
          if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
          const key = event.key.toLowerCase();
          if (key !== 'z' && key !== 'y') return;
          event.preventDefault();
          stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
        });
        editor.addEventListener('beforeinput', event => {
          if (!['historyUndo', 'historyRedo'].includes(event.inputType)) return;
          if (event.cancelable) {
            event.preventDefault();
            stepHistory(event.inputType === 'historyUndo' ? -1 : 1);
          }
        });
      }
      window.addEventListener('storage', event => {
        if (!state?.ready || !state.account || event.key !== settings.key(state.account)) return;
        try { state.settings = settings.read(localStorage, state.account) ?? settings.defaults(state.account, location.origin); }
        catch { return; }
        update();
        void uploadFiles();
      });
      function showImageError(event) {
        if (!event.target.matches?.('img')) return;
        event.target.hidden = true;
        event.target.closest('figure')?.querySelector('.broken')?.removeAttribute('hidden');
      }
      function applyCover(event) {
        const image = event.target;
        const row = image.closest?.('.media-row');
        if (!image.matches?.('img') || !row?.querySelector('.media-list.single') ||
          image.naturalWidth < 2.2 * image.naturalHeight || !image.naturalHeight) return;
        row.classList.add('is-cover');
        const label = row.querySelector('.media-layout');
        if (label) label.textContent = 'Широкая обложка';
      }
      canvas.addEventListener('load', applyCover, true);
      preview.addEventListener('load', applyCover, true);
      canvas.addEventListener('error', showImageError, true);
      preview.addEventListener('error', showImageError, true);
      canvas.addEventListener('click', event => {
        if (event.target.closest('a') && !event.target.closest('[data-images]')) event.preventDefault();
      });
      // The GIF picker passes a direct media URL, not a synthetic clipboard paste.
      canvas.addEventListener('betterbitrix:insert-gif', event => {
        if (!state || !dialog.open || canvas.hidden || typeof event.detail !== 'string') return;
        const url = core.safeUrl(event.detail, origin);
        if (!url) return;
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.port || !/.gif$/i.test(parsed.pathname) ||
            !/^(?:static[12]?.klipy.com|(?:mediad*|i).giphy.com)$/i.test(parsed.hostname)) return;
        rememberSelection();
        if (addPictures([{ url }], null)) event.preventDefault();
      });
      canvas.addEventListener('paste', event => {
        event.preventDefault();
        const transfer = event.clipboardData;
        const media = core.collectImages(transfer);
        if (media.images.length || media.skipped) { addFiles(transfer); return; }
        const text = transfer?.getData('text/plain')?.replace(/\r\n?/g, '\n');
        if (!text) return;
        rememberSelection();
        if (core.mediaLine(text, origin, state.known) && !text.includes('\n')) {
          addPictures(core.mediaLine(text, origin, state.known));
        } else document.execCommand('insertText', false, text);
      });
      const imageDrag = 'application/x-betterbitrix-image';
      const droppable = event => [...(event.dataTransfer?.types ?? [])].some(type => ['Files', 'text/uri-list', 'text/plain', imageDrag].includes(type));
      canvas.addEventListener('dragstart', event => {
        const figure = event.target.closest('figure[data-position]');
        if (!figure || !event.dataTransfer) return;
        const row = figure.closest('[data-images]');
        state.drag = { line: rowLine(row), index: Number(figure.dataset.position) };
        event.dataTransfer.setData(imageDrag, '1');
        event.dataTransfer.effectAllowed = 'move';
      });
      canvas.addEventListener('dragend', () => { if (state) state.drag = null; });
      canvas.addEventListener('dragover', event => { if (droppable(event)) event.preventDefault(); });
      canvas.addEventListener('drop', event => {
        event.preventDefault();
        if (!droppable(event)) return;
        const target = event.target.closest('.media-row');
        const index = target ? rowLine(target) : null;
        const join = Boolean(target && event.target.closest('.media-list'));
        const at = document.caretPositionFromPoint?.(event.clientX, event.clientY, { shadowRoots: [shadow] });
        if (at && canvas.contains(at.offsetNode) && !at.offsetNode.parentElement?.closest('[data-images]')) {
          const range = document.createRange();
          range.setStart(at.offsetNode, at.offset);
          range.collapse(true);
          state.range = range;
        }
        if (event.dataTransfer.getData(imageDrag) && state.drag) {
          const { line: from, index: oldIndex } = state.drag;
          const lines = value().split('\n');
          const fromRow = core.mediaLine(lines[from] ?? '', origin, state.known);
          if (!fromRow?.[oldIndex]) return;
          const to = index ?? (state.range && canvas.contains(state.range.startContainer) ?
            position(state.range.startContainer, state.range.startOffset).line : lines.length);
          const [image] = fromRow.splice(oldIndex, 1);
          const atFigure = event.target.closest('figure[data-position]');
          let destination = atFigure ? Number(atFigure.dataset.position) +
            Number(event.clientX >= atFigure.getBoundingClientRect().left + atFigure.getBoundingClientRect().width / 2) : Infinity;
          if (from === to && join && destination > oldIndex) destination--;
          lines[from] = fromRow.length ? core.mediaSource(fromRow) : null;
          if (join) {
            const row = to === from ? fromRow : core.mediaLine(lines[to] ?? '', origin, state.known);
            row.splice(destination, 0, image);
            lines[to] = core.mediaSource(row);
          } else lines.splice(Math.min(to + 1, lines.length), 0, core.mediaSource([image]));
          state.drag = null;
          replaceVisual(lines.filter(line => line !== null), Math.min(to + 1, lines.length));
          return;
        }
        if (target && !join) {
          const range = document.createRange();
          range.setStartAfter(target);
          range.collapse(true);
          state.range = range;
        }
        const media = core.collectImages(event.dataTransfer);
        if (media.images.length || media.skipped) { addFiles(event.dataTransfer, join ? index : null); return; }
        const text = event.dataTransfer.getData('text/uri-list').split(/\r?\n/).filter(line => !line.startsWith('#')).join(' ').trim() ||
          event.dataTransfer.getData('text/plain');
        if (!text) return;
        const row = core.mediaLine(text, origin, state.known);
        if (row) addPictures(row, join ? index : null);
        else { restoreSelection(); document.execCommand('insertText', false, text); }
      });

      const launchScope = '.bx-im-textarea__container, .bx-im-chat-textarea__container';
      const launchRow = '.bx-im-textarea__bottom';

      function createLauncher(native, inline) {
        const mount = attachShadow();
        mount.host.dataset.betterbitrixEditor = 'launch';
        if (inline) mount.host.dataset.betterbitrixInline = '';
        const launch = button(inline ? '' : 'Редактор', 'launch', inline ? 'launch-icon' : 'launch',
          'Открыть визуальный редактор сообщения');
        launch.setAttribute('aria-haspopup', 'dialog');
        if (inline) {
          const ns = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(ns, 'svg');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('aria-hidden', 'true');
          const path = document.createElementNS(ns, 'path');
          path.setAttribute('d', 'M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zm10-12.5 3 3M11 20h9');
          svg.append(path);
          launch.append(svg);
        }
        launch.addEventListener('click', event => { event.stopPropagation(); void open(native, launch); });
        mount.shadow.append(launch);
        return mount.host;
      }

      function scan() {
        scanFrame = 0;
        const visible = new Set(composer.composers(document));
        for (const [native, mount] of mounts) {
          if (!visible.has(native)) { mount.host.remove(); mounts.delete(native); }
        }

        const claimedRows = new Set();
        for (const native of visible) {
          const scope = native.closest(launchScope);
          const anchor = scope ?? native;
          const row = (scope && [...scope.querySelectorAll(launchRow)].find(node =>
            node.closest(launchScope) === scope && node.getClientRects().length > 0)) || null;
          const current = mounts.get(native);
          if (row && claimedRows.has(row)) {
            current?.host.remove();
            mounts.delete(native);
            continue;
          }
          if (row) claimedRows.add(row);
          if (current?.row === row && current.host.parentElement === (row ?? anchor.parentElement)) continue;
          current?.host.remove();
          const host = createLauncher(native, Boolean(row));
          if (row) row.prepend(host);
          else anchor.after(host);
          mounts.set(native, { host, row });
        }
      }
      function scheduleScan() {
        if (!scanFrame) scanFrame = requestAnimationFrame(scan);
      }
      new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
      document.addEventListener('focusin', scheduleScan);
      window.addEventListener('pagehide', save);
      document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
      scan();
    })();

  }

  if (document.body) startChatEditor();
  else document.addEventListener('DOMContentLoaded', startChatEditor, { once: true });
  // END GENERATED CHAT EDITOR
})();
})(typeof unsafeWindow==="object" && unsafeWindow?.document?.nodeType===9 && unsafeWindow.location.origin===globalThis.location.origin ? unsafeWindow : globalThis.window);

(() => {
  const editorModules = {};
(() => {
  'use strict';

  const nativeSelector = [
    '.bx-im-textarea__input', '.bx-im-textarea__element', '.bx-im-textarea__container textarea',
    '.bx-im-textarea__container [contenteditable="true"]',
    '.bx-im-chat-textarea__container textarea', '.bx-im-content-chat__textarea textarea',
    '.bx-messenger-textarea textarea', 'textarea.bx-messenger-textarea', 'textarea.bx-messenger-textarea-input'
  ].join(',');
  const dialogId = /^(?:[1-9]\d{0,14}|(?:chat|imol\|)[1-9]\d{0,14})$/;
  const accountId = /^[1-9]\d{0,14}$/;
  const contextAttributes = ['data-dialog-id', 'data-im-dialog-id', 'data-dialogid'];
  const roomAttributes = ['data-chat-id', 'data-im-chat-id'];
  const chatScope = '.bx-im-textarea__container, .bx-im-chat-textarea__container, .bx-im-content-chat__textarea';
  const dbName = 'betterbitrix-editor-drafts';
  let database;

  function composers(doc) {
    return [...doc.querySelectorAll(nativeSelector)].filter(node =>
      node.matches('textarea, [contenteditable="true"]') &&
      !node.matches(':disabled, [readonly], [aria-disabled="true"]') &&
      node.getClientRects().length > 0
    );
  }

  function account(page) {
    let user;
    try { user = page.BX?.message?.('USER_ID'); } catch { /* Runtime may still be starting. */ }
    if (!accountId.test(String(user ?? ''))) {
      try { user = page.top.BX?.message?.('USER_ID'); } catch { /* The outer frame can have another origin. */ }
    }
    return accountId.test(String(user ?? '')) ? String(user) : null;
  }

  function mountedComponent(vnode, node, component = null) {
    if (!vnode) return null;
    if (vnode.el === node) return vnode.component ?? component;
    if (vnode.el?.nodeType === 1 && !vnode.el.contains(node)) return null;
    if (vnode.component) return mountedComponent(vnode.component.subTree, node, vnode.component);
    if (Array.isArray(vnode.children)) {
      for (const child of vnode.children) {
        const owner = mountedComponent(child, node, component);
        if (owner) return owner;
      }
    }
    return null;
  }

  function componentDialog(node) {
    let component;
    for (let element = node; element; element = element.parentElement) {
      component = element.__vueParentComponent || element.__vue__;
      if (!component && element._vnode) {
        // Vue production builds may omit component references from individual DOM elements.
        component = mountedComponent(element._vnode, node);
      }
      if (component) break;
    }
    for (let count = 0; component && count < 20; count++, component = component.parent || component.$parent) {
      const props = component.props ?? component.$props;
      if (dialogId.test(String(props?.dialogId ?? ''))) return String(props.dialogId);
      if (accountId.test(String(props?.chatId ?? ''))) return `room:${props.chatId}`;
    }
    return null;
  }

  function context(page, node, useUrl = true) {
    const user = account(page);
    if (!user) return null;
    const owner = node.closest([...contextAttributes, ...roomAttributes].map(attribute => `[${attribute}]`).join(','));
    for (const attribute of contextAttributes) {
      const id = owner?.getAttribute(attribute);
      if (dialogId.test(id ?? '')) return `${user}:${id}`;
    }
    let view;
    try { view = componentDialog(node); } catch { /* A framework internals lookup is optional. */ }
    if (view) return `${user}:${view}`;
    for (const attribute of roomAttributes) {
      const room = owner?.getAttribute(attribute);
      if (accountId.test(room ?? '')) return `${user}:room:${room}`;
    }
    if (!useUrl) return null;

    const url = new URL(page.location.href);
    // URL query parameters can outlive a chat switch in the messenger.
    const id = /\/online\/(?:chat|dialog)\/([^/]+)\/?$/i.exec(url.pathname)?.[1];
    return dialogId.test(id ?? '') ? `${user}:${id}` : null;
  }

  function draftText(node) {
    return node.matches('textarea') ? node.value : node.innerText;
  }

  function sendControl(node) {
    for (let scope = node.closest(chatScope); scope; scope = scope.parentElement?.closest(chatScope)) {
      if (composers(scope).length !== 1) return null;
      const controls = [...scope.querySelectorAll('button, [role="button"], [title]')].filter(control => {
        const label = control.getAttribute('aria-label')?.trim() || control.getAttribute('title')?.trim() || '';
        return /^(?:отправить(?: сообщение)?|send(?: message)?)(?:\s*\([^)]*\))?$/i.test(label) &&
          typeof control.click === 'function' && control.getClientRects().length > 0 &&
          !control.closest('[hidden], [aria-hidden="true"]');
      });
      if (controls.length) return controls.length === 1 ? controls[0] : null;
    }
    return null;
  }

  function verifyHandoff(page, node, key, base, text) {
    if (!node.isConnected || context(page, node) !== key || !composers(page.document).includes(node)) {
      throw Error('Диалог или поле изменились. Откройте редактор из нужного чата или скопируйте BBCode.');
    }
    if (draftText(node) !== base) throw Error('Штатный черновик изменился. Скопируйте BBCode для ручной вставки.');
    if (node.maxLength >= 0 && text.length > node.maxLength) throw Error('Сообщение превышает лимит штатного поля.');
  }

  function handoff(page, node, key, base, text) {
    verifyHandoff(page, node, key, base, text);
    node.focus();
    verifyHandoff(page, node, key, base, text);
    if (node.matches('textarea')) {
      Object.getOwnPropertyDescriptor(page.HTMLTextAreaElement.prototype, 'value').set.call(node, text);
      node.setSelectionRange(text.length, text.length);
    } else {
      const end = page.document.createRange();
      node.replaceChildren(page.document.createTextNode(text));
      end.selectNodeContents(node);
      end.collapse(false);
      const selection = page.getSelection();
      selection.removeAllRanges();
      selection.addRange(end);
    }
    node.dispatchEvent(new page.InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
  }

  function openDb() {
    database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('drafts');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('Хранилище черновиков занято.'));
    }).catch(error => { database = null; throw error; });
    return database;
  }

  async function draftStorage(key, value) {
    const db = await openDb();
    const reading = value === undefined;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', reading ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('drafts');
      const request = reading ? store.get(key) : value ? store.put(value, key) : store.delete(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async function changeDraft(key, revise) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite');
      const store = transaction.objectStore('drafts');
      const request = store.get(key);
      let changed = false;
      request.onsuccess = () => {
        if (!request.result) return;
        const next = revise(request.result);
        if (next === undefined) return;
        changed = true;
        if (next === null) store.delete(key);
        else store.put(next, key);
      };
      transaction.oncomplete = () => resolve(changed);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  const unboundPrefix = account => `unbound:${account}:`;
  async function unboundDrafts(account) {
    const db = await openDb();
    const prefix = unboundPrefix(account);
    return new Promise((resolve, reject) => {
      const store = db.transaction('drafts', 'readonly').objectStore('drafts');
      const request = store.openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      const entries = [];
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(entries); return; }
        entries.push([cursor.key, cursor.value]);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  }

  function sentMessage(params, draft) {
    const message = params?.message;
    const sender = String(message?.senderId ?? message?.authorId ?? message?.author_id ?? params?.senderId ?? '');
    const chat = String(params?.chatId ?? message?.chatId ?? message?.chat_id ?? '');
    const dialog = String(params?.dialogId ?? message?.dialogId ?? '');
    const target = draft.key.slice(draft.account.length + 1);
    const group = /^(?:room:|chat)(\d+)$/.exec(target);
    const outgoing = message?.text;
    const receivedAt = typeof message?.date === 'string' ? Date.parse(message.date) : NaN;
    return accountId.test(String(message?.id ?? '')) && sender === draft.account &&
      (!Number.isFinite(receivedAt) || receivedAt >= draft.notBefore) &&
      (dialog === target || Boolean(group && group[1] === chat)) &&
      typeof outgoing === 'string' && outgoing.replace(/\r\n?/g, '\n').trim() === draft.text.trim();
  }

  function watchSend(page, draft, onReceipt) {
    if (!draft.key || !draft.text.trim()) return;
    const pull = page.BX?.PULL;
    if (typeof pull?.subscribe !== 'function') return;
    const releases = [];
    let active = true;
    const stop = () => {
      if (!active) return;
      active = false;
      for (const release of releases) {
        try { if (typeof release === 'function') release(); } catch { /* The client may already be detached. */ }
      }
    };
    for (const command of ['message', 'messageChat', 'messageAdd']) {
      try {
        releases.push(pull.subscribe({ moduleId: 'im', command, callback(params) {
          if (!active || account(page) !== draft.account || !sentMessage(params, draft)) return;
          stop();
          onReceipt();
        } }));
      } catch { /* Older clients may expose only part of the subscription contract. */ }
    }
    return stop;
  }

  editorModules.composer = { composers, account, context, draftText, sendControl, verifyHandoff, handoff,
    draftStorage, changeDraft, unboundPrefix, unboundDrafts, watchSend };
})();

  const GIF_PICKER_CSS = ":host{display:inline-flex!important;align-items:center;color:#8f9aa4;vertical-align:middle}\n:host([data-betterbitrix-editor-gif]){display:contents!important}\nbutton,input{font:inherit}button{cursor:pointer}button:disabled{cursor:default}\n.launch{width:26px;height:26px;display:grid;place-items:center;border:0;border-radius:6px;color:inherit;background:transparent;padding:0}\n.launch svg{width:24px;height:24px;display:block}.launch:hover,.launch[aria-expanded=true]{background:#8c9aaa25;color:var(--bb-chat-link,#3286bf)}\n.launch:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--bb-alt-action,#53a9ec);outline-offset:2px}\n.panel{box-sizing:border-box;position:fixed;inset:auto;margin:0;width:min(342px,calc(100vw - 16px));max-height:var(--gif-height,75vh);overflow:auto;padding:12px;border:1px solid var(--bb-gif-border,#dce5ed);border-radius:14px;color-scheme:var(--bb-gif-scheme,light);background:var(--bb-chat-panel,#fff);color:var(--bb-gif-text,#203245);box-shadow:0 12px 30px var(--bb-gif-shadow,#15283d40);font:13px/1.35 system-ui,sans-serif}\n.panel[hidden]{display:none}\nheader,form,footer{display:flex;align-items:center;gap:7px}header{justify-content:space-between;margin-bottom:8px}header strong{font-size:15px}\nfooter{justify-content:space-between;margin-top:8px}footer a{color:inherit;font-weight:650}footer img{width:85px;height:auto;display:block}\nform input{box-sizing:border-box;width:100%;min-width:0;padding:7px 9px;border:1px solid var(--bb-alt-muted-counter,#9aa8b286);border-radius:7px;color:inherit;background:transparent}\n.action{padding:7px 9px;border:0;border-radius:7px;white-space:nowrap;color:var(--bb-alt-ink,#fff);background:var(--bb-alt-action,#176ab0)}.action.secondary{background:#8999a326;color:inherit}.action:disabled{opacity:.55}\n.status{margin:8px 0;min-height:17px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}\n.tile{border:0;border-radius:7px;background:#8399ad25;display:grid;place-items:center;aspect-ratio:1.3;min-width:0;overflow:hidden;padding:0}.tile img{width:100%;height:100%;min-height:0;object-fit:contain}\n.config{margin:7px 0;color:inherit}.config p{margin:5px 0 7px}.more[hidden],.config[hidden],form[hidden],.grid[hidden]{display:none}\n.notice{position:fixed;right:16px;bottom:76px;z-index:2147483640;padding:8px 11px;background:var(--bb-alt-vote-track-in,#223447);color:var(--bb-alt-editor-muted,#fff);border-radius:7px;box-shadow:0 4px 16px #0005;font:13px system-ui}.notice[hidden]{display:none}\n.config-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}\n\n.recent{margin-left:auto}.recent[hidden]{display:none}";
(() => {
  'use strict';
  function mediaUrl(raw, image = false) {
    try {
      if (typeof raw !== 'string' || /[\s\[\]\\]/.test(raw)) return null;
      const u = new URL(raw);
      return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash &&
        /^static[12]?\.klipy\.com$/.test(u.hostname) &&
        (image ? /\.(?:gif|webp|jpe?g|png)$/i : /\.gif$/i).test(u.pathname) ? u.href : null;
    } catch { return null; }
  }
  const cleanKey = raw => /^[A-Za-z0-9_~-]{8,128}$/.test(String(raw ?? '').trim()) ? String(raw).trim() : '';
  function searchUrl(query, key, page, customerId) {
    if (!cleanKey(key) || !query.trim() || query.trim().length > 50 || !/^bb-[a-f0-9-]{36}$/i.test(customerId)) throw Error('Invalid search');
    const url = new URL('https://api.klipy.com/api/v1/' + cleanKey(key) + '/gifs/search');
    url.search = new URLSearchParams({q:query.trim(), page:String(Math.max(1,Math.min(28,page||1))), per_page:'18',
      customer_id:customerId, locale:/[а-яё]/iu.test(query)?'ru':'us', content_filter:'high', format_filter:'gif,jpg'});
    return url.href;
  }
  function parse(response) {
    const results=response?.data?.data;
    if(response?.result!==true || !Array.isArray(results)) return null;
    const seen=new Set();
    const gifs=results.slice(0,18).flatMap(item=>{
      if(!item || (item.type && item.type!=='gif')) return [];
      const file=item.file;
      const pick=(size,format)=>{const entry=file?.[size]?.[format]??file?.[format];return mediaUrl(typeof entry==='string'?entry:entry?.url,format!=='gif');};
      const full=pick('hd','gif')??pick('md','gif')??pick('sm','gif')??pick('xs','gif');
      const id=item.slug||full;
      if (!full || seen.has(id)) return [];
      seen.add(id);
      const preview=pick('sm','gif')??pick('xs','gif')??full;
      const still=pick('sm','jpg')??pick('xs','jpg')??pick('md','jpg')??preview;
      return [{full,preview,still,title:typeof item.title==='string' && item.title.trim()?item.title.slice(0,140):'GIF'}];
    });
    return {gifs,hasMore:response.data.has_next===true};
  }
  function messageUrl(raw) {
    const url=mediaUrl(raw);
    if(!url) throw Error('Invalid GIF');
    return url;
  }
  const recentLimit = 12;
  function recentList(items) {
    if (!Array.isArray(items)) return [];
    const found = new Map();
    for (const item of items.slice(0, recentLimit * 2)) {
      const full = mediaUrl(item?.full);
      if (!full || full.length > 700 || found.has(full)) continue;
      found.set(full, {full, preview:mediaUrl(item.preview) || full, still:mediaUrl(item.still,true) || full,
        title: typeof item.title === 'string' ? item.title.trim().slice(0,140) || 'GIF' : 'GIF'});
      if (found.size === recentLimit) break;
    }
    return [...found.values()];
  }
  function receiptUrls(params, account) {
    const message = params?.message;
    const sender = String(message?.senderId ?? message?.authorId ?? message?.author_id ?? params?.senderId ?? '');
    if (!/^[1-9]\d{0,14}$/.test(account ?? '') || sender !== account || !/^[1-9]\d{0,19}$/.test(String(message?.id ?? '')) || typeof message.text !== 'string') return [];
    const urls = message.text.slice(0,30000).match(/https:\/\/[^\s<>"'\\\[\]]+/gi) || [];
    return [...new Set(urls.map(url => mediaUrl(url)).filter(Boolean))].slice(0,recentLimit);
  }
  const api={cleanKey,searchUrl,mediaUrl,messageUrl,parse,recentList,receiptUrls};
  if(typeof module==='object' && module.exports) module.exports=api;
  if(typeof editorModules==='object') editorModules.klipy=api;
})();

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
              const key=cleanKey(json?.klipyApiKey);
              if(!key){finish('JSON прочитан, но отсутствует корректное поле klipyApiKey.');return;}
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

(() => {
  'use strict';
  if (typeof GM_xmlhttpRequest!=='function' || typeof GM_getValue!=='function' ||
    typeof GM_setValue!=='function' || typeof GM_deleteValue!=='function') return;
  const page = typeof unsafeWindow === 'object' ? unsafeWindow : window, { composer, klipy } = editorModules;
  const KEY = 'klipy-api-key';
  const attempts = new Set();
  const APPS = '.ui-icon-set.--o-apps.bx-im-textarea__icon';
  const ROW = '.bx-im-textarea__bottom';
  const SCOPE = '.bx-im-textarea__container,.bx-im-chat-textarea__container,.bx-im-content-chat__textarea';
  const mounts = new Map();
  let active, frame, noticeTimer;
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = (text, cls, type = 'button') => {
    const node = el('button', text, cls);
    node.type = type;
    return node;
  };
  function position(m) {
    if (!m.panel.matches(':popover-open')) return;
    if (!m.slot.isConnected || !m.launch.getClientRects().length) { close(m); return; }
    const rect = m.launch.getBoundingClientRect();
    const above = m.editorSelect ? innerHeight - rect.bottom < 210 && rect.top > innerHeight - rect.bottom : rect.top >= innerHeight - rect.bottom;
    m.panel.classList.toggle('dark', Boolean(m.slot.closest('[data-betterbitrix-chat-theme="dark"]') ||
      document.querySelector('[data-betterbitrix-chat-theme="dark"]')));
    m.panel.style.setProperty('--gif-height', Math.max(100, Math.min(475, above ? rect.top - 14 : innerHeight - rect.bottom - 14)) + 'px');
    m.panel.style.top = above ? 'auto' : rect.bottom + 7 + 'px';
    m.panel.style.bottom = above ? innerHeight - rect.top + 7 + 'px' : 'auto';
    m.panel.style.left = Math.max(8, Math.min(rect.left - (m.editorSelect ? 0 : 10), innerWidth - m.panel.offsetWidth - 8)) + 'px';
  }
  function stop(m) {
    m.generation++;
    const req = m.req; m.req = null;
    req?.abort?.();
  }
  function close(m, focus = false) {
    if (!m) return;
    stop(m);
    m.panel.hidePopover();
    m.launch.setAttribute('aria-expanded', 'false');
    m.secret.value = '';
    if (active === m) active = null;
    if (focus && m.launch.isConnected) m.launch.focus();
  }
  function diskAccount() {
    const fallback = () => {try{return page.BX?.Messenger?.v2?.Application?.Core?.getUserId?.();}catch{return null;}};
    const id = String(composer.account(page) ?? fallback() ?? '');
    return /^[1-9]\d{0,14}$/.test(id) ? id : '';
  }
  const diskStore = id => 'klipy-viewer-key:' + id;
  const hasRecents = typeof klipy.receiptUrls === 'function';
  const recentStore = id => 'klipy-gif-recents:' + location.origin + ':' + id;
  const metadata = new Map(), receipts = new Set();
  let pullSource;
  function recentItems(id = diskAccount()) {
    if (!hasRecents || !id) return [];
    try { return klipy.recentList(GM_getValue(recentStore(id), [])); } catch { return []; }
  }
  function onReceipt(params) {
    const id = diskAccount();
    const urls = klipy.receiptUrls(params, id);
    if (!urls.length) return;
    const receipt = id + ':' + params.message.id;
    if (receipts.has(receipt)) return;
    const old = recentItems(id), byUrl = new Map(old.map(item => [item.full, item]));
    const added = urls.map(full => metadata.get(full) || byUrl.get(full) || {full});
    try { GM_setValue(recentStore(id), klipy.recentList([...added, ...old])); } catch { return; }
    receipts.add(receipt);
    if (receipts.size > 200) receipts.delete(receipts.values().next().value);
    if (active && !active.query && active.config.hidden) {
      showRecents(active); position(active);
    }
  }
  function watchReceipts() {
    if (!hasRecents) return;
    const pull = page.BX?.PULL;
    if (pull === pullSource || typeof pull?.subscribe !== 'function') return;
    const previous = pullSource;
    pullSource = pull;
    let attached = false;
    for (const command of ['message', 'messageChat', 'messageAdd']) {
      try {
        pull.subscribe({moduleId:'im', command, callback(params) {
          if (pullSource === pull) onReceipt(params);
        }});
        attached = true;
      } catch { /* Older clients may expose only part of the subscription contract. */ }
    }
    if (!attached) pullSource = previous;
  }
  function key() {
    try {
      const id=diskAccount();
      return klipy.cleanKey(id&&GM_getValue(diskStore(id),'')) || klipy.cleanKey(GM_getValue(KEY,''));
    } catch {return '';}
  }
  async function loadDisk(m, userInitiated) {
    const id=diskAccount();
    if(!id){m.status.textContent='Не распознан аккаунт Битрикса. Обновите чат.';return;}
    if(m.diskButton.disabled || (!userInitiated && attempts.has(id)))return;
    attempts.add(id);
    m.diskButton.disabled=true;
    const generation=m.generation;
    m.status.textContent='Читаю файл с Диска через Tampermonkey…';
    try {
      const value=await editorModules.viewerKey.load({origin:location.origin,request:GM_xmlhttpRequest,cleanKey:klipy.cleanKey});
      if(diskAccount()!==id) return;
      try {GM_setValue(diskStore(id),value);} catch {throw Error('Не удалось сохранить общий ключ в Tampermonkey.');}
      if(active!==m || generation!==m.generation)return;
      m.status.textContent='Общий ключ сохранён. Теперь можно искать GIF.';
      configure(m,false);
    } catch(error) {
      if(active===m && generation===m.generation)m.status.textContent=error instanceof Error ? error.message : 'Не удалось прочитать общий ключ.';
    } finally {m.diskButton.disabled=false;}
  }
  function configure(m, visible) {
    m.config.hidden = !visible;
    m.erase.hidden = !key();
    m.searchForm.hidden = visible || !key();
    m.grid.hidden = visible;
    m.recentToggle.hidden = visible || !hasRecents || !m.query;
    m.more.hidden = visible || !m.hasMore;
    m.secret.value = '';
    if (visible) m.secret.focus();
    else if (!m.searchForm.hidden) m.input.focus();
    else m.launch.focus();
    position(m);
  }
  function selectedChat() {
    const rows=[...document.querySelectorAll('.bx-im-list-recent-item__wrap:is(.--selected,[aria-selected="true"])')]
      .filter(node=>node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(rows.length!==1) return null;
    const node=rows[0];
    const id=['data-dialog-id','data-im-dialog-id','data-chat-id','data-id'].map(name=>node.getAttribute(name)).filter(Boolean).join('|');
    const name=node.querySelector('.bx-im-chat-title__text,.bx-im-recent-chat-name');
    const label=name?.getAttribute('title')?.trim() || name?.textContent?.trim();
    return id||label ? {node,signature:JSON.stringify([id,label??''])} : null;
  }
  function nativeHeader(native) {
    const owner=native?.closest('.bx-im-content-chat__container,.bx-im-content-default-chat__container,.bx-im-chat__container');
    if(!owner || composer.composers(owner).length!==1) return null;
    const titles=[...owner.querySelectorAll(':is(.bx-im-chat-header__container,.bx-im-content-chat__header) :is(.bx-im-chat-title__text,.bx-im-chat-header__chat-title)')]
      .filter(node=>node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(titles.length!==1) return null;
    const node=titles[0]; const signature=node.getAttribute('title')?.trim()||node.textContent?.trim();
    return signature ? {node,signature} : null;
  }
  function nativeSendControl(m,native) {
    if(!m.row.isConnected || native.closest(SCOPE)!==m.row.closest(SCOPE)) return null;
    const buttons=[...m.row.querySelectorAll('.bx-im-elements-send-button')].filter(node=>
      node.closest(ROW)===m.row && node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]'));
    if(buttons.length) return buttons.length===1 ? buttons[0] : null;
    const labeled=composer.sendControl(native);
    return labeled && m.row.contains(labeled) ? labeled : null;
  }
  function pendingNativeMode(m) {
    return [...(m.row.closest(SCOPE)?.querySelectorAll('[data-attachment-id],.bx-im-textarea__quote,.bx-im-textarea__edit,.bx-im-textarea__reply,.bx-im-textarea__attachments')??[]),
      ...document.querySelectorAll('#im-chat-upload-preview-popup.--open')].some(element=>element.getClientRects().length);
  }
  function open(m) {
    if (active === m) { close(m, true); return; }
    close(active);
    clearTimeout(noticeTimer);
    for (const mount of mounts.values()) { mount.notice.hidden=true; mount.notice.textContent=''; mount.launch.title='GIF'; }
    const scope = m.editorSelect ? null : m.row.closest(SCOPE);
    const inputs = scope ? composer.composers(scope) : [];
    m.native = inputs.length === 1 ? inputs[0] : null;
    m.dialog = m.native ? composer.context(page, m.native, false) : null;
    m.user = m.native ? diskAccount() : null;
    m.selected = m.native ? selectedChat() : null;
    m.header = nativeHeader(m.native);
    m.launchGeneration = (m.launchGeneration ?? 0)+1;
    m.pageUrl = location.href;
    m.order = 0;
    m.query = '';
    m.input.value = '';
    m.grid.replaceChildren();
    m.more.hidden = true;
    m.hasMore = false;
    watchReceipts();
    const recents = showRecents(m);
    m.panel.showPopover();
    active = m;
    m.launch.setAttribute('aria-expanded', 'true');
    configure(m, !key() && !recents);
    if (!key()) void loadDisk(m,false);
  }
  function send(m, gif) {
    if (active !== m || m.sending) return;
    if (hasRecents) {
      metadata.set(gif.full, gif);
      if (metadata.size > 80) metadata.delete(metadata.keys().next().value);
    }
    if (m.editorSelect) { close(m); m.editorSelect(klipy.messageUrl(gif.full)); return; }
    const {native,dialog,pageUrl,selected,header,user,launchGeneration}=m;
    const matches=(now,was)=>!was || now?.node===was.node && now.signature===was.signature;
    const same=()=>{
      const scope=m.row.closest(SCOPE), fields=scope ? composer.composers(scope) : [];
      return launchGeneration===m.launchGeneration && native?.isConnected && m.slot.isConnected && location.href===pageUrl &&
        diskAccount()===user && fields.length===1 && fields[0]===native && composer.context(page,native,false)===dialog &&
        matches(selectedChat(),selected) && matches(nativeHeader(native),header);
    };
    if (!same()) { m.status.textContent = 'Чат изменился. Откройте GIF заново в нужном чате.'; return; }
    const base = composer.draftText(native);
    if (typeof base !== 'string') { m.status.textContent = 'Не удалось прочитать поле чата.'; return; }
    const message = klipy.messageUrl(gif.full);
    const text = (base ? base + '\n' : '') + message;
    m.sending = true;
    const finish = message => {
      m.sending = false;
      m.launch.title = message ?? 'GIF';
      if (message) {
        m.notice.textContent = message;
        m.notice.hidden = false;
        noticeTimer = setTimeout(() => { m.notice.hidden = true; m.notice.textContent = ''; m.launch.title = 'GIF'; }, 4000);
      }
    };
    close(m);
    try {
      native.focus();
      if (!same() || composer.draftText(native) !== base) {
        finish('Чат или черновик изменился. Откройте панель GIF снова.'); return;
      }
      // Use the isolated script's DOM wrappers and constructors, not the page realm.
      if (native.matches('textarea')) {
        if (native.maxLength >= 0 && text.length > native.maxLength) {
          finish('GIF не помещается в поле чата.'); return;
        }
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(native, text);
      } else {
        // Keep existing mentions and inline formatting in a contenteditable draft.
        if (base) native.append(document.createElement('br'), document.createTextNode(message));
        else native.replaceChildren(document.createTextNode(message));
      }
      native.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
    } catch { finish('Поле чата не приняло GIF.'); return; }
    const identity=dialog || header || (selected && composer.composers(document).length===1);
    if (base || !user || !identity || pendingNativeMode(m)) {
      finish('GIF в поле чата. Отправьте его штатной кнопкой.');return;
    }
    // Bitrix may enable Send after its next render. Recheck the target before each attempt.
    const trySend = (remaining) => {
      if (!same() || composer.draftText(native) !== text) { finish(); return; }
      if(pendingNativeMode(m)){finish('GIF в поле чата. Отправьте его штатной кнопкой.');return;}
      const control = nativeSendControl(m,native);
      if (control && !control.closest(':disabled,[disabled],[aria-disabled="true"],[inert],.--disabled')) {
        control.click(); finish(); return;
      }
      if (remaining > 0) setTimeout(() => trySend(remaining - 1), 60);
      else finish('GIF в поле чата. Отправьте его штатной кнопкой.');
    };
    setTimeout(() => trySend(6), 0);
  }
  function appendTile(m, gif) {
    const tile = button('', 'tile');
    tile.title = gif.title;
    tile.setAttribute('aria-label', 'Выбрать GIF: ' + gif.title);
    const img = el('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.src = gif.still;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      tile.addEventListener('pointerenter', () => { img.src = gif.preview; });
      tile.addEventListener('pointerleave', () => { img.src = gif.still; });
    }
    tile.append(img);
    tile.addEventListener('click', () => send(m, gif));
    m.grid.append(tile);
  }
  function showRecents(m) {
    const items = recentItems();
    m.query = ''; m.hasMore = false; m.more.hidden = true; m.recentToggle.hidden = true;
    m.grid.replaceChildren();
    for (const gif of items) appendTile(m, gif);
    m.status.textContent = items.length ? 'Последние отправленные' : key() ? 'Введите запрос, чтобы найти GIF.' : '';
    return items.length;
  }
  function customer(){const id=GM_getValue('klipy-local-customer','');if(/^bb-[a-f0-9-]{36}$/i.test(id))return id;const value='bb-'+crypto.randomUUID();GM_setValue('klipy-local-customer',value);return value;}
  function search(m, query, append = false) {
    if (!query.trim() || !key() || (append && !m.hasMore)) return;
    stop(m);
    const token = m.generation;
    const offset = append ? m.order : 1;
    m.query = query;
    m.recentToggle.hidden = !hasRecents;
    if (!append) m.grid.replaceChildren();
    m.more.hidden = true;
    m.status.textContent = 'Ищу GIF…';
    function done(message) {
      if (active !== m || token !== m.generation) return false;
      m.status.textContent = message;
      m.req = null;
      position(m);
      return true;
    }
    let url;
    try { url = klipy.searchUrl(query, key(), offset, customer()); }
    catch { done('Проверьте запрос и ключ KLIPY.'); return; }
    try {
      m.req = GM_xmlhttpRequest({
        method: 'GET', url, anonymous: true, timeout: 10000, responseType: 'json', redirect: 'error',
        onload(res) {
          if (active !== m || token !== m.generation) return;
          if (res.status === 401 || res.status === 403) { done('KLIPY не принял ключ. Его можно заменить через ⚙.'); return; }
          if (res.status === 429) { done('Достигнут лимит KLIPY. Попробуйте позже.'); return; }
          const data = res.status === 200 && klipy.parse(res.response);
          if (!data) { done('KLIPY не вернул GIF (HTTP '+ Number(res.status||0) +').'); return; }
          const results = data.gifs;
          for (const gif of results) appendTile(m, gif);
          m.order = offset + 1;
          m.hasMore = m.order <= 28 && data.hasMore;
          m.more.hidden = !m.hasMore;
          done(m.grid.childElementCount ? '' : 'Ничего не найдено.');
        },
        onerror: () => done('Не удалось подключиться к KLIPY.'),
        ontimeout: () => done('KLIPY не ответил вовремя.'),
      });
    } catch { done('Не удалось запустить запрос к KLIPY.'); }
  }
  function mount(slot, row, editorSelect = null) {
    const host = el('div');
    if (editorSelect) host.dataset.betterbitrixEditorGif = '';
    else host.dataset.betterbitrixGif = '';
    const root = host.attachShadow({mode:'closed'});
    const style = el('style', GIF_PICKER_CSS);
    const launch = editorSelect ? slot : button('', 'launch');
    if (!editorSelect) {
      launch.title = 'GIF';
      launch.setAttribute('aria-label', 'Найти GIF');
      launch.setAttribute('aria-haspopup', 'dialog');
      launch.setAttribute('aria-expanded', 'false');
      launch.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><rect x="2.1" y="4.3" width="19.8" height="15.4" rx="4"/><path d="M8.8 9.5h-2v5h2v-2H8m3.3-3v5m2.8 0v-5h3.1m-3.1 2.4h2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    const panel = el('section', '', 'panel');
    panel.setAttribute('popover','manual');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','Поиск GIF');
    const header = el('header');
    const prefs = button('⚙', 'action secondary');
    prefs.setAttribute('aria-label','Настройки KLIPY');
    header.append(el('strong','GIF · KLIPY'), prefs);
    const recentToggle = button('Недавние','action secondary recent');
    recentToggle.hidden = true;
    header.insertBefore(recentToggle,prefs);
    const searchForm = el('form');
    const input = el('input');
    input.type='search'; input.placeholder='Search KLIPY'; input.maxLength=50;
    input.setAttribute('aria-label','Поиск GIF');
    searchForm.append(input, button('Найти','action','submit'));
    const config = el('div', '', 'config');
    const keyForm = el('form');
    const secret = el('input');
    secret.type='password'; secret.placeholder='Ключ KLIPY'; secret.maxLength=128; secret.autocomplete='off';
    secret.setAttribute('aria-label','Ключ KLIPY');
    keyForm.append(secret,button('Сохранить','action','submit'));
    const erase = button('Удалить ключ','action secondary');
    const diskButton=button('Обновить ключ с Диска','action secondary');
    const actions=el('div','','config-actions');actions.append(diskButton,erase);
    config.append(el('p','Общий ключ загружается с Диска. Здесь его можно обновить.'), keyForm, actions);
    const status = el('p','','status');
    status.setAttribute('role','status');
    const grid = el('div','','grid');
    const footer=el('footer');
    const provider=el('a','Powered by KLIPY');
    provider.href='https://klipy.com/'; provider.target='_blank'; provider.rel='noopener noreferrer';
    const more=button('Ещё','action secondary more');
    footer.append(provider,more);
    panel.append(header,searchForm,config,status,grid,footer);
    const notice=el('span','','notice'); notice.hidden=true; notice.setAttribute('role','status');
    root.append(style);
    if (!editorSelect) root.append(launch);
    root.append(panel,notice);
    const m={host,slot,row,launch,panel,editorSelect,config,searchForm,input,recentToggle,secret,erase,diskButton,status,grid,more,notice,generation:0};
    if (!editorSelect) launch.addEventListener('click', e => { e.stopPropagation(); open(m); });
    panel.addEventListener('pointerdown', e => e.stopPropagation());
    panel.addEventListener('click', e => e.stopPropagation());
    prefs.addEventListener('click', () => {
      if (m.config.hidden) {stop(m); m.status.textContent='';}
      configure(m, m.config.hidden || !key());
    });
    keyForm.addEventListener('submit', e => {
      e.preventDefault();
      const value=klipy.cleanKey(secret.value);
      if (!value) {m.status.textContent='Проверьте формат ключа.'; return;}
      try {GM_setValue(KEY,value);} catch {m.status.textContent='Tampermonkey не сохранил ключ.';return;}
      m.status.textContent='Ключ сохранён. Теперь можно искать GIF.';
      configure(m,false);
    });
    diskButton.addEventListener('click',()=>void loadDisk(m,true));
    erase.addEventListener('click', () => {
      try {const id=diskAccount();if(id)GM_deleteValue(diskStore(id));GM_deleteValue(KEY);} catch {m.status.textContent='Не удалось удалить ключ.';return;}
      stop(m); m.grid.replaceChildren(); m.hasMore=false;
      m.status.textContent='Ключ удалён.';
      configure(m,true);
    });
    const resetRecent = () => {
      stop(m); input.value = ''; showRecents(m); position(m);
    };
    recentToggle.addEventListener('click',()=>{resetRecent();input.focus();});
    input.addEventListener('input',()=>{if (hasRecents && !input.value.trim()) resetRecent();});
    searchForm.addEventListener('submit',e=>{e.preventDefault();search(m,input.value);});
    more.addEventListener('click',()=>search(m,m.query,true));
    if (!editorSelect) slot.classList.add('bb-gif-original');
    slot.after(host);
    return m;
  }
  function scan() {
    frame=0;
    for (const [slot,m] of mounts) {
      if (!slot.isConnected || slot.parentElement !== m.row || !m.host.isConnected || !slot.matches(APPS)) {
        close(m); m.host.remove(); slot.classList.remove('bb-gif-original'); mounts.delete(slot);
      }
    }
    for (const row of document.querySelectorAll(ROW)) {
      const slot = [...row.children].find(node=>node.matches(APPS));
      if (slot && !mounts.has(slot)) mounts.set(slot,mount(slot,row));
    }
    if (active) position(active);
  }
  function start() {
    if (!('showPopover' in HTMLElement.prototype) || document.querySelector('[data-betterbitrix-gif-style]')) return;
    const style=el('style',ROW+' > .bb-gif-original{display:none!important}');
    style.dataset.betterbitrixGifStyle='';
    document.head.append(style);
    const later=()=>{if(!frame) frame=setTimeout(scan,30);};
    new MutationObserver(later).observe(document.body,{childList:true,subtree:true});
    document.addEventListener('pointerdown', e => {
      if (active && !e.composedPath().includes(active.host) && !e.composedPath().includes(active.launch)) close(active);
    },true);
    document.addEventListener('keydown', e => {
      if (e.key==='Escape' && active) { e.preventDefault(); e.stopPropagation(); close(active,true); }
    },true);
    window.addEventListener('resize',()=>{if(active) position(active);});
    window.addEventListener('scroll',()=>{if(active) position(active);},true);
    window.addEventListener('pagehide',()=>close(active));
    scan();
  }
  if ('showPopover' in HTMLElement.prototype) editorModules.gifPicker={
    attach(button, select) {
      const m = mount(button, null, select);
      return {toggle:()=>open(m),close:()=>{if(active===m)close(m);},isOpen:()=>active===m};
    }
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded',start,{once:true});
})();

(() => {
  'use strict';
  const picker=editorModules.gifPicker;
  if (!picker) return;
  function insertUrl(canvas,url) {
    const page=typeof unsafeWindow==='object' && unsafeWindow?.location?.origin===location.origin ? unsafeWindow : canvas.ownerDocument.defaultView;
    try {
      const event=new page.CustomEvent('betterbitrix:insert-gif',{detail:url,cancelable:true});
      return !canvas.dispatchEvent(event);
    } catch {return false;}
  }
  const seen=new WeakSet();
  const findRange=(root,canvas) => {
    const selection=root.getSelection?.() ?? document.getSelection();
    if (!selection?.rangeCount) return null;
    const range=selection.getRangeAt(0);
    if (!canvas.contains(range.commonAncestorContainer)) return null;
    const result=range.cloneRange();
    result.collapse(false);
    return result;
  };
  function bind(host) {
    if (seen.has(host)) return;
    const root=host.shadowRoot;
    const dialog=root?.querySelector('dialog'), canvas=root?.querySelector('.canvas[contenteditable="true"]');
    const before=root?.querySelector('[data-quick="work-emoji"]');
    if (!dialog || !canvas || !before || root.querySelector('[data-bb-gif-addon]')) return;
    seen.add(host);
    const launch=document.createElement('button');
    launch.type='button';
    launch.className='quick-button';
    launch.textContent='GIF';
    launch.title='Найти GIF';
    launch.tabIndex=-1;
    launch.dataset.bbGifAddon='';
    launch.setAttribute('aria-label','Найти GIF');
    launch.setAttribute('aria-haspopup','dialog');
    launch.setAttribute('aria-expanded','false');
    before.after(launch);
    let anchor, generation=0, opened=0;
    const menu=picker.attach(launch,url=>{
      if (!host.isConnected || !dialog.open || canvas.hidden || opened!==generation || !editorModules.klipy.mediaUrl(url)) return;
      canvas.focus();
      const selection=root.getSelection?.() ?? document.getSelection();
      if (!selection) return;
      const range=anchor?.commonAncestorContainer.isConnected && canvas.contains(anchor.commonAncestorContainer)
        ? anchor : document.createRange();
      if (range!==anchor) {range.selectNodeContents(canvas);range.collapse(false);}
      selection.removeAllRanges();
      selection.addRange(range);
      if(!insertUrl(canvas,url)) {
        const status=root.querySelector('.status[role="status"]');
        if(status)status.textContent='Не удалось добавить GIF в черновик.';
        launch.title='Не удалось добавить GIF в черновик';
      }
    });
    launch.addEventListener('pointerdown',()=>{anchor=findRange(root,canvas);});
    launch.addEventListener('click',event=>{
      event.stopPropagation();
      if (!dialog.open || canvas.hidden) return;
      anchor=findRange(root,canvas) ?? anchor;
      opened=generation;
      menu.toggle();
    });
    new MutationObserver(()=>{
      if (!dialog.open || canvas.hidden) {generation++;anchor=null;menu.close();}
    }).observe(dialog,{attributes:true,attributeFilter:['open']});
    new MutationObserver(()=>{
      if (canvas.hidden) {generation++;anchor=null;menu.close();}
    }).observe(canvas,{attributes:true,attributeFilter:['hidden']});
    dialog.addEventListener('close',()=>{generation++;anchor=null;menu.close();});
  }
  let pending=0;
  function scan() {
    pending=0;
    for(const host of document.querySelectorAll('[data-betterbitrix-editor="dialog"]')) bind(host);
  }
  const schedule=()=>{if(!pending)pending=setTimeout(scan,30);};
  if(document.body) {
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
    scan();
  } else document.addEventListener('DOMContentLoaded',()=>{
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
    scan();
  },{once:true});
})();
})();
