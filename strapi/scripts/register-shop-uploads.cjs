'use strict';

// Enregistre dans la médiathèque Strapi les fichiers déjà présents dans public/uploads/<tenant>/<type>/
// mais absents de la base (ils ne s'affichaient pas dans le dossier). Idempotent.
// Usage : node scripts/register-shop-uploads.cjs [tenant]
const path = require('node:path');
const fs = require('node:fs');

const TENANT = process.argv[2] || 'secondelife';
const root = path.resolve(__dirname, '..');
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif' };
const FORMATS = ['thumbnail', 'small', 'medium', 'large'];

(async () => {
  const { createStrapi, compileStrapi } = require('@strapi/strapi');
  const sharp = require('sharp');
  const app = await createStrapi(await compileStrapi()).load();
  try {
    const folderQuery = app.db.query('plugin::upload.folder');
    const folderService = app.plugin('upload').service('folder');
    const admin = { user: { id: 1 } };
    const find = async (name, parent) =>
      (await folderQuery.findMany({ populate: { parent: true } })).find((f) => f.name === name && f.parent?.id === parent)
        ?? folderService.create({ name, parent }, admin);
    const rootFolder = await folderQuery.findOne({ where: { path: '/1' } });
    const shopFolder = await find(TENANT, rootFolder.id);
    const fileQuery = app.db.query('plugin::upload.file');
    const base = path.join(root, 'public', 'uploads', TENANT);

    for (const type of fs.readdirSync(base)) {
      const dir = path.join(base, type);
      if (!fs.statSync(dir).isDirectory()) continue;
      const folder = await find(type, shopFolder.id);
      const names = fs.readdirSync(dir);
      const originals = names.filter((n) => !FORMATS.some((f) => n.startsWith(`${f}_`)));
      for (const name of originals) {
        const url = `/uploads/${TENANT}/${type}/${name}`;
        if (await fileQuery.findOne({ where: { url } })) continue;
        const ext = path.extname(name);
        const hash = path.basename(name, ext);
        const full = path.join(dir, name);
        const isImage = ext !== '.svg' && MIME[ext];
        const meta = isImage ? await sharp(full).metadata() : {};
        const formats = {};
        for (const f of FORMATS) {
          const fname = `${f}_${name}`;
          if (!names.includes(fname)) continue;
          const m = await sharp(path.join(dir, fname)).metadata();
          formats[f] = {
            name: fname, hash: `${f}_${hash}`, ext, mime: MIME[ext], path: null,
            width: m.width, height: m.height, size: Number((fs.statSync(path.join(dir, fname)).size / 1024).toFixed(2)),
            sizeInBytes: fs.statSync(path.join(dir, fname)).size, url: `/uploads/${TENANT}/${type}/${fname}`,
          };
        }
        const entry = await fileQuery.create({
          data: {
            name, hash, ext, mime: MIME[ext] ?? 'application/octet-stream',
            size: Number((fs.statSync(full).size / 1024).toFixed(2)),
            width: meta.width ?? null, height: meta.height ?? null,
            formats: Object.keys(formats).length ? formats : null,
            provider: 'local', url, folderPath: folder.path,
            folder: folder.id,
          },
        });
        console.log('enregistré', entry.id, url);
      }
    }
  } finally {
    await app.destroy();
  }
})().catch((e) => { console.error(e); process.exit(1); });
