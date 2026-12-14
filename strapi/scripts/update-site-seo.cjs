'use strict';

// Met à jour le titre / la description SEO de l'accueil directement dans SQLite (table `settings`).
// Usage : node scripts/update-site-seo.cjs            (affiche l'état actuel)
//         node scripts/update-site-seo.cjs --apply    (copie de sauvegarde dans .tmp/, puis écriture)
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const root = path.resolve(__dirname, '..');
const file = path.join(root, '.tmp', 'data.db');

const META_TITLE = "Meubles en Tunisie : bureau, salon, chambre | L'Art du Meuble Office";
const META_DESCRIPTION = "L'Art du Meuble Office à Radès : meubles de bureau, chambres à coucher, salons, salles à manger et cuisines en Tunisie. Découvrez nos collections.";

const apply = process.argv.includes('--apply');
if (apply) {
  const backup = path.join(root, '.tmp', `before-seo-settings-${Date.now()}.db`);
  fs.copyFileSync(file, backup);
  console.log('Sauvegarde :', backup);
}
const db = new Database(file, { readonly: !apply });
const select = 'SELECT id, document_id, published_at, meta_title, meta_description FROM settings';
console.log('Avant :', db.prepare(select).all());
if (apply) {
  const info = db.prepare('UPDATE settings SET meta_title = ?, meta_description = ?').run(META_TITLE, META_DESCRIPTION);
  console.log('Lignes modifiées :', info.changes);
  console.log('Après :', db.prepare(select).all());
}
db.close();

