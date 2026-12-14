const assert = require('node:assert/strict');
const test = require('node:test');
const controllerFactory = require('../dist/src/api/order/controllers/order').default;
const { routes } = require('../dist/src/api/order/routes/order').default;
const { parseCheckout, CheckoutError } = require('../dist/src/utils/checkout');
const schema = require('../src/api/order/content-types/order/schema.json');

const request = () => ({
  requestId: '4c16a5b2-1c55-4b44-a7ed-980f4f62b321', terms: true,
  customer: { fullName: ' Test Client ', phone: '97 603 211', email: '' },
  shipping: { governorate: 'Tunis', city: ' Tunis ', address: '1 rue Test', note: '' },
  items: [{ id: 'meuble', quantity: 2, price: 10000 }],
});
const product = {
  documentId: 'product-doc', slug: 'meuble', title: 'Meuble',
  image: '/uploads/meuble.jpg', priceCents: 10000,
  stockStatus: 'in_stock', stockQuantity: 3, categories: [{ id: 1 }],
  publishedAt: '2026-12-01', isActive: true,
};

function setup(overrides = {}, categories = [{ id: 1, slug: 'salons', parent: null }]) {
  const created = [];
  const queries = [];
  const documents = {
    findFirst: async ({ filters }) => created.find(order => order.externalId === filters.externalId) ?? null,
    create: async ({ data, status }) => {
      const order = { ...data, createdAt: '2026-12-06T12:00:00.000Z', documentId: 'order-doc' };
      created.push(order);
      assert.equal(status, 'published');
      return order;
    },
  };
  const controller = controllerFactory({ strapi: {
    contentType: () => ({ ...schema, uid: 'api::order.order' }),
    documents: () => documents,
    db: { query: uid => ({
      findMany: async query => {
        queries.push({ uid, query });
        if (uid === 'api::category.category') return categories;
        const row = { ...product, ...overrides };
        const visible = query.where.categories.id.$in;
        return row.publishedAt && row.isActive && query.where.slug.$in.includes(row.slug)
          && row.categories.some(category => visible.includes(category.id)) ? [row] : [];
      },
    }) },
  } });
  const context = (body = request()) => ({
    request: { body }, query: {}, state: {},
    badRequest: message => ({ status: 400, message }),
    conflict: message => ({ status: 409, message }),
  });
  return { controller, context, documents, created, queries };
}

test('checkout validates and trims details, terms, phone and governorate', () => {
  const parsed = parseCheckout(request());
  assert.equal(parsed.customer.fullName, 'Test Client');
  assert.equal(parsed.shipping.city, 'Tunis');
  for (const modify of [
    body => { body.terms = false; },
    body => { body.customer.fullName = '  '; },
    body => { body.customer.phone = '123'; },
    body => { body.customer.email = 'invalid'; },
    body => { body.shipping.governorate = 'Unknown'; },
    body => { body.requestId = 'not-a-uuid'; },
    body => { body.shipping.address = 'x'.repeat(251); },
  ]) {
    const body = request();
    modify(body);
    assert.throws(() => parseCheckout(body), CheckoutError);
  }
});

test('checkout rejects empty, duplicate, oversized and malformed lines', () => {
  for (const items of [
    [], [null], [{ id: 'meuble', price: 10000, quantity: 0 }],
    [{ id: 'meuble', price: 10000, quantity: 100 }],
    [{ id: 'meuble', price: 10000, quantity: 1.5 }],
    [{ id: 'meuble', price: -1, quantity: 1 }],
    [request().items[0], request().items[0]],
    Array.from({ length: 101 }, (_, id) => ({ id: String(id), quantity: 1, price: 1 })),
  ]) assert.throws(() => parseCheckout({ ...request(), items }), CheckoutError);
});

test('identification is optional and preserves the hash of requests without identifiers', () => {
  const original = parseCheckout(request());
  for (const value of [undefined, null, '', '  ']) {
    const parsed = parseCheckout({ ...request(), fiscalId: value, cin: value });
    assert.equal(parsed.requestHash, original.requestHash);
    assert.equal(parsed.fiscalId, undefined);
    assert.equal(parsed.cin, undefined);
  }
});

test('validates optional identifiers and preserves leading zeros in CIN', () => {
  const parsed = parseCheckout({ ...request(), fiscalId: ' 1234567/A/M/000 ', cin: '00123456' });
  assert.equal(parsed.fiscalId, '1234567/A/M/000');
  assert.equal(parsed.cin, '00123456');
  for (const extra of [
    { cin: '1234567' }, { cin: '123456789' }, { cin: 'abcdefgh' }, { cin: 12345678 },
    { fiscalId: 12345 }, { fiscalId: 'x'.repeat(31) },
  ]) assert.throws(() => parseCheckout({ ...request(), ...extra }), CheckoutError);
});

