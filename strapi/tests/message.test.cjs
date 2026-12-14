const assert = require('node:assert/strict');
const test = require('node:test');
const { parseContactMessage, ContactMessageError } = require('../dist/src/utils/contact-message');
const factory = require('../dist/src/api/message/controllers/message').default;
const { routes } = require('../dist/src/api/message/routes/message').default;
const { prepareMessagePermissions } = require('../dist/src/utils/message-permissions');
const schema = require('../src/api/message/content-types/message/schema.json');
const { ContactProofVerifier } = require('../dist/src/utils/contact-protection');
const { createHash } = require('node:crypto');
const proofVerifier = new ContactProofVerifier('test-signing-key');

function proof() {
  const challenge = proofVerifier.issue('198.51.100.1');
  let counter = 0;
  while (createHash('sha256').update(`${challenge.token}:${counter}`).digest().readUInt16BE(0) >= 4) counter++;
  return { token: challenge.token, counter };
}

const body = () => ({
  name: ' Test Client ', email: ' client@example.com ', topic: 'order',
  url: 'https://example.com/order', message: ' Bonjour ',
  isRead: true, createdAt: '2000-01-01', extra: 'ignored', proof: proof(),
});

function setup() {
  const created = [];
  const documents = {
    create: async ({ data }) => {
      const row = { ...data, documentId: 'message-doc' };
      created.push(row);
      return row;
    },
    findOne: async ({ documentId }) => created.find(row => row.documentId === documentId),
    update: async ({ documentId, data }) => {
      const row = created.find(row => row.documentId === documentId);
      Object.assign(row, data);
      return row;
    },
  };
  const controller = factory({ strapi: {
    contentType: () => ({ ...schema, uid: 'api::message.message' }),
    documents: () => documents,
    config: { get: () => ['test-signing-key'] },
  } });
  controller.sanitizeOutput = async row => row;
  const context = value => ({
    request: { body: value }, params: { id: 'message-doc' }, query: {}, state: {},
    badRequest: message => ({ status: 400, message }),
    notFound: message => ({ status: 404, message }),
    req: { socket: { remoteAddress: '198.51.100.1' } },
    get: () => '', set: () => {},
  });
  return { controller, documents, context, created };
}

test('validates contact fields, trims values and ignores injected read/date fields', () => {
  assert.deepEqual(parseContactMessage(body()), {
    name: 'Test Client', email: 'client@example.com', topic: 'order',
    url: 'https://example.com/order', message: 'Bonjour', isRead: false,
  });
  for (const invalid of [
    null, [], { ...body(), name: ' ' }, { ...body(), message: ' ' },
    { ...body(), email: 'invalid' }, { ...body(), topic: 'unknown' },
    { ...body(), url: 'javascript:alert(1)' }, { ...body(), url: 'https://' },
    { ...body(), url: 'https://example.com/a b' }, { ...body(), name: 'a'.repeat(101) },
    { ...body(), email: 'a'.repeat(121) }, { ...body(), message: 'a'.repeat(2001) },
    { ...body(), url: 'https://example.com/' + 'a'.repeat(300) },
  ]) assert.throws(() => parseContactMessage(invalid), ContactMessageError);
  const optional = body();
  delete optional.url;
  assert.equal(parseContactMessage(optional).url, '');
});

test('public submission saves an unread message and exposes only a receipt', async () => {
  const { controller, context, created } = setup();
  const ctx = context(body());
  assert.deepEqual(await controller.submit(ctx), { data: { documentId: 'message-doc' } });
  assert.equal(ctx.status, 201);
  assert.equal(created[0].isRead, false);
  assert.equal(created[0].message, 'Bonjour');
  assert.equal(created[0].createdAt, undefined);
  assert.equal((await controller.submit(context({}))).status, 400);
  assert.equal(created.length, 1);
});

test('markRead persists consultation idempotently and reports missing messages', async () => {
  const { controller, context, created } = setup();
  assert.equal((await controller.markRead(context())).status, 404);
  await controller.submit(context(body()));
  const detail = await controller.markRead(context());
  assert.equal(detail.data.isRead, true);
  assert.equal(created[0].isRead, true);
  await controller.markRead(context());
  assert.equal(created.length, 1);
});

test('only submitting and its challenge are public; consultation requires permissions', () => {
  assert.equal(schema.options.draftAndPublish, false);
  assert.equal(schema.attributes.isRead.default, false);
  assert.deepEqual(routes.filter(route => route.config.auth === false).map(route => route.path),
    ['/storefront/messages/challenge', '/storefront/messages']);
  for (const route of routes.filter(route => route.path.startsWith('/messages'))) {
    assert.deepEqual(route.config.auth, {});
  }
});

test('submission rejects missing proofs, filled honeypots and concurrent replay without saving', async () => {
  const { controller, context, created } = setup();
  assert.equal((await controller.submit(context({ ...body(), proof: undefined }))).status, 400);
  assert.equal((await controller.submit(context({ ...body(), website: 'spam' }))).status, 400);
  assert.equal(created.length, 0);
  const request = body();
  const results = await Promise.all([controller.submit(context(request)), controller.submit(context(request))]);
  assert.equal(created.length, 1);
  assert.equal(results.filter(result => result.status === 400).length, 1);
});

test('copies message permissions only to existing non-public order managers, once', async () => {
  const created = [];
  const permissions = {
    findMany: async () => [{ role: { id: 1, type: 'public' } }, { role: { id: 2, type: 'manager' } }],
    findOne: async ({ where }) => created.find(row => row.action === where.action && row.role === where.role),
    create: async ({ data }) => { created.push(data); },
  };
  const strapi = { db: { query: () => permissions } };
  await prepareMessagePermissions(strapi);
  await prepareMessagePermissions(strapi);
  assert.equal(created.length, 3);
  assert.ok(created.every(row => row.role === 2));
  assert.deepEqual(created.map(row => row.action), [
    'api::message.message.find', 'api::message.message.findOne', 'api::message.message.markRead',
  ]);
});
