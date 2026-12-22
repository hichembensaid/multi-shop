const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { strToU8, unzipSync, zipSync } = require('fflate');
const { exportSiteBundle, mergeStyles, parseBundle } = require('../dist/src/utils/site-bundle');

const shop = { documentId: 'doc', slug: 'salma', tenant: 'salma', name: 'Salma', domain: 'salma.tn' };
const siteDir = join(__dirname, '..', '..', 'store', 'src', 'app', 'sites', 'salma');
const strapi = { log: { warn() {}, error() {} } };

process.env.STOREFRONT_URL = 'http://127.0.0.1:9';

test('export puis validation du pack de refonte', { skip: !existsSync(siteDir) }, async () => {
  const zip = await exportSiteBundle(strapi, shop);
  const files = unzipSync(new Uint8Array(zip));
  for (const name of ['manifest.json', 'INSTRUCTIONS-IA.md', 'PROMPT.md', 'photos/LISEZ-MOI.txt', 'site/seed/seed.json', 'site/styles/overrides.css', 'site/styles/header.css', '_reference/shared-styles/base.css', '_reference/templates/pages/home/home.html']) {
    assert.ok(files[name], `${name} manquant`);
  }
  assert.ok(files['_reference/global-styles/themes/hbsbase/layout.css'], 'styles globaux manquants');
  assert.ok(!Object.keys(files).some((n) => n.includes('/vendor/')), 'vendor exclu');
  const report = parseBundle(new Uint8Array(zip), shop);
  assert.deepEqual(report.errors, []);
  assert.equal(report.summary.styles.length, 10);
  assert.ok(report.summary.products > 0);
});

test('un pack d\'une autre boutique, un CSS dangereux et une image absente sont refusés', { skip: !existsSync(siteDir) }, async () => {
  const files = unzipSync(new Uint8Array(await exportSiteBundle(strapi, shop)));
  const seed = JSON.parse(Buffer.from(files['site/seed/seed.json']).toString());
  seed.products[0].image = 'images/absente.webp';
  const broken = zipSync({
    ...files,
    'manifest.json': strToU8(JSON.stringify({ tenant: 'autre' })),
    'site/styles/overrides.css': strToU8('@import url(https://x.test/a.css); .a { color: red;'),
    'site/seed/seed.json': strToU8(JSON.stringify(seed)),
  });
  const { errors } = parseBundle(new Uint8Array(broken), shop);
  assert.ok(errors.some((e) => e.includes('autre')));
  assert.ok(errors.some((e) => e.includes('@import')));
  assert.ok(errors.some((e) => e.includes('accolades')));
  assert.ok(errors.some((e) => e.includes('image introuvable')));
});

test('un dossier racine ajouté au ZIP et les chemins hors périmètre sont gérés', { skip: !existsSync(siteDir) }, async () => {
  const files = unzipSync(new Uint8Array(await exportSiteBundle(strapi, shop)));
  const wrapped = Object.fromEntries(Object.entries(files).map(([name, data]) => [`salma/${name}`, data]));
  wrapped['salma/../evil.txt'] = strToU8('x');
  wrapped['salma/site/styles/inconnu.css'] = strToU8('a{}');
  const report = parseBundle(new Uint8Array(zipSync(wrapped)), shop);
  assert.deepEqual(report.errors, []);
  assert.ok(report.warnings.some((w) => w.includes('inconnu.css')));
});

test('mergeStyles concatene les CSS dans l\'ordre de chargement et ignore les vides', () => {
  const css = mergeStyles({ 'overrides.css': 'b{}', 'tokens.css': 'a{}', 'footer.css': '  ' });
  assert.ok(css.indexOf('a{}') < css.indexOf('b{}'));
  assert.ok(!css.includes('footer.css'));
});
