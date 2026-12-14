'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const categoryUID = 'api::blog-category.blog-category';
const blogUID = 'api::blog.blog';

async function verifyPublic(base, categories, blogs) {
  async function get(route) {
    const response = await fetch(new URL(route, base));
    assert.equal(response.status, 200, `Public request failed: ${route}`);
    return response.json();
  }
  const categoryList = await get('/api/blog-categories?pagination[pageSize]=100');
  const blogList = await get('/api/blogs?pagination[pageSize]=100');
  assert.equal(categoryList.meta.pagination.total, 2);
  assert.equal(blogList.meta.pagination.total, 4);
  assert.deepEqual(categoryList.data.map((entry) => entry.slug).sort(), categories.map((entry) => entry.slug).sort());
  assert.deepEqual(blogList.data.map((entry) => entry.slug).sort(), blogs.map((entry) => entry.slug).sort());
  for (const category of categoryList.data) {
    assert.ok(category.publishedAt);
    const result = await get(`/api/blogs?categoryDocumentId=${encodeURIComponent(category.documentId)}`);
    assert.equal(result.meta.pagination.total, 2, category.slug);
    assert.ok(result.data.every((entry) => entry.category?.documentId === category.documentId));
    const detail = await get(`/api/blog-categories/${category.slug}`);
    assert.equal(detail.data.documentId, category.documentId);
  }
  for (const blog of blogList.data) {
    const detail = await get(`/api/blogs/${blog.slug}`);
    assert.equal(detail.data.documentId, blog.documentId);
    assert.ok(detail.data.publishedAt);
    assert.ok(detail.data.content.length >= 7);
  }
  const images = new Set([...categories.map((entry) => entry.image), ...blogs.flatMap((entry) => [entry.image, ...entry.images])]);
  for (const image of images) {
    const response = await fetch(new URL(image, base));
    assert.equal(response.status, 200, image);
    assert.match(response.headers.get('content-type') || '', /^image\//, image);
    assert.ok((await response.arrayBuffer()).byteLength > 0, image);
  }
  console.log(`Public API verified: 2 categories, 4 published articles, 2 per category, all slug details and ${images.size} local images available.`);
}

async function main() {
  const args = process.argv.slice(2);
  assert.ok(args.includes('--replace') || args.includes('--verify'), 'Use --verify or explicit destructive flag --replace --backup-dir <directory>.');
  assert.ok(!(args.includes('--replace') && args.includes('--verify')), 'Choose either --replace or --verify.');
  const categories = JSON.parse(fs.readFileSync(path.join(root, '..', 'data', 'blog-categories.json'), 'utf8'));
  const blogs = JSON.parse(fs.readFileSync(path.join(root, '..', 'data', 'blogs.json'), 'utf8'));
  assert.equal(categories.length, 2);
  assert.equal(blogs.length, 4);
  assert.equal(new Set(categories.map((entry) => entry.id)).size, 2);
  assert.equal(new Set(blogs.map((entry) => entry.slug)).size, 4);
  for (const category of categories) assert.equal(blogs.filter((entry) => entry.categoryId === category.id).length, 2);
  for (const blog of blogs) {
    assert.ok(categories.some((entry) => entry.id === blog.categoryId));
    assert.ok(Array.isArray(blog.content) && blog.content.length >= 7);
  }
  for (const image of [...categories.map((entry) => entry.image), ...blogs.flatMap((entry) => [entry.image, ...entry.images])]) {
    assert.match(image, /^\/uploads\/product\/[a-z0-9_.-]+$/i);
    assert.ok(fs.statSync(path.join(root, 'public', ...image.split('/'))).isFile(), `Local image missing: ${image}`);
  }
  const base = 'http://localhost:1337';
  if (args.includes('--verify')) return verifyPublic(base, categories, blogs);

  const backupIndex = args.indexOf('--backup-dir');
  assert.ok(backupIndex >= 0 && args[backupIndex + 1], 'A backup directory is required before replacement.');
  const backupDir = path.resolve(args[backupIndex + 1]);
  fs.mkdirSync(backupDir, { recursive: true });
  process.chdir(root);
  const { createStrapi } = require('@strapi/strapi');
  const coreDir = path.dirname(require.resolve('@strapi/core/package.json'));
  // Initialize metadata only: no application bootstrap, schema sync, imports or HTTP delete/media cleanup.
  const { transformContentTypesToModels } = require(path.join(coreDir, 'dist', 'utils', 'transform-content-types-to-models.js'));
  const app = createStrapi({ appDir: root, distDir: path.join(root, 'dist') });
  try {
    await app.register();
    assert.equal(app.config.get('database.connection.client'), 'sqlite', 'This local maintenance script requires SQLite.');
    await app.db.init({
      models: [
        ...transformContentTypesToModels([...Object.values(app.contentTypes), ...Object.values(app.components)], app.db.metadata.identifiers),
        ...app.get('models').get(),
      ],
    });
    const connection = app.db.connection;
    const tables = (await connection('sqlite_master').select('name').where({ type: 'table' }))
      .map((entry) => entry.name)
      .filter((name) => !name.startsWith('sqlite_') && !/^blogs(?:_|$)/.test(name) && !/^blog_categories(?:_|$)/.test(name))
      .sort();
    async function unrelatedFingerprint(trx) {
      const hash = crypto.createHash('sha256');
      for (const table of tables) {
        const rows = await trx(table).select('*');
        hash.update(table);
        hash.update(JSON.stringify(rows.map((row) => JSON.stringify(row)).sort()));
      }
      return hash.digest('hex');
    }
    const mediaBefore = fs.readdirSync(path.join(root, 'public', 'uploads'), { recursive: true }).sort();
    let backupFile;
    await app.db.transaction(async ({ trx }) => {
      const before = await unrelatedFingerprint(trx);
      const oldCategories = await app.db.query(categoryUID).findMany({ populate: ['blogs'] });
      const oldBlogs = await app.db.query(blogUID).findMany({ populate: ['category'] });
      backupFile = path.join(backupDir, `blog-before-replacement-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(backupFile, JSON.stringify({
        createdAt: new Date().toISOString(),
        strapiVersion: require('@strapi/strapi/package.json').version,
        categories: oldCategories,
        blogs: oldBlogs,
        unrelatedTablesSHA256: before,
      }, null, 2), { flag: 'wx' });
      assert.equal(JSON.parse(fs.readFileSync(backupFile, 'utf8')).blogs.length, oldBlogs.length);
      console.log(`Backup saved: ${backupFile} (${oldCategories.length} category versions, ${oldBlogs.length} article versions).`);
      for (const documentId of new Set(oldBlogs.map((entry) => entry.documentId))) {
        await app.documents(blogUID).delete({ documentId });
      }
      for (const documentId of new Set(oldCategories.map((entry) => entry.documentId))) {
        await app.documents(categoryUID).delete({ documentId });
      }
      const categoryIds = new Map();
      for (const { id, ...data } of categories) {
        const created = await app.documents(categoryUID).create({ status: 'published', data: { ...data, externalId: id } });
        categoryIds.set(id, created.documentId);
      }
      for (const { id, categoryId, ...data } of blogs) {
        await app.documents(blogUID).create({
          status: 'published',
          data: { ...data, externalId: id, category: categoryIds.get(categoryId) },
        });
      }
      for (const status of ['draft', 'published']) {
        assert.equal(await app.documents(categoryUID).count({ status }), 2);
        assert.equal(await app.documents(blogUID).count({ status }), 4);
        for (const documentId of categoryIds.values()) {
          assert.equal(await app.documents(blogUID).count({ status, filters: { category: { documentId } } }), 2);
        }
      }
      assert.equal(await unrelatedFingerprint(trx), before, 'Unrelated database contents changed; rolling back.');
    });
    assert.deepEqual(fs.readdirSync(path.join(root, 'public', 'uploads'), { recursive: true }).sort(), mediaBefore);
    console.log('Committed replacement; unrelated database tables and media files preserved.');
    await verifyPublic(base, categories, blogs);
  } finally {
    await app.destroy();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
