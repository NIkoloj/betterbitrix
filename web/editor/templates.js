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
