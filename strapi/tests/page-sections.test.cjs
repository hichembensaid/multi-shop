const assert = require('node:assert/strict');
const test = require('node:test');
const { PAGE_BLOCKS, parseSections } = require('../dist/src/utils/page-sections');

const hero = (data, id = 'a1') => ({ id, type: 'hero', data });

test('every catalog block can be created from empty data', () => {
  const result = parseSections(PAGE_BLOCKS.map((block, index) => ({ id: `b${index}`, type: block.type, data: {} })));
  assert.equal(result.sections.length, PAGE_BLOCKS.length);
});

test('unknown fields are dropped and defaults applied', () => {
  const { sections } = parseSections([hero({ title: ' Titre ', evil: '<script>' })]);
  assert.equal(sections[0].data.title, 'Titre');
  assert.equal(sections[0].data.align, 'center');
  assert.equal('evil' in sections[0].data, false);
});

test('rejects unknown types, duplicate ids and unsafe links', () => {
  assert.match(parseSections([{ id: 'a', type: 'nope', data: {} }]).error, /inconnu/);
  assert.match(parseSections([hero({}), hero({})]).error, /double/);
  assert.match(parseSections([hero({ ctaLink: 'javascript:alert(1)' })]).error, /URL invalide/);
  assert.match(parseSections([hero({ image: '//evil.test/x.png' })]).error, /URL invalide/);
});

test('validates lists, numbers and select options', () => {
  const slider = (data) => parseSections([{ id: 's', type: 'slider', data }]);
  assert.match(slider({ interval: 1 }).error, /valeur comprise/);
  assert.match(slider({ slides: Array.from({ length: 13 }, () => ({})) }).error, /maximum/);
  assert.match(parseSections([{ id: 'g', type: 'grid', data: { variant: 'x' } }]).error, /option inconnue/);
  assert.equal(slider({ slides: [{ title: 'a', image: '/uploads/a.jpg' }] }).sections[0].data.slides[0].image, '/uploads/a.jpg');
});

test('richtext must be a list of typed nodes', () => {
  const rich = (content) => parseSections([{ id: 'r', type: 'richtext', data: { content } }]);
  assert.match(rich('<p>x</p>').error, /invalide/);
  assert.deepEqual(rich([{ type: 'paragraph', children: [] }]).sections[0].data.content, [{ type: 'paragraph', children: [] }]);
});
