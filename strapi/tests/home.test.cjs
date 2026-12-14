const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const schema = require('../src/api/home/content-types/home/schema.json');
const factory = require('../dist/src/api/home/controllers/home').default;
const { routes } = require('../dist/src/api/home/routes/home').default;
const { HOME_POPULATE, homeInput, prepareHomePermissions, curateHomeProducts } = require('../dist/src/utils/home-management');
const entityValidator = require(path.join(path.dirname(require.resolve('@strapi/core')), 'services', 'entity-validator', 'index.js'));

const models = { 'api::home.home': { ...schema, uid: 'api::home.home' } };
for (const name of ['home/intro', 'home/hero-slide', 'home/reassurance-item', 'home/banner', 'shared/button']) {
  const uid = name.replace('/', '.');
  models[uid] = { ...require(`../src/components/${name}.json`), uid, modelType: 'component' };
}
const button = { label: 'Voir la boutique', link: '/boutique' };
const editorial = {
  eyebrow: 'Bois massif', title: 'Collection Bois Massif', description: 'Du mobilier de qualite.',
};
const content = () => ({
  popularTerms: [{ label: 'Canapes', link: '/boutique?cat=salon&sub=canapes' }],
  homeIntro: { ...editorial, primaryButton: button, secondaryButton: { label: 'Contact', link: '/contact' } },
  heroSlides: [{
    tone: 'sand', eyebrow: 'Salons', title: 'Un salon accueillant', text: 'Votre interieur.',
    button, image: 1, alt: 'Canape gris', width: 500, height: 375, priority: true,
  }],
  reassuranceItems: [{ icon: 'ti-truck-delivery', title: 'Livraison', text: 'Partout en Tunisie' }],
  banner: { ...editorial, button, image: 2, alt: '' },
  categories: [], flashProducts: [], popularProducts: [], bestSellers: [], featuredProducts: [],
});

test('reuses existing products with four independent optional many-to-many relations', () => {
  assert.equal(schema.kind, 'singleType');
  assert.equal(schema.options.draftAndPublish, true);
  for (const name of ['flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts']) {
    assert.deepEqual(schema.attributes[name], {
      type: 'relation', relation: 'manyToMany', target: 'api::product.product',
    });
  }
  assert.deepEqual(schema.attributes.categories, {
    type: 'relation', relation: 'manyToMany', target: 'api::category.category',
  });
  assert.deepEqual(schema.attributes.popularTerms, {
    type: 'component', component: 'shared.button', repeatable: true,
  });
  assert.deepEqual(routes.filter(route => route.path === '/home').map(({ method, path, config }) => ({ method, path, config })), [
    { method: 'GET', path: '/home', config: { auth: false } },
  ]);
});

test('management routes require distinct authenticated scopes; no public writes', () => {
  assert.deepEqual(routes.filter(route => route.path.startsWith('/manage')).map(({ method, path, config }) => ({ method, path, config })), [
    { method: 'GET', path: '/manage/home', config: { auth: { scope: ['api::home.home.manageFind'] } } },
    { method: 'PUT', path: '/manage/home', config: { auth: { scope: ['api::home.home.manageUpdate'] } } },
    { method: 'POST', path: '/manage/home/publish', config: { auth: { scope: ['api::home.home.publish'] } } },
  ]);
});

test('management whitelist strips audit fields and nested unknowns but preserves native media IDs', () => {
  const input = {
    ...content(), publishedAt: '2020-01-01', documentId: 'attacker', arbitrary: true,
    popularTerms: [{ ...button, id: 99, arbitrary: true }],
    homeIntro: { ...content().homeIntro, id: 99, createdBy: 7, arbitrary: true },
    heroSlides: [{ ...content().heroSlides[0], id: 999, arbitrary: true, button: { ...button, id: 9, bad: true } }],
  };
  const result = homeInput({ getModel: uid => models[uid] }, input);
  assert.equal(result.publishedAt, undefined);
  assert.equal(result.documentId, undefined);
  assert.equal(result.arbitrary, undefined);
  assert.equal(result.homeIntro.id, undefined);
  assert.equal(result.homeIntro.createdBy, undefined);
  assert.equal(result.heroSlides[0].id, undefined);
  assert.deepEqual(result.heroSlides[0].button, button);
  assert.equal(result.heroSlides[0].image, 1);
  assert.deepEqual(result.popularTerms, [button]);
  assert.deepEqual(homeInput({ getModel: uid => models[uid] }, {
    flashProducts: { set: ['offer-document-id'] },
    popularProducts: { set: ['product-document-id'] },
  }), { flashProducts: { set: ['offer-document-id'] }, popularProducts: { set: ['product-document-id'] } });
  assert.deepEqual(homeInput({ getModel: uid => models[uid] }, {
    categories: { set: ['category-document-id'] },
  }), { categories: { set: ['category-document-id'] } });
});

