/**
 * Remplace le contenu de chaque image originale de public/uploads/product par celui de son large_.
 * Usage : node scripts/replace-originals-with-large.cjs [--dry-run]
 * Sauvegardez public/uploads/product avant : l'opération écrase les originaux.
 */
const fs = require('node:fs/promises');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'public', 'uploads', 'product');
const dryRun = process.argv.includes('--dry-run');

async function main() {
  let count = 0;
  let saved = 0;
  for (const name of await fs.readdir(DIR)) {
    if (/^(thumbnail|small|medium|large)_/.test(name)) continue;
    const large = path.join(DIR, `large_${name}`);
    const original = path.join(DIR, name);
    try {
      const [l, o] = await Promise.all([fs.stat(large), fs.stat(original)]);
      saved += o.size - l.size;
      count += 1;
      if (!dryRun) await fs.copyFile(large, original);
    } catch {
      // pas de large_ correspondant : on ne touche pas à l'original
    }
  }
  console.log(`${count} originaux remplacés, ${(saved / 1024 / 1024).toFixed(1)} Mo de différence${dryRun ? ' (simulation)' : ''}.`);
}

main();

