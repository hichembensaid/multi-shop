// Crée un site à partir de sites/_template : `npm run site:new -- <id> --name "Ma Boutique" --domain ma-boutique.tn
// --tagline "Accroche" --category "Mobilier"`. Remplace les marqueurs __ID__, __NAME__, __DOMAIN__, __TAGLINE__,
// __CATEGORY_NAME__ puis régénère le registre des sites.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const sitesDir = join(import.meta.dirname, '..', 'src', 'app', 'sites');
const [id, ...rest] = process.argv.slice(2);
const option = (name, fallback) => {
  const index = rest.indexOf(`--${name}`);
  return index >= 0 && rest[index + 1] ? rest[index + 1] : fallback;
};

if (!id || !/^[a-z][a-z0-9-]{1,39}$/.test(id)) {
  console.error('Usage : npm run site:new -- <id> [--name "Nom"] [--domain domaine.tn] [--tagline "Accroche"] [--category "Catégorie"]');
  console.error('<id> : minuscules et chiffres uniquement (2 à 40 caractères), ex. maboutique.');
  process.exit(1);
}
if (existsSync(join(sitesDir, id))) {
  console.error(`Le site « ${id} » existe déjà.`);
  process.exit(1);
}

const values = {
  __ID__: id,
  __NAME__: option('name', id),
  __DOMAIN__: option('domain', `${id}.tn`),
  __TAGLINE__: option('tagline', `Bienvenue chez ${option('name', id)}`),
  __CATEGORY_NAME__: option('category', 'Catégorie'),
};

const target = join(sitesDir, id);
cpSync(join(sitesDir, '_template'), target, { recursive: true });

// Les valeurs sont insérées dans des littéraux JSON ou TS (apostrophes simples) : on les échappe selon le fichier.
const escapeFor = (fileName, value) =>
  fileName.endsWith('.json') ? JSON.stringify(value).slice(1, -1)
    : fileName.endsWith('.ts') ? value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
      : value;

const replaceIn = (dir) => {
  for (const entry of readdirSync(dir)) {
    const file = join(dir, entry);
    if (statSync(file).isDirectory()) replaceIn(file);
    else if (/\.(ts|json|css|svg)$/.test(entry)) {
      let text = readFileSync(file, 'utf8');
      for (const [marker, value] of Object.entries(values)) text = text.replaceAll(marker, escapeFor(entry, value));
      writeFileSync(file, text);
    }
  }
};
replaceIn(target);

execFileSync(process.execPath, [join(import.meta.dirname, 'generate-sites.mjs')], { stdio: 'inherit' });
console.log(`Site créé : src/app/sites/${id}/ — personnalise styles/tokens.css et seed/seed.json, puis \`npm run site:check -- ${id}\`.`);