test('management reads ignore query overrides, populate media and sanitize outputs', async () => {
  const { controller, query, queries } = controllerFor(content());
  controller.sanitizeOutput = async home => ({ ...home, sanitized: true });
  controller.transformResponse = (data, meta) => ({ data, meta });
  const result = await controller.manageFind({ query: { status: 'published', populate: '*' }, set() {} });
  assert.equal(queries[0].status, 'draft');
  assert.deepEqual(queries[0].populate, HOME_POPULATE);
  assert.deepEqual(queries[0].populate.categories, { populate: ['parent'] });
  assert.equal(queries[0].populate.popularTerms, true);
  assert.equal(query().status, 'published');
  assert.deepEqual(query().fields, ['publishedAt']);
  assert.equal(result.data.sanitized, true);
  assert.deepEqual(result.meta, { publishedAt: null });
});

test('draft save forces draft status, sanitizes input/output, and never publishes', async () => {
  const calls = [];
  const documents = {
    findFirst: async options => { calls.push(['findFirst', options]); return { documentId: 'home' }; },
    update: async options => { calls.push(['update', options]); return { documentId: 'home' }; },
    findOne: async options => { calls.push(['findOne', options]); return content(); },
    publish: async () => { throw new Error('draft save published'); },
  };
  const controller = factory({ strapi: {
    contentType: () => models['api::home.home'], getModel: uid => models[uid], documents: () => documents,
  } });
  controller.validateInput = async data => { calls.push(['validate', data]); };
  controller.sanitizeInput = async data => { calls.push(['sanitize', data]); return data; };
  controller.sanitizeOutput = async data => data;
  controller.transformResponse = data => ({ data });
  await controller.manageUpdate({
    query: { status: 'published' }, request: { body: { data: { ...content(), publishedAt: '2020-01-01' } } }, set() {},
  });
  const update = calls.find(call => call[0] === 'update')[1];
  assert.equal(update.status, 'draft');
  assert.equal(update.data.publishedAt, undefined);
  assert.equal(calls.find(call => call[0] === 'findOne')[1].status, 'draft');
  assert.ok(calls.find(call => call[0] === 'validate'));
  assert.ok(calls.find(call => call[0] === 'sanitize'));
  const invalid = await controller.manageUpdate({ request: { body: { data: [] } }, badRequest: message => ({ status: 400, message }) });
  assert.equal(invalid.status, 400);
});

test('explicit publication delegates native validation and returns published populated output', async () => {
  const calls = [];
  const controller = factory({ strapi: {
    contentType: () => models['api::home.home'],
    documents: () => ({
      findFirst: async () => ({ documentId: 'home' }),
      publish: async options => { calls.push(['publish', options]); },
      findOne: async options => { calls.push(['findOne', options]); return content(); },
    }),
  } });
  controller.sanitizeOutput = async data => data;
  controller.transformResponse = data => ({ data });
  await controller.publish({ set() {} });
  assert.deepEqual(calls[0], ['publish', { documentId: 'home' }]);
  assert.equal(calls[1][1].status, 'published');
  assert.deepEqual(calls[1][1].populate, HOME_POPULATE);
});

test('Home and upload permissions are idempotent and only inherited by non-public managers', async () => {
  const grants = new Set();
  const deleted = [];
  const permissions = {
    findMany: async options => {
      assert.deepEqual(options.where.action.$in, ['api::setting.setting.update', 'api::product.product.update']);
      return [{ role: { id: 1, type: 'public' } }, { role: { id: 2, type: 'authenticated' } }, { role: { id: 2, type: 'authenticated' } }];
    },
    deleteMany: async options => deleted.push(options),
    findOne: async ({ where }) => grants.has(`${where.role}:${where.action}`),
    create: async ({ data }) => { assert.equal(data.role, 2); grants.add(`${data.role}:${data.action}`); },
  };
  const app = { db: { query: () => permissions } };
  await prepareHomePermissions(app);
  await prepareHomePermissions(app);
  assert.equal(grants.size, 6);
  assert.equal(deleted[0].where.role.type, 'public');
});

