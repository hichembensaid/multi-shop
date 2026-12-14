/**
 * Génère small_ (500 px) et large_ (1000 px) manquants pour public/uploads/product,
 * en gardant l'extension d'origine. Sans agrandissement.
 * Usage : node scripts/generate-product-variants.cjs [--force]
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const DIR = path.join(__dirname, '..', 'public', 'uploads', 'product');
const WIDTHS = { small: 500, large: 1000 };
const force = process.argv.includes('--force');

async function exists(file) {
  return fs.access(file).then(() => true, () => false);
}

async function main() {
  let count = 0;
  for (const name of await fs.readdir(DIR)) {
    const ext = path.extname(name).toLowerCase();
    if (/^(thumbnail|small|medium|large)_/.test(name) || !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) continue;
    for (const [prefix, width] of Object.entries(WIDTHS)) {
      const target = path.join(DIR, `${prefix}_${name}`);
      if (!force && await exists(target)) continue;
      try {
        let pipeline = sharp(path.join(DIR, name)).rotate().resize({ width, withoutEnlargement: true });
        pipeline = ext === '.png' ? pipeline.png({ compressionLevel: 9 })
          : ext === '.webp' ? pipeline.webp({ quality: 80 }) : pipeline.jpeg({ quality: 80, mozjpeg: true });
        await fs.writeFile(target, await pipeline.toBuffer());
        count += 1;
        console.log(`créé ${prefix}_${name}`);
      } catch (error) {
        console.warn(`Ignoré ${name} : ${error.message}`);
      }
    }
  }
  console.log(`${count} fichiers générés.`);
}

main();

