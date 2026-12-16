/**
 * Garde au plus N photos par produit (les premières de `images`, `image` en tête),
 * supprime les autres de la base, de la médiathèque et du disque (avec small_/large_/...).
 * Usage : node scripts/trim-product-images.cjs [--dry-run] [--max=2]
 */
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const dryRun = process.argv.includes('--dry-run');
const MAX = Number((process.argv.find((a) => a.startsWith('--max=')) || '--max=2').split('=')[1]);
const PUBLIC = path.join(__dirname, '..', 'public');

async function main() {
  const c = new Client({
    host: process.env.DATABASE_HOST,
    port: process.env.DATABASE_PORT,
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USERNAME,
    password: process.env.DATABASE_PASSWORD,
  });
  await c.connect();
  const q = async (s, p) => (await c.query(s, p)).rows;
  const products = await q('select id, image, images from products');

  const keptUrls = new Set();
  const updates = [];
  const candidates = new Set();
  for (const p of products) {
    const all = [...new Set([p.image, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean))];
    const kept = all.slice(0, MAX);
    kept.forEach((u) => keptUrls.add(u));
    all.slice(MAX).forEach((u) => candidates.add(u));
    if (Array.isArray(p.images) && p.images.length > kept.length) updates.push({ id: p.id, images: kept });
  }
  const toDelete = [...candidates].filter((u) => !keptUrls.has(u));
  const files = await q('select id, url, formats from files');
  const delFiles = files.filter((f) => toDelete.includes(f.url));
  const disk = new Set();
  for (const u of toDelete) {
    const dir = path.posix.dirname(u);
    const base = path.posix.basename(u);
    for (const pre of ['', 'small_', 'large_', 'medium_', 'thumbnail_']) disk.add(`${dir}/${pre}${base}`);
  }
  for (const f of delFiles) for (const fmt of Object.values(f.formats || {})) if (fmt && fmt.url) disk.add(fmt.url);

  console.log(`Produits modifiés: ${updates.length}, photos retirées: ${toDelete.length}, entrées médiathèque: ${delFiles.length}`);
  if (dryRun) { await c.end(); return; }

  await c.query('begin');
  try {
    for (const u of updates) await c.query('update products set images = $1 where id = $2', [JSON.stringify(u.images), u.id]);
    const ids = delFiles.map((f) => f.id);
    if (ids.length) {
      await c.query('delete from files_related_mph where file_id = any($1)', [ids]);
      await c.query('delete from files_folder_lnk where file_id = any($1)', [ids]);
      await c.query('delete from files where id = any($1)', [ids]);
    }
    await c.query('commit');
  } catch (e) {
    await c.query('rollback');
    throw e;
  }
  let removed = 0;
  for (const u of disk) {
    const f = path.join(PUBLIC, u);
    if (fs.existsSync(f)) { fs.unlinkSync(f); removed++; }
  }
  console.log(`Fichiers supprimés du disque: ${removed}`);
  await c.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
