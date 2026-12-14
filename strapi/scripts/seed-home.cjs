'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const uid = 'api::home.home';
const populate = {
  popularTerms: true,
  homeIntro: { populate: ['primaryButton', 'secondaryButton'] },
  heroSlides: { populate: ['button', 'image'] }, reassuranceItems: true,
  banner: { populate: ['button', 'image'] },
  categories: true, flashProducts: true, popularProducts: true, bestSellers: true, featuredProducts: true,
};

async function verify(base) {
  const response = await fetch(new URL('/api/home', base));
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.ok(data.homeIntro.title);
  assert.equal(data.heroSlides.length, 3);
  assert.equal(data.reassuranceItems.length, 3);
  for (const key of ['popularProducts', 'bestSellers', 'featuredProducts']) assert.ok(data[key].length > 0, key);
  const images = [...data.heroSlides.map(slide => slide.image), data.banner.image];
  for (const image of images) {
    const media = await fetch(new URL(image.url, base));
    assert.equal(media.status, 200, image.url);
    assert.match(media.headers.get('content-type') || '', /^image\//);
    assert.ok((await media.arrayBuffer()).byteLength > 0);
  }
  console.log(`Public Home verified: ${data.heroSlides.length} slides, ${data.reassuranceItems.length} reassurances, product selections ${data.popularProducts.length}/${data.bestSellers.length}/${data.featuredProducts.length}, ${images.length} media responses.`);
}

async function main() {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf('--base-url');
  const base = baseIndex >= 0 ? args[baseIndex + 1] : 'http://localhost:1337';
  if (args.includes('--verify')) return verify(base);
  assert.ok(args.includes('--fill'), 'Use --verify or --fill --backup-dir <project directory>. Existing Home is preserved unless --replace is explicit.');
  const backupIndex = args.indexOf('--backup-dir');
  assert.ok(backupIndex >= 0 && args[backupIndex + 1], 'A backup directory is required.');
  const backupDir = path.resolve(args[backupIndex + 1]);
  assert.ok(backupDir.startsWith(root + path.sep), 'Keep backups inside the Strapi project (ignored directory).');
  fs.mkdirSync(backupDir, { recursive: true });
  process.chdir(root);
  const { createStrapi } = require('@strapi/strapi');
  const { prepareHomePermissions, curateHomeProducts } = require(path.join(root, 'dist', 'src', 'utils', 'home-management.js'));
  const coreDir = path.dirname(require.resolve('@strapi/core/package.json'));
  const { transformContentTypesToModels } = require(path.join(coreDir, 'dist', 'utils', 'transform-content-types-to-models.js'));
  const app = createStrapi({ appDir: root, distDir: path.join(root, 'dist') });
  try {
    await app.register();
    assert.equal(app.config.get('database.connection.client'), 'sqlite');
    await app.db.init({
      models: [
        ...transformContentTypesToModels([...Object.values(app.contentTypes), ...Object.values(app.components)], app.db.metadata.identifiers),
        ...app.get('models').get(),
      ],
    });
    const previous = await app.db.query(uid).findMany({ populate });
    if (previous.length && !args.includes('--replace')) {
      console.log('Home already exists; preserved. Use explicit --replace to replace and publish it.');
      return;
    }
    const backupFile = path.join(backupDir, `home-before-fill-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(backupFile, JSON.stringify({ createdAt: new Date().toISOString(), homes: previous }, null, 2), { flag: 'wx' });
    assert.equal(JSON.parse(fs.readFileSync(backupFile, 'utf8')).homes.length, previous.length);
    console.log(`Home backup saved: ${backupFile} (${previous.length} versions).`);

    const products = await app.documents('api::product.product').findMany({
      status: 'published', filters: { isActive: true }, populate: { categories: { populate: ['parent'] } },
      sort: ['slug:asc'], limit: 1000,
    });
    const visible = products.filter(product => product.categories?.some(category =>
      category.isActive && category.publishedAt && (!category.parent || (category.parent.isActive && category.parent.publishedAt))));
    assert.ok(visible.length, 'No publicly visible existing products; refusing to seed empty relations.');
    const original = file => execFileSync('git', ['show', `HEAD:${file}`], { cwd: path.dirname(root), encoding: 'utf8' });
    const homeTs = original('store/src/app/pages/home/home.ts');
    const homeHtml = original('store/src/app/pages/home/home.html');
    const heroSource = homeTs.match(/heroSlides: HeroSlide\[\] = (\[[\s\S]*?\n  \]);/);
    const reassuranceSource = homeTs.match(/readonly reassurance = (\[[\s\S]*?\n  \]);/);
    assert.ok(heroSource && reassuranceSource, 'Original Home source changed; review seed extractor.');
    // These literals are read from the trusted local Git revision, never API input.
    const heroes = Function(`"use strict"; return (${heroSource[1]});`)();
    const reassuranceItems = Function(`"use strict"; return (${reassuranceSource[1]});`)();
    const intro = homeHtml.match(/<section class="container home-intro"[\s\S]*?<\/section>/)[0];
    const banner = homeHtml.match(/<section class="container" aria-labelledby="home-cta-title">[\s\S]*?<\/section>/)[0];
    const text = (source, tag) => source.match(new RegExp(`<${tag}[^>]*>([^<]+)<\\/${tag}>`))[1];
    const button = (source, index = 0) => {
      const buttons = [...source.matchAll(/<a[^>]*routerLink="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
      return { label: buttons[index][2].replace(/<[^>]*>/g, '').trim(), link: buttons[index][1] };
    };
    const provider = require('@strapi/provider-upload-local').init({});
    const sharp = require('sharp');
    const addedPaths = [];
    async function media(relative) {
      const source = path.join(root, '..', 'store', 'public', ...relative.split('/'));
      const buffer = fs.readFileSync(source);
      const hash = `home_${crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 24)}`;
      const ext = path.extname(source);
      const url = `/uploads/${hash}${ext}`;
      const current = await app.db.query('plugin::upload.file').findOne({ where: { hash } });
      if (current) {
        assert.equal(current.url, url);
        assert.ok(fs.existsSync(path.join(root, 'public', 'uploads', `${hash}${ext}`)));
        return current.id;
      }
      const destination = path.join(root, 'public', 'uploads', `${hash}${ext}`);
      assert.ok(!fs.existsSync(destination), 'Unregistered Home file already exists; refusing to overwrite.');
      const dimensions = await sharp(buffer).metadata();
      const file = { name: `Home ${path.basename(source)}`, hash, ext, mime: ext === '.png' ? 'image/png' : 'image/jpeg', size: buffer.length / 1000, buffer };
      await provider.upload(file);
      addedPaths.push(destination);
      const { buffer: unused, ...stored } = file;
      const saved = await app.db.query('plugin::upload.file').create({
        data: { ...stored, width: dimensions.width, height: dimensions.height, provider: 'local', formats: null },
      });
      return saved.id;
    }
    try {
      await app.db.transaction(async ({ trx }) => {
        const tables = (await trx('sqlite_master').select('name').where({ type: 'table' }))
          .map(table => table.name)
          .filter(name => !name.startsWith('sqlite_') && !/^homes(?:_|$)|^components_home_|^components_shared_buttons(?:_|$)|^files(?:_|$)|^up_permissions(?:_|$)/.test(name)).sort();
        async function fingerprint() {
          const hash = crypto.createHash('sha256');
          for (const table of tables) hash.update(table).update(JSON.stringify((await trx(table).select('*')).map(row => JSON.stringify(row)).sort()));
          return hash.digest('hex');
        }
        const before = await fingerprint();
        const heroSlides = [];
        for (const hero of heroes) {
          const { cta, image, ...data } = hero;
          heroSlides.push({ ...data, priority: !!hero.priority, button: { label: cta, link: '/boutique' }, image: await media(image) });
        }
        const data = {
          homeIntro: { eyebrow: text(intro, 'span'), title: text(intro, 'h1'), description: text(intro, 'p'), primaryButton: button(intro), secondaryButton: button(intro, 1) },
          heroSlides, reassuranceItems,
          banner: { eyebrow: text(banner, 'span'), title: text(banner, 'h2'), description: text(banner, 'p'), button: button(banner), image: await media(banner.match(/<img src="([^"]+)"/)[1]), alt: '' },
          ...curateHomeProducts(visible),
        };
        const documents = app.documents(uid);
        const document = previous[0]
          ? await documents.update({ documentId: previous[0].documentId, status: 'draft', data })
          : await documents.create({ status: 'draft', data });
        await documents.publish({ documentId: document.documentId });
        await prepareHomePermissions(app);
        const published = await documents.findOne({ documentId: document.documentId, status: 'published', populate });
        assert.equal(published.heroSlides.length, 3);
        assert.equal(published.reassuranceItems.length, 3);
        assert.ok(published.banner.image.id);
        assert.equal(await fingerprint(), before, 'Unrelated database rows changed; rolling back.');
        console.log(`Committed published Home ${document.documentId}; selections ${published.popularProducts.length}/${published.bestSellers.length}/${published.featuredProducts.length}; unrelated rows unchanged.`);
      });
    } catch (error) {
      for (const file of addedPaths) fs.unlinkSync(file);
      throw error;
    }
  } finally {
    await app.destroy();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
