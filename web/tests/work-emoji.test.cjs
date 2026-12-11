'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const work = require('../editor/work-emoji.js');
const core = require('../editor/core.js');
const origin = 'https://portal.example';

test('work picker keeps Unicode and real inline PNG logos distinct', () => {
  assert.equal(work.search('').length, 16);
  assert.deepEqual(work.search('ДЖИРА задача').map(x => x.id), ['jira']);
  assert.deepEqual(work.search('миро доска').map(x => x.id), ['miro']);
  assert.equal(work.search('звонок')[0].emoji, '📞');
  assert.equal(work.search('неизвестно').length, 0);
  assert.deepEqual(work.search('слэк').map(x => x.id), ['slack']);
  assert.deepEqual(work.search('ютьюб видео').map(x => x.id), ['youtube']);
  const brands = work.items.filter(item => item.url);
  assert.deepEqual(brands.map(item => item.id), ['miro', 'jira', 'slack', 'youtube']);
  for (const brand of brands) {
    assert.equal(new URL(brand.url).protocol, 'https:');
    assert.match(brand.url, /\.png$/);
    const input = 'Ссылка ' + brand.code + ' ' + brand.title;
    assert.deepEqual(work.splitInline(input), ['Ссылка ', brand, ' ' + brand.title]);
    assert.equal(work.plainPart({ text: input, marks: [] }), 'Ссылка  ' + brand.title);
    assert.equal(work.plainPart({ text: input, marks: [{ tag: 'code' }] }), input);
    assert.equal(core.outgoing(input, new Map(), origin), input);
  }
  const ordinary = '[icon=https://example.com/image.png size=20]';
  assert.deepEqual(work.splitInline(ordinary), [ordinary]);
});
