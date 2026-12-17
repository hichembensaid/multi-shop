'use strict';

// Range les dossiers médiathèque racine (category, product, blog, setting, home) sous uploads/<slug>/ de la boutique par défaut.
// Usage : node scripts/migrate-shop-uploads.cjs <slug>   (ex. lartdumeuble). Idempotent.
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const slug = process.argv[2];
const FOLDERS = ['category', 'product', 'blog', 'setting', 'home'];
const TABLES = [['files', 'formats'], ['blogs', 'image'], ['blogs', 'images'], ['blog_categories', 'image'],
  ['categories', 'image'], ['orders', 'items'], ['products', 'image'], ['products', 'images'], ['settings', 'logo']];

async function main() {
  if (!/^[a-z0-9-]+$/.test(slug ?? '')) throw new Error('Usage: node scripts/migrate-shop-uploads.cjs <slug>');
  process.chdir(root);
  const { createStrapi } = require('@strapi/strapi');
  const app = createStrapi({ appDir: root, distDir: path.join(root, 'dist') });
  await app.load();
  try {
    const query = app.db.query('plugin::upload.folder');
    const folderService = app.plugin('upload').service('folder');
    const all = await query.findMany({ populate: { parent: true } });
    const rootFolder = all.find((f) => f.path === '/1');
    let shopFolder = all.find((f) => f.name === slug && f.parent?.id === rootFolder.id);
    if (!shopFolder) shopFolder = await folderService.create({ name: slug, parent: rootFolder.id }, { user: { id: 1 } });
    for (const name of FOLDERS) {
      const folder = all.find((f) => f.name === name && f.parent?.id === rootFolder.id);
      if (!folder) continue;
      await folderService.update(folder.id, { parent: shopFolder.id }, { user: { id: 1 } });
      console.log(`moved ${name} -> ${slug}/${name}`);
    }
    const knex = app.db.connection;
    for (const [table, column] of TABLES) {
      for (const name of FOLDERS) {
        await knex.raw(
          `update ?? set ?? = replace(??::text, ?, ?)::${table === 'files' || column === 'images' || column === 'items' ? 'jsonb' : 'text'} where ??::text like ?`,
          [table, column, column, `/uploads/${name}/`, `/uploads/${slug}/${name}/`, column, `%/uploads/${name}/%`],
        ).catch((error) => console.warn(`${table}.${column}: ${error.message}`));
      }
    }
    console.log('Done.');
  } finally {
    await app.destroy();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