test('stores optional identifiers on the order without exposing them in the public receipt', async () => {
  const { controller, context, created } = setup();
  const body = { ...request(), fiscalId: '1234567/A/M/000', cin: '00123456' };
  const result = await controller.checkout(context(body));
  assert.equal(created[0].fiscalId, body.fiscalId);
  assert.equal(created[0].cin, body.cin);
  assert.deepEqual(Object.keys(result.data).sort(), ['createdAt', 'id', 'total']);
  const changed = { ...body, cin: '00123457' };
  assert.equal((await controller.checkout(context(changed))).status, 409);
});

test('creates a published pending COD order with authoritative snapshots and a minimal receipt', async () => {
  const { controller, context, created } = setup();
  const body = { ...request(), totalCents: 1, orderStatus: 'delivered', statusHistory: [], paymentMethod: 'paid' };
  body.items[0].name = 'Fake title';
  const ctx = context(body);
  const result = await controller.checkout(ctx);
  assert.equal(ctx.status, 201);
  assert.deepEqual(Object.keys(result.data).sort(), ['createdAt', 'id', 'total']);
  assert.equal(result.data.total, 20000);
  const saved = created[0];
  assert.equal(saved.subtotalCents, 20000);
  assert.equal(saved.orderStatus, 'pending');
  assert.equal(saved.paymentMethod, 'cash_on_delivery');
  assert.equal(saved.items[0].name, 'Meuble');
  assert.equal(saved.items[0].priceCents, 10000);
  assert.equal(saved.items[0].productDocumentId, 'product-doc');
  assert.equal(saved.customer.shippingAddress, '1 rue Test, Tunis, Tunis');
  assert.equal(saved.shipping.method, 'Livraison a domicile');
  assert.equal(saved.statusHistory[0].status, 'pending');
  assert.equal(saved.checkoutRequestHash.length, 64);
  assert.equal(saved.fiscalId, null);
  assert.equal(saved.cin, null);
});

test('same request is idempotent; reusing its key for different details is refused', async () => {
  const { controller, context, created } = setup();
  const first = await controller.checkout(context());
  const second = await controller.checkout(context());
  assert.deepEqual(second, first);
  assert.equal(created.length, 1);
  const modified = request();
  modified.shipping.address = '2 rue Test';
  assert.equal((await controller.checkout(context(modified))).status, 409);
});

test('coalesces concurrent identical retries without creating duplicate orders', async () => {
  const { controller, context, created } = setup();
  const [first, second] = await Promise.all([controller.checkout(context()), controller.checkout(context())]);
  assert.deepEqual(first, second);
  assert.equal(created.length, 1);
});

test('rejects a concurrent request with the same key but different content', async () => {
  const { controller, context, created } = setup();
  const first = controller.checkout(context());
  const changed = request();
  changed.items[0].quantity = 1;
  assert.equal((await controller.checkout(context(changed))).status, 409);
  await first;
  assert.equal(created.length, 1);
});

test('rejects inactive, unpublished and uncategorized products', async () => {
  for (const overrides of [{ isActive: false }, { publishedAt: null }, { categories: [] }]) {
    const { controller, context, created } = setup(overrides);
    assert.equal((await controller.checkout(context())).status, 400);
    assert.equal(created.length, 0);
  }
});

test('rejects products whose child category has no visible parent', async () => {
  const { controller, context, created } = setup({}, [{ id: 1, slug: 'canapes', parent: { id: 2 } }]);
  assert.equal((await controller.checkout(context())).status, 400);
  assert.equal(created.length, 0);
});

test('rejects unavailable stock and missing or changed prices without creating orders', async () => {
  for (const overrides of [
    { stockStatus: 'out_of_stock' }, { stockQuantity: 1 },
    { priceCents: null }, { priceCents: 11000 },
    { priceCents: 10000, originalPriceCents: 15000, discountPercent: 30, discountEndDate: '2020-01-01' },
  ]) {
    const { controller, context, created } = setup(overrides);
    assert.equal((await controller.checkout(context())).status, 400);
    assert.equal(created.length, 0);
  }
});

test('allows pre-orders and applies the same active discount as the catalog', async () => {
  const { controller, context } = setup({
    stockStatus: 'pre_order', stockQuantity: 0,
    discountPercent: 30, originalPriceCents: 15000, discountEndDate: '2099-01-01',
  });
  assert.equal((await controller.checkout(context())).data.total, 20000);
});

test('rejects totals exceeding the database integer range', async () => {
  const { controller, context, created } = setup({ priceCents: 2_147_483_647 });
  const body = request();
  body.items[0].price = 2_147_483_647;
  assert.equal((await controller.checkout(context(body))).status, 400);
  assert.equal(created.length, 0);
});

test('database failures propagate instead of returning a successful receipt', async () => {
  const { controller, context, documents } = setup();
  documents.create = async () => { throw new Error('Database failure'); };
  await assert.rejects(controller.checkout(context()), /Database failure/);
});

test('only the dedicated checkout route is public; order management remains authenticated', () => {
  assert.equal(routes.find(route => route.path === '/storefront/orders').config.auth, false);
  for (const route of routes.filter(route => route.path.startsWith('/orders'))) {
    assert.notEqual(route.config.auth, false);
  }
  assert.equal(schema.attributes.checkoutRequestHash.private, true);
});
