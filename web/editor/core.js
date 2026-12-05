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
