const assert = require('node:assert/strict');
const test = require('node:test');
const { resolveShop, hostBelongsToShop } = require('../dist/src/utils/shop-context');
const { shopOrigins } = require('../dist/src/utils/cors-origins');

const shops = [
  { id: 1, slug: 'default', isDefault: true, shopStatus: 'active', tenant: 'default' },
  { id: 2, slug: 'lartdumeuble', subdomain: 'lartdumeuble', domain: 'lart-du-meuble.tn', shopStatus: 'active', tenant: 'lart' },
  { id: 3, slug: 'autre', subdomain: 'autre', shopStatus: 'active', tenant: 'autre' },
];

function fakeStrapi() {
  const match = (shop, filters = {}) => Object.entries(filters).every(([key, value]) =>
    key === '$or' ? value.some((condition) => match(shop, condition)) : shop[key] === value);
  return {
    documents: () => ({ findFirst: async ({ filters }) => shops.find((shop) => match(shop, filters)) ?? null }),
    db: { query: () => ({ findOne: async () => null }) },
  };
}

const resolve = async (headers, env = {}) => {
  const previous = { ...process.env };
  Object.assign(process.env, { NODE_ENV: 'production', SHOP_BASE_DOMAINS: 'lart-du-meuble.tn,localhost' }, env);
  try {
    return (await resolveShop(fakeStrapi(), { request: { headers }, state: {} }))?.tenant;
  } finally {
    process.env = previous;
  }
};

test('un visiteur ne peut pas viser une autre boutique avec x-shop-slug', async () => {
  const headers = { host: 'api.lart-du-meuble.tn', 'x-shop-slug': 'autre', origin: 'https://www.lart-du-meuble.tn' };
  assert.equal(await resolve(headers), 'default');
});

test('x-shop-slug est accepté quand l\'Origin appartient à la boutique', async () => {
  const headers = { host: 'api.lart-du-meuble.tn', 'x-shop-slug': 'lartdumeuble', origin: 'https://www.lart-du-meuble.tn' };
  assert.equal(await resolve(headers), 'lart');
  assert.equal(await resolve({ ...headers, origin: 'http://lartdumeuble.localhost:4200' }), 'lart');
});

test('x-shop-slug sans Origin ni clé interne est ignoré en production', async () => {
  assert.equal(await resolve({ host: 'api.lart-du-meuble.tn', 'x-shop-slug': 'autre' }, { INTERNAL_API_KEY: 'secret' }), 'default');
  assert.equal(await resolve({ host: 'api.lart-du-meuble.tn', 'x-shop-slug': 'autre', 'x-internal-key': 'faux' }, { INTERNAL_API_KEY: 'secret' }), 'default');
});

test('un appel interne avec la bonne clé peut choisir la boutique', async () => {
  const headers = { host: 'localhost:1337', 'x-shop-slug': 'autre', 'x-internal-key': 'secret' };
  assert.equal(await resolve(headers, { INTERNAL_API_KEY: 'secret' }), 'autre');
  assert.equal(await resolve({ host: 'localhost:1337', 'x-forwarded-host': 'lart-du-meuble.tn', 'x-internal-key': 'secret' }, { INTERNAL_API_KEY: 'secret' }), 'lart');
});

test('x-forwarded-host est ignoré sans clé interne', async () => {
  assert.equal(await resolve({ host: 'api.lart-du-meuble.tn', 'x-forwarded-host': 'autre.lart-du-meuble.tn' }), 'default');
});

test('le host d\'une boutique reste résolu par domaine et sous-domaine', async () => {
  assert.equal(await resolve({ host: 'lart-du-meuble.tn' }), 'lart');
  assert.equal(await resolve({ host: 'autre.lart-du-meuble.tn' }), 'autre');
});

test('hostBelongsToShop et origines CORS', () => {
  process.env.SHOP_BASE_DOMAINS = 'lart-du-meuble.tn';
  assert.equal(hostBelongsToShop(shops[1], 'www.lart-du-meuble.tn'), true);
  assert.equal(hostBelongsToShop(shops[1], 'autre.lart-du-meuble.tn'), false);
  assert.equal(hostBelongsToShop(shops[1], ''), false);
  const origins = shopOrigins([shops[1]], true);
  assert.deepEqual(origins.sort(), ['https://lart-du-meuble.tn', 'https://lartdumeuble.lart-du-meuble.tn', 'https://www.lart-du-meuble.tn']);
  delete process.env.SHOP_BASE_DOMAINS;
});
