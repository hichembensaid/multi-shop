/**
 * Réduit le catalogue de dev : garde au plus N produits (aléatoires) par catégorie,
 * supprime les autres (draft + publié), leurs liens, leurs entrées médiathèque (files)
 * et leurs fichiers image (y compris small_/large_/thumbnail_...) dans public/uploads.
 * Usage : node scripts/prune-products.cjs [--dry-run] [--keep=8]
 * Sauvegardez la base avant : l'opération est irréversible.
 */
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const dryRun = process.argv.includes('--dry-run');
const KEEP = Number((process.argv.find((a) => a.startsWith('--keep=')) || '--keep=8').split('=')[1]);
const PUBLIC = path.join(__dirname, '..', 'public');

const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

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

  const products = await q('select id, document_id, image, images from products');
  const links = await q(
    `select p.document_id as pdoc, cat.slug from products_categories_lnk l
     join products p on p.id = l.product_id join categories cat on cat.id = l.category_id`,
  );

  const byCat = new Map();
  for (const { pdoc, slug } of links) {
    if (!byCat.has(slug)) byCat.set(slug, new Set());
    byCat.get(slug).add(pdoc);
  }

  // Petites catégories d'abord, pour que les produits multi-catégories servent plusieurs quotas.
  const keep = new Set();
  const cats = [...byCat.entries()].sort((a, b) => a[1].size - b[1].size);
  for (const [, docs] of cats) {
    const list = [...docs];
    const kept = list.filter((d) => keep.has(d));
    const need = KEEP - kept.length;
    if (need > 0) shuffle(list.filter((d) => !keep.has(d))).slice(0, need).forEach((d) => keep.add(d));
  }
  // Produits sans catégorie : conservés.
  const categorized = new Set(links.map((l) => l.pdoc));
  products.forEach((p) => { if (!categorized.has(p.document_id)) keep.add(p.document_id); });

  const del = products.filter((p) => !keep.has(p.document_id));
  const delIds = del.map((p) => p.id);
  const delDocs = new Set(del.map((p) => p.document_id));
  console.log(`Documents: ${new Set(products.map((p) => p.document_id)).size}, gardés: ${keep.size}, supprimés: ${delDocs.size} (${delIds.length} lignes)`);

  const urlsOf = (p) => [p.image, ...(Array.isArray(p.images) ? p.images : [])].filter((u) => typeof u === 'string' && u.startsWith('/uploads/'));
  const keptUrls = new Set(products.filter((p) => keep.has(p.document_id)).flatMap(urlsOf));
  const delUrls = new Set(del.flatMap(urlsOf).filter((u) => !keptUrls.has(u)));

  const files = await q('select id, url, formats from files');
  const delFiles = files.filter((f) => delUrls.has(f.url));
  const diskFiles = new Set();
  for (const u of delUrls) {
    const dir = path.posix.dirname(u);
    const base = path.posix.basename(u);
    for (const pre of ['', 'small_', 'large_', 'medium_', 'thumbnail_']) diskFiles.add(`${dir}/${pre}${base}`);
  }
  for (const f of delFiles) {
    for (const fmt of Object.values(f.formats || {})) if (fmt && fmt.url) diskFiles.add(fmt.url);
  }
  console.log(`Médiathèque: ${delFiles.length} entrées, images à supprimer (candidats disque): ${diskFiles.size}`);
  if (dryRun) { await c.end(); return; }

  const lnkTables = (await q(
    `select table_name from information_schema.columns where column_name = 'product_id' and table_name like '%_lnk'
     union select 'products_related_products_lnk'`,
  )).map((r) => r.table_name);

  await c.query('begin');
  try {
    for (const t of lnkTables) {
      await c.query(`delete from ${t} where product_id = any($1)`, [delIds]);
    }
    await c.query('delete from products_related_products_lnk where inv_product_id = any($1)', [delIds]).catch(() => {});
    await c.query('delete from products where id = any($1)', [delIds]);
    const fids = delFiles.map((f) => f.id);
    if (fids.length) {
      await c.query('delete from files_related_mph where file_id = any($1)', [fids]);
      await c.query('delete from files_folder_lnk where file_id = any($1)', [fids]).catch(() => {});
      await c.query('delete from files where id = any($1)', [fids]);
    }
    await c.query('commit');
  } catch (e) {
    await c.query('rollback');
    throw e;
  }

  let removed = 0;
  for (const u of diskFiles) {
    const f = path.join(PUBLIC, u);
    if (fs.existsSync(f)) { fs.unlinkSync(f); removed++; }
  }
  console.log(`Fichiers supprimés du disque: ${removed}`);
  await c.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
