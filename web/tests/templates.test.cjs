'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const library = require('../editor/templates.js');
const core = require('../editor/core.js');
const origin = 'https://portal.example';
const createId = () => 'own-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
function fakeStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('curated templates use complete document-based examples and only approved demo URLs', () => {
  assert.equal(library.builtins.length, 15);
  for (const item of library.builtins) {
    assert.ok(Object.hasOwn(library.categories, item.category));
    assert.match(item.text, /\[size=22\]\[b\][^\[\]«»]+\[\/b\]\[\/size\]/u);
    assert.doesNotMatch(item.text, /«Заголовок»|\[(user|send)=/i);
    for (const match of item.text.matchAll(/https?:\/\/[^\s\]]+/g)) {
      assert.ok(['example.com','zoom.us','picsum.photos','polyhaven.com','ambientcg.com','www.pureref.com'].includes(new URL(match[0]).hostname));
    }
    assert.equal(core.outgoing(item.text, new Map(), origin), item.text);
    assert.ok(core.inlineLines(item.text, origin)[1].parts[0].marks.some(mark => mark.tag === 'b'));
  }
  assert.deepEqual(library.filter([], 'meetings', '').map(x => x.id), ['meeting','meeting-change']);
  assert.deepEqual(library.filter([], '', 'галерея комментариями').map(x => x.id), ['gallery']);
  assert.deepEqual(library.filter([], 'resources', '').map(x => x.id), ['resource','resources','onboarding']);
  assert.match(library.builtins.find(x => x.id === 'reaction-vote').text, /👍[\s\S]+👎/u);
  assert.match(library.builtins.find(x => x.id === 'gallery').text, /1015[\s\S]+1016[\s\S]+композиция/u);
  assert.match(library.builtins.find(x => x.id === 'update').text, /бетон и штукатурка/iu);
});

test('own templates are scoped to a portal account and can be renamed, replaced and removed', () => {
  const storage = fakeStorage();
  const first = library.save(storage, '17', { title:' Мой   отчёт ', category:'team', text:'[b]Первый[/b]' }, createId);
  assert.equal(first.title, 'Мой отчёт');
  assert.equal(library.load(storage, '18').length, 0);
  assert.equal(library.load(storage, null).length, 0);
  assert.equal(library.filter(library.load(storage, '17'), 'own', 'отчет').length, 1);
  library.save(storage, '17', { id:first.id, title:'Новый отчёт', category:'work' });
  assert.equal(library.load(storage, '17')[0].text, '[b]Первый[/b]');
  library.save(storage, '17', { id:first.id, title:'Новый отчёт', category:'work', text:'[b]Второй[/b]' });
  assert.equal(library.load(storage, '17')[0].text, '[b]Второй[/b]');
  assert.equal(library.remove(storage, '18', first.id), false);
  assert.equal(library.remove(storage, '17', first.id), true);
  assert.equal(library.load(storage, '17').length, 0);
});

test('missing account, stale edits, and draft-only media fail without overwriting storage', () => {
  const storage = fakeStorage();
  assert.throws(() => library.save(storage, null, { title:'Текст', category:'team', text:'Текст' }, createId));
  assert.throws(() => library.save(storage, '17', { title:'Текст', category:'team', text:'[[local-image:temp]]' }, createId));
  assert.throws(() => library.save(storage, '17', { id:createId(), title:'Х', category:'team', text:'У' }));
  assert.equal(library.load(storage, '17').length, 0);
  const broken = { getItem: () => 'not JSON' };
  assert.throws(() => library.load(broken, '17'));
});