test('manual Home seed curation diversifies real furniture categories without duplicate cards', () => {
  const categories = ['elements-de-rangement', 'salons-massif', 'salles-a-manger', 'chambres-a-coucher', 'bureaux', 'chambres-d-enfant', 'chaises', 'tables'];
  const products = categories.flatMap(category => Array.from({ length: 3 }, (_, i) => ({
    documentId: `${category}-${i}`, categories: [{ slug: 'child', parent: { slug: category } }],
  })));
  const curated = curateHomeProducts(products);
  assert.deepEqual(curated.popularProducts.map(id => id.replace(/-\d$/, '')), ['salons-massif', 'salles-a-manger', 'chambres-a-coucher', 'bureaux']);
  assert.deepEqual(curated.bestSellers.map(id => id.replace(/-\d$/, '')), ['bureaux', 'salons-massif', 'salles-a-manger', 'elements-de-rangement']);
  assert.deepEqual(curated.featuredProducts.map(id => id.replace(/-\d$/, '')), ['chambres-d-enfant', 'chaises', 'tables']);
  assert.equal(new Set(Object.values(curated).flat()).size, 11);
});

test('seed curation falls back safely for a small catalogue and missing category families', () => {
  assert.deepEqual(curateHomeProducts([]), { popularProducts: [], bestSellers: [], featuredProducts: [] });
  const products = [{ documentId: 'only', categories: [{ slug: 'custom-furniture' }] }];
  assert.deepEqual(curateHomeProducts(products), { popularProducts: ['only'], bestSellers: ['only'], featuredProducts: ['only'] });
});

test('curation prefers recognizable furniture over accessories in broad catalogue categories', () => {
  const products = [
    { documentId: 'cabinet', title: 'Argentière 2 portes', categories: [{ slug: 'salles-a-manger' }] },
    { documentId: 'dining-table', title: 'Table à manger avec 6 chaises', categories: [{ slug: 'salles-a-manger' }] },
    { documentId: 'chair-part', title: 'Bip roulant', categories: [{ slug: 'chaises' }] },
    { documentId: 'chair', title: 'Chaise confortable', categories: [{ slug: 'chaises' }] },
    { documentId: 'bookshelf', title: 'Bibliothèque ASTRO', categories: [{ slug: 'tables' }] },
    { documentId: 'table', title: 'Table basse', categories: [{ slug: 'tables' }] },
  ];
  const selected = curateHomeProducts(products);
  assert.equal(selected.popularProducts[0], 'dining-table');
});

test('Strapi publication validation enforces fields, bounds and repeatable slides', async () => {
  const previous = global.strapi;
  global.strapi = {
    getModel: uid => models[uid],
    db: { query: () => ({ count: async ({ where }) => where.id.$in.length }) },
  };
  try {
    const validate = data => entityValidator.validateEntityCreation(models['api::home.home'], data, { strictRelations: true });
    await validate(content());
    const invalidChanges = [
      data => { delete data.homeIntro; },
      data => { data.homeIntro.title = '  '; },
      data => { data.homeIntro.description = '  '; },
      data => { delete data.homeIntro.primaryButton; },
      data => { data.homeIntro.primaryButton = { ...button, label: 'a'.repeat(81) }; },
      data => { data.heroSlides = []; },
      data => { data.heroSlides[0].tone = 'unknown'; },
      data => { data.heroSlides[0].width = 0; },
      data => { data.heroSlides[0].height = 1.5; },
      data => { delete data.heroSlides[0].image; },
      data => { data.heroSlides[0].alt = ''; },
      data => { data.heroSlides[0].priority = 'invalid'; },
      data => { data.reassuranceItems[0].icon = 'ti-truck extra-class'; },
      data => { data.banner.description = 'a'.repeat(1001); },
      data => { data.banner.button = { ...button, link: 'javascript:alert(1)' }; },
      data => { data.popularTerms[0].label = ' '; },
      data => { data.popularTerms[0].label = 'a'.repeat(81); },
      data => { delete data.popularTerms[0].link; },
      data => { data.popularTerms[0].link = '//example.com'; },
      data => { data.popularTerms[0].link = 'javascript:alert(1)'; },
      data => { data.popularTerms[0].link = `/${'a'.repeat(2048)}`; },
    ];
    for (const change of invalidChanges) {
      const data = structuredClone(content());
      change(data);
      await assert.rejects(validate(data), undefined, change.toString());
    }
    const optional = content();
    delete optional.reassuranceItems;
    delete optional.popularTerms;
    delete optional.banner.alt;
    await validate(optional);
    await validate({ ...content(), popularTerms: [] });
    // Native Draft & Publish intentionally permits incomplete editorial drafts.
    await entityValidator.validateEntityCreation(models['api::home.home'], { heroSlides: [] }, { isDraft: true });
  } finally {
    global.strapi = previous;
  }
});

