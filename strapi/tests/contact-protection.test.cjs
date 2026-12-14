const assert = require('node:assert/strict');
const test = require('node:test');
const { createHash } = require('node:crypto');
const {
  ContactRateLimiter, ContactProofVerifier, ContactProtectionError,
  contactClientIp, isContactPath, CHALLENGE_TTL_MS,
} = require('../dist/src/utils/contact-protection');
const guardFactory = require('../dist/src/middlewares/contact-guard').default;

function solve(challenge) {
  let counter = 0;
  while (createHash('sha256').update(`${challenge.token}:${counter}`).digest().readUInt16BE(0) >= 4) counter++;
  return { token: challenge.token, counter };
}

test('enforces independent per-client and global limits and expires windows', () => {
  const limiter = new ContactRateLimiter(2, 4, 10_000);
  assert.equal(limiter.take('a', 0), 0);
  assert.equal(limiter.take('a', 1), 0);
  assert.equal(limiter.take('a', 2), 10);
  assert.equal(limiter.take('b', 3), 0);
  assert.equal(limiter.take('c', 4), 10);
  assert.equal(limiter.take('a', 10_001), 0);
});

test('proofs are signed, bound to the peer, expire and cannot be reused', () => {
  const verifier = new ContactProofVerifier('test-secret');
  const now = Date.now();
  const proof = solve(verifier.issue('client', now));
  assert.throws(() => verifier.consume(proof, 'other', now), ContactProtectionError);
  assert.throws(() => new ContactProofVerifier('other-secret').consume(proof, 'client', now), ContactProtectionError);
  assert.throws(() => verifier.consume(proof, 'client', now + CHALLENGE_TTL_MS), ContactProtectionError);
  verifier.consume(proof, 'client', now + 1);
  assert.throws(() => verifier.consume(proof, 'client', now + 2), ContactProtectionError);
  for (const invalid of [null, [], {}, { token: proof.token, counter: -1 }, { token: proof.token, counter: 0.5 },
    { token: proof.token, counter: 2_000_001 }, { token: 'x'.repeat(1000), counter: 0 }]) {
    assert.throws(() => verifier.consume(invalid, 'client', now), ContactProtectionError);
  }
  assert.throws(() => new ContactProofVerifier(''), /signing key/);
});

test('rejects validly signed tokens without the required work', () => {
  const verifier = new ContactProofVerifier('test-secret');
  const challenge = verifier.issue('client');
  let counter = 0;
  while (createHash('sha256').update(`${challenge.token}:${counter}`).digest().readUInt16BE(0) < 4) counter++;
  assert.throws(() => verifier.consume({ token: challenge.token, counter }, 'client'), ContactProtectionError);
});

test('ignores forged forwarded headers from remote peers and normalizes IPv4', () => {
  const ctx = (peer, header) => ({ req: { socket: { remoteAddress: peer } }, get: () => header });
  assert.equal(contactClientIp(ctx('198.51.100.5', '203.0.113.1')), '198.51.100.5');
  assert.equal(contactClientIp(ctx('::ffff:198.51.100.5', '203.0.113.1')), '198.51.100.5');
  assert.equal(contactClientIp(ctx('127.0.0.1', '203.0.113.1')), '203.0.113.1');
  assert.equal(contactClientIp(ctx('127.0.0.1', 'not-an-ip')), '127.0.0.1');
});

function context(overrides = {}) {
  const headers = { 'content-type': 'application/json', 'content-length': '100' };
  const responseHeaders = {};
  return {
    path: '/api/storefront/messages', method: 'POST',
    req: { socket: { remoteAddress: '198.51.100.1' }, destroy() {} },
    res: { headersSent: false, writeHead() {}, end() {} },
    get: key => headers[key] ?? '',
    is: type => headers['content-type'] === type,
    set: (key, value) => { responseHeaders[key] = value; },
    throw: (status, message) => { throw Object.assign(new Error(message), { status }); },
    headers, responseHeaders, ...overrides,
  };
}
const guard = () => guardFactory({}, { strapi: { log: { warn() {} } } });

test('guard rejects unsuitable bodies before parsing, without affecting other APIs', async () => {
  for (const [headers, expected] of [
    [{ 'content-length': '16385' }, 413], [{ 'content-length': '' }, 411],
    [{ 'content-type': 'multipart/form-data' }, 415], [{ 'content-encoding': 'gzip' }, 415],
  ]) {
    const ctx = context(); Object.assign(ctx.headers, headers);
    await assert.rejects(guard()(ctx, () => assert.fail('must not parse body')), { status: expected });
  }
  let passed = 0;
  await guard()(context({ path: '/api/upload' }), async () => { passed++; });
  await guard()(context({ method: 'OPTIONS' }), async () => { passed++; });
  assert.equal(passed, 2);
  assert.equal(isContactPath('/api/storefront/messages/'), true);
  assert.equal(isContactPath('/API/storefront/messages/challenge'), true);
});

test('guard limits direct submissions and returns Retry-After without running the controller', async () => {
  const middleware = guard();
  let passed = 0;
  for (let index = 0; index < 6; index++) {
    const ctx = context();
    await middleware(ctx, async () => { passed++; });
    if (index === 5) {
      assert.equal(ctx.status, 429);
      assert.ok(Number(ctx.responseHeaders['Retry-After']) > 0);
    }
  }
  assert.equal(passed, 5);
});

test('guard bounds simultaneous requests and releases slots after failure', async () => {
  const middleware = guard();
  const pending = [];
  const releases = [];
  for (let index = 0; index < 16; index++) {
    const ctx = context({ req: { socket: { remoteAddress: `198.51.100.${index}` }, destroy() {} } });
    pending.push(middleware(ctx, () => new Promise(resolve => releases.push(resolve))));
  }
  const rejected = context({ req: { socket: { remoteAddress: '203.0.113.1' }, destroy() {} } });
  await middleware(rejected, () => assert.fail('capacity must be bounded'));
  assert.equal(rejected.status, 429);
  releases.forEach(release => release());
  await Promise.all(pending);
  await assert.rejects(middleware(context(), async () => { throw new Error('expected'); }), /expected/);
  await middleware(context(), async () => {});
});
