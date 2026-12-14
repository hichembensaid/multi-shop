/**
 * Réencode les images existantes de public/uploads (max 1600 px, qualité 80) en gardant
 * le même nom et la même extension, donc sans toucher aux URLs en base.
 * Usage : node scripts/optimize-existing-images.cjs [--dry-run]
 * Faites une sauvegarde de public/uploads avant : l'opération remplace les fichiers.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..', 'public', 'uploads');
const MAX = 1600;
const MIN_BYTES = 80 * 1024; // en dessous, le gain est négligeable
const dryRun = process.argv.includes('--dry-run');

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function main() {
  let saved = 0;
  let count = 0;
  for await (const file of walk(ROOT)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.jpg', '.jpeg', '.png'].includes(ext)) continue;
    const before = (await fs.stat(file)).size;
    if (before < MIN_BYTES) continue;
    try {
      let pipeline = sharp(file).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true });
      pipeline = ext === '.png' ? pipeline.png({ compressionLevel: 9, palette: true, quality: 85 }) : pipeline.jpeg({ quality: 80, mozjpeg: true });
      const data = await pipeline.toBuffer();
      if (data.length >= before * 0.95) continue;
      saved += before - data.length;
      count += 1;
      console.log(`${dryRun ? '[dry] ' : ''}${path.relative(ROOT, file)} : ${(before / 1024).toFixed(0)} Ko -> ${(data.length / 1024).toFixed(0)} Ko`);
      if (!dryRun) await fs.writeFile(file, data);
    } catch (error) {
      console.warn(`Ignoré ${file} : ${error.message}`);
    }
  }
  console.log(`${count} fichiers optimisés, ${(saved / 1024 / 1024).toFixed(1)} Mo économisés${dryRun ? ' (simulation)' : ''}.`);
}

main();

