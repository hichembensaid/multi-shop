const assert = require('node:assert/strict');
const test = require('node:test');
const { parseLayout, publicLayout } = require('../dist/src/utils/site-layout');

const bar = (overrides = {}) => ({ announcement: { enabled: true, message: ' -20 % ', ...overrides } });

test('normalizes the announcement bar and applies defaults', () => {
  const { layout } = parseLayout(bar({ evil: 1 }));
  assert.deepEqual(layout.announcement, {
    enabled: true, message: '-20 %', linkLabel: '', linkUrl: '', tone: 'info', dismissible: false,
  });
});

test('rejects unsafe links, unknown tones, unknown elements and empty active bars', () => {
  assert.match(parseLayout(bar({ linkUrl: 'javascript:alert(1)' })).error, /Lien/);
  assert.match(parseLayout(bar({ linkUrl: '//evil.test' })).error, /Lien/);
  assert.match(parseLayout(bar({ tone: 'neon' })).error, /Style/);
  assert.match(parseLayout({ sidebar: {} }).error, /inconnu/);
  assert.match(parseLayout(bar({ message: '  ' })).error, /message/i);
});

test('public layout hides disabled bars', () => {
  assert.deepEqual(publicLayout(parseLayout(bar({ enabled: false })).layout), {});
  assert.deepEqual(publicLayout(null), {});
  assert.equal(publicLayout(parseLayout(bar()).layout).announcement.message, '-20 %');
});
