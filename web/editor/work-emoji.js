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
