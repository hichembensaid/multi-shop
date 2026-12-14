const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeImportedPricing, backfillMissingOriginalPrices } = require('../dist/src/utils/import-product-pricing');

test('missing initial price uses the final price and clears the discount', () => {
  for (const originalPriceCents of [undefined, null]) {
    assert.deepEqual(normalizeImportedPricing({
      priceCents: 12999, originalPriceCents, discountPercent: 20, discountEndDate: '2099-12-31T23:59:59.000Z',
    }), {
      priceCents: 12999, originalPriceCents: 12999, discountPercent: 0, discountEndDate: null,
    });
  }
});

test('zero is a valid price and an existing initial price is never overwritten', () => {
  assert.deepEqual(normalizeImportedPricing({ priceCents: 0 }), {
    priceCents: 0, originalPriceCents: 0, discountPercent: 0, discountEndDate: null,
  });
  for (const originalPriceCents of [0, 15000]) {
    const product = {
      priceCents: 12000, originalPriceCents, discountPercent: 20, discountEndDate: '2099-12-31T23:59:59.000Z',
    };
    assert.strictEqual(normalizeImportedPricing(product), product);
  }
});

test('missing initial price requires a valid final price', () => {
  for (const priceCents of [undefined, null, NaN, -1, 1.5]) {
    assert.throws(() => normalizeImportedPricing({ priceCents }), /valid final price/);
  }
});

test('backfill repairs drafts and published versions independently and is idempotent', async () => {
  const rows = [
    { id: 1, documentId: 'same', publishedAt: null, priceCents: 10000, originalPriceCents: null, discountPercent: 10 },
    { id: 2, documentId: 'same', publishedAt: '2026-01-01', priceCents: 9000, originalPriceCents: null, discountPercent: 20 },
    { id: 3, priceCents: 8000, originalPriceCents: 10000, discountPercent: 20 },
    { id: 4, priceCents: 0, originalPriceCents: null },
    { id: 5, priceCents: null, originalPriceCents: null },
  ];
  const updates = [];
  const logs = [];
  const strapi = {
    db: {
      transaction: async callback => callback(),
      query: uid => {
        assert.equal(uid, 'api::product.product');
        return {
          findMany: async options => {
            assert.deepEqual(options.where, { originalPriceCents: null, priceCents: { $notNull: true } });
            return rows.filter(row => row.originalPriceCents == null && row.priceCents != null);
          },
          update: async ({ where, data }) => {
            updates.push(where.id);
            Object.assign(rows.find(row => row.id === where.id), data);
          },
        };
      },
    },
    log: { info: message => logs.push(message) },
  };
  await backfillMissingOriginalPrices(strapi);
  assert.deepEqual(updates, [1, 2, 4]);
  for (const index of [0, 1, 3]) {
    assert.equal(rows[index].originalPriceCents, rows[index].priceCents);
    assert.equal(rows[index].discountPercent, 0);
    assert.equal(rows[index].discountEndDate, null);
  }
  assert.equal(rows[0].publishedAt, null);
  assert.equal(rows[1].publishedAt, '2026-01-01');
  assert.equal(rows[2].originalPriceCents, 10000);
  assert.equal(rows[2].discountPercent, 20);
  assert.equal(rows[4].priceCents, null);
  await backfillMissingOriginalPrices(strapi);
  assert.deepEqual(updates, [1, 2, 4]);
  assert.equal(logs.length, 1);
});