test('button destination validation supports internal and HTTP(S) links only', () => {
  const pattern = new RegExp(models['shared.button'].attributes.link.regex);
  for (const url of ['/', '/boutique?cat=salons#collection', 'https://example.com/collection', 'http://localhost:4200/contact'])
    assert.equal(pattern.test(url), true, url);
  for (const url of ['//example.com', 'assets/page', 'javascript:alert(1)', 'https://', '/bad path', '/\\example.com'])
    assert.equal(pattern.test(url), false, url);
});

function controllerFor(home) {
  let query;
  const queries = [];
  const controller = factory({ strapi: {
    contentType: () => ({ ...schema, uid: 'api::home.home' }),
    documents: uid => {
      assert.equal(uid, 'api::home.home');
      return { findFirst: async options => { query = options; queries.push(options); return home; } };
    },
  } });
  return { controller, query: () => query, queries };
}

test('public reads force published status and populated editorial content and active products', async () => {
  const root = { slug: 'salons', isActive: true, publishedAt: '2026-01-01' };
  const visible = {
    slug: 'canape', categories: [root],
    priceCents: 8000, originalPriceCents: 10000, discountPercent: 20, discountEndDate: '2000-01-01',
  };
  const { controller, query } = controllerFor({
    id: 1, documentId: 'home', ...content(), createdBy: { email: 'private' },
    popularProducts: [
      visible,
      { ...visible, slug: 'no-category', categories: [] },
      { ...visible, slug: 'hidden-parent', categories: [{ ...root, parent: { isActive: false, publishedAt: '2026-01-01' } }] },
      { ...visible, slug: 'draft-parent', categories: [{ ...root, parent: { isActive: true, publishedAt: null } }] },
    ],
    flashProducts: [visible], bestSellers: [visible], featuredProducts: [visible],
  });
  const result = await controller.find({ query: { status: 'draft', populate: '*', filters: {} } });
  assert.equal(query().status, 'published');
  assert.equal(query().populate.popularTerms, true);
  assert.deepEqual(result.data.popularTerms, content().popularTerms);
  assert.deepEqual(query().populate.homeIntro.populate, ['primaryButton', 'secondaryButton']);
  assert.deepEqual(query().populate.heroSlides.populate.image.fields, ['url', 'width', 'height']);
  for (const name of ['flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts']) {
    assert.deepEqual(query().populate[name].filters, { publishedAt: { $notNull: true }, isActive: true });
    assert.equal(query().populate[name].populate.categories.filters.isActive, true);
    assert.equal(result.data[name][0].priceCents, 10000);
    assert.equal(result.data[name][0].discountPercent, 0);
  }
  assert.deepEqual(result.data.popularProducts.map(product => product.slug), ['canape']);
  assert.equal(result.data.createdBy, undefined);
});

test('an unpublished or missing Home returns an explicit 404', async () => {
  const { controller } = controllerFor(null);
  const result = await controller.find({
    query: {}, notFound: message => ({ status: 404, message }),
  });
  assert.equal(result.status, 404);
});

test('public Home categories preserve selection order and exclude unreachable parent branches', async () => {
  const root = { documentId: 'salons', slug: 'salons', name: 'Salons', isActive: true, publishedAt: '2026-01-01', parent: null };
  const child = { ...root, documentId: 'canapes', slug: 'canapes', name: 'Canapes', parent: root };
  const { controller, query } = controllerFor({
    id: 1, documentId: 'home', ...content(),
    categories: [
      child, root,
      { ...root, slug: '' },
      { ...child, documentId: 'inactive-parent', parent: { ...root, isActive: false } },
      { ...child, documentId: 'draft-parent', parent: { ...root, publishedAt: null } },
      { ...child, documentId: 'deep-category', parent: child },
    ],
  });
  const result = await controller.find({ query: { filters: {}, populate: '*' } });
  assert.deepEqual(result.data.categories.map(category => category.documentId), ['canapes', 'salons']);
  assert.deepEqual(query().populate.categories.filters, { publishedAt: { $notNull: true }, isActive: true });
  assert.ok(query().populate.categories.populate.parent.populate.parent);
});
