const assert = require('node:assert/strict');
const test = require('node:test');
const controllerFactory = require('../dist/src/api/page/controllers/page').default;
const { routes } = require('../dist/src/api/page/routes/page').default;
const schema = require('../src/api/page/content-types/page/schema.json');

const active = { id: 1, documentId: 'active-doc', slug: 'active', title: 'Active page', isActive: true };
const hidden = { id: 2, documentId: 'hidden-doc', slug: 'hidden', title: 'Hidden page', isActive: false };

function setup(rows = [active, hidden]) {
  const listQueries = [];
  const navigationQueries = [];
  const matches = (entry, filters = {}) =>
    (filters.isActive === undefined || entry.isActive === filters.isActive)
    && (!filters.$or || filters.$or.some(condition => Object.entries(condition).every(([key, value]) =>
      typeof value === 'object'
        ? entry[key].toLowerCase().includes(value.$containsi.toLowerCase())
        : entry[key] === value)));
  const controller = controllerFactory({ strapi: {
    contentType: () => ({ ...schema, uid: 'api::page.page' }),
    documents: () => ({
      findMany: async query => {
        listQueries.push(query);
        return rows.filter(entry => matches(entry, query.filters)).slice(query.start, query.start + query.limit);
      },
      count: async ({ filters }) => rows.filter(entry => matches(entry, filters)).length,
    }),
    db: { query: () => ({
      findMany: async query => {
        navigationQueries.push(query);
        return rows.filter(entry => matches(entry, query.where)).map(entry =>
          Object.fromEntries(query.select.map(field => [field, entry[field]])));
      },
      findOne: async ({ where }) => rows.find(entry =>
        matches(entry, where) && (where.id === undefined || where.id === entry.id)) ?? null,
    }) },
  } });
  const context = (query = {}, id = 'hidden') => ({
    query, params: { id }, state: {},
    notFound: message => ({ status: 404, message }),
  });
  return { controller, context, listQueries, navigationQueries };
}

test('public listing excludes inactive pages even with caller-supplied filters or user state', async () => {
  const { controller, context } = setup();
  const ctx = context({ filters: { isActive: false } });
  ctx.state.user = { id: 1 };
  const result = await controller.find(ctx);
  assert.deepEqual(result.data, [active]);
  assert.equal(result.meta.pagination.total, 1);
});

test('management listing keeps inactive pages and counts them in pagination', async () => {
  const { controller, context, listQueries } = setup();
  const result = await controller.manageFind(context({ pagination: { page: 2, pageSize: 1 } }));
  assert.deepEqual(result.data, [hidden]);
  assert.deepEqual(result.meta.pagination, { page: 2, pageSize: 1, pageCount: 2, total: 2 });
  assert.equal(listQueries[0].filters.isActive, undefined);
});

test('management search finds a hidden page by title or slug without losing totals', async () => {
  const { controller, context } = setup();
  for (const search of ['hidden', 'Hidden page']) {
    const result = await controller.manageFind(context({ _q: ` ${search} ` }));
    assert.deepEqual(result.data, [hidden]);
    assert.equal(result.meta.pagination.total, 1);
    assert.equal((await controller.find(context({ _q: search }))).meta.pagination.total, 0);
  }
});

test('public detail never returns an inactive page by slug, documentId or numeric id', async () => {
  const { controller, context } = setup();
  for (const id of ['hidden', 'hidden-doc', '2']) {
    assert.equal((await controller.findOne(context({}, id))).status, 404);
  }
  assert.deepEqual((await controller.findOne(context({}, 'active'))).data, active);
});

test('management detail allows loading and editing inactive pages by every identifier', async () => {
  const { controller, context } = setup();
  for (const id of ['hidden', 'hidden-doc', '2']) {
    assert.deepEqual((await controller.manageFindOne(context({}, id))).data, hidden);
  }
  assert.equal((await controller.manageFindOne(context({}, 'missing'))).status, 404);
});

test('management reads require native authentication and the existing page editing permission', () => {
  for (const path of ['/manage/pages', '/manage/pages/:id']) {
    const route = routes.find(route => route.method === 'GET' && route.path === path);
    assert.ok(route);
    assert.deepEqual(route.config.auth, { scope: ['api::page.page.update'] });
  }
  for (const path of ['/pages', '/pages/navigation', '/pages/:id']) {
    assert.equal(routes.find(route => route.method === 'GET' && route.path === path).config.auth, false);
  }
});

test('public navigation only projects active slugs and ignores caller filters, fields and pagination', async () => {
  const { controller, context, navigationQueries } = setup();
  const result = await controller.navigation(context({
    filters: { isActive: false }, fields: ['content'], pagination: { pageSize: 1 }, populate: '*',
  }));
  assert.deepEqual(result, { data: ['active'] });
  assert.deepEqual(navigationQueries, [{
    where: { isActive: true }, select: ['slug'], orderBy: { slug: 'asc' },
  }]);
  assert.ok(routes.findIndex(route => route.path === '/pages/navigation')
    < routes.findIndex(route => route.path === '/pages/:id'));
});

test('public navigation is exhaustive and handles empty or missing slugs', async () => {
  const pages = Array.from({ length: 125 }, (_, id) => ({ ...active, id, slug: `page-${id}` }));
  const { controller } = setup([...pages, hidden, { ...active, slug: '' }, { ...active, slug: null }]);
  assert.deepEqual((await controller.navigation()).data, pages.map(page => page.slug));
  assert.deepEqual(await setup([hidden]).controller.navigation(), { data: [] });
});
