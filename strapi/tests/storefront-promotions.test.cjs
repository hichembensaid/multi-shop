const assert = require('node:assert/strict');
const test = require('node:test');
const factory = require('../dist/src/api/product/controllers/storefront-product').default;

const category = { id: 1, documentId: 'root', slug: 'salon', name: 'Salon', parent: null };
const product = (id, overrides = {}) => ({
  id, documentId: `product-${id}`, slug: `sofa-${id}`, title: `Sofa ${id}`,
  publishedAt: '2026-01-01', isActive: true, categories: [{ id: 1 }],
  priceCents: 8000, originalPriceCents: 10000, discountPercent: 20,
  discountEndDate: '2099-01-01T00:00:00Z', ...overrides,
});

function setup(rows) {
  const controller = factory({ strapi: {
    contentType: () => ({ ...require('../src/api/product/content-types/product/schema.json'), uid: 'api::product.product' }),
    db: { query: uid => ({
      findMany: async query => {
        if (uid === 'api::category.category') return [category];
        if (query.select.length === 1) return [];
        assert.equal(query.where.isActive, true);
        assert.deepEqual(query.where.publishedAt, { $ne: null });
        const scope = query.where.categories.id.$in;
        return rows.filter(row => row.isActive && row.publishedAt
          && row.categories.some(entry => scope.includes(entry.id)));
      },
    }) },
  } });
  const context = query => ({
    params: {}, query,
    badRequest: message => ({ status: 400, message }),
    notFound: message => ({ status: 404, message }),
  });
  return query => controller.resolve(context(query));
}

test('promotions exclude expired, undated, zero-discount, non-reduced and invisible products', async () => {
  const resolve = setup([
    product(1),
    product(2, { discountEndDate: '2000-01-01T00:00:00Z' }),
    product(3, { discountEndDate: null }),
    product(4, { discountPercent: 0 }),
    product(5, { originalPriceCents: 8000 }),
    product(6, { originalPriceCents: null }),
    product(7, { priceCents: null }),
    product(8, { originalPriceCents: 7000 }),
    product(9, { isActive: false }),
    product(10, { publishedAt: null }),
    product(11, { categories: [{ id: 99 }] }),
    product(12, { priceCents: 0, discountPercent: 100 }),
  ]);
  const { data } = await resolve({ promotions: 'true' });
  assert.deepEqual(data.products.map(entry => entry.id), [1, 12]);
  assert.equal(data.pagination.total, 2);
  assert.equal(data.products[0].priceCents, 8000);
  assert.equal(data.products[0].originalPriceCents, 10000);
});

test('promotion filtering happens before sorting, pagination and counting', async () => {
  const resolve = setup([
    product(1, { priceCents: 6000 }),
    product(2, { priceCents: 7000, discountEndDate: '2000-01-01T00:00:00Z' }),
    product(3, { priceCents: 9000 }),
    product(4, { priceCents: 8000 }),
  ]);
  const { data } = await resolve({ promotions: 'true', sort: 'price-asc', page: '2', pageSize: '1' });
  assert.deepEqual(data.products.map(entry => entry.id), [4]);
  assert.deepEqual(data.pagination, { page: 2, pageSize: 1, pageCount: 3, total: 3 });
  const searched = await resolve({ promotions: 'true', search: 'Sofa 3', min: '85', max: '95' });
  assert.deepEqual(searched.data.products.map(entry => entry.id), [3]);
});

test('ordinary catalog behavior is unchanged and expired discounts use the initial price', async () => {
  const resolve = setup([product(1), product(2, { discountEndDate: '2000-01-01T00:00:00Z' })]);
  const { data } = await resolve({});
  assert.equal(data.pagination.total, 2);
  assert.equal(data.products[1].priceCents, 10000);
  assert.equal(data.products[1].discountPercent, 0);
  assert.equal((await resolve({ promotions: 'false' })).data.pagination.total, 2);
});

test('empty promotions return a real empty result and invalid promotion parameters are rejected', async () => {
  const resolve = setup([product(1, { discountPercent: 0 })]);
  const { data } = await resolve({ promotions: 'true' });
  assert.deepEqual(data.products, []);
  assert.equal(data.pagination.total, 0);
  for (const promotions of ['yes', ['true'], { $ne: false }]) {
    assert.equal((await resolve({ promotions })).status, 400);
  }
});
