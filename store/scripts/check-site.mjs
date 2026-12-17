// Valide un ou tous les sites : `npm run site:check` ou `npm run site:check -- <id>`.
// Contrôle la structure du dossier, les jetons CSS, la cohérence du seed (slugs, références, images, pages
// légales) et l'unicité des domaines. Code de sortie 1 si une erreur est trouvée.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const sitesDir = join(import.meta.dirname, '..', 'src', 'app', 'sites');
const REQUIRED_TOKENS = [
  '--color-primary', '--color-primary-gradient-end', '--color-heading', '--color-background',
  '--lart-paper', '--lart-brand-from', '--lart-brand-to', '--lart-shadow-rgb', '--lart-accent', '--lart-ink',
];
const REQUIRED_PAGES = ['a-propos', 'aide', 'cgv', 'garantie', 'livraison-retours', 'mentions-legales', 'confidentialite'];
const HOME_PRODUCT_LISTS = ['flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts'];

const wanted = process.argv[2];
const ids = readdirSync(sitesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && (!wanted || d.name === wanted))
  .map((d) => d.name);

let failures = 0;
const domains = new Map();

function checkSite(id) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const dir = join(sitesDir, id);

  // index.ts
  const indexFile = join(dir, 'index.ts');
  let indexSource = '';
  if (!existsSync(indexFile)) fail('index.ts manquant');
  else {
    indexSource = readFileSync(indexFile, 'utf8');
    if (!/export const site\b/.test(indexSource)) fail('index.ts doit exporter `site`');
    if (!new RegExp(`id:\\s*'${id}'`).test(indexSource)) fail(`index.ts : id doit valoir '${id}' (nom du dossier)`);
    if (/__[A-Z_]+__/.test(indexSource)) fail('index.ts : marqueur __XXX__ non remplacé');
    const listed = /domains:\s*\[([^\]]*)\]/.exec(indexSource)?.[1].match(/'([^']+)'/g)?.map((d) => d.slice(1, -1)) ?? [];
    for (const domain of listed) {
      if (domains.has(domain)) fail(`domaine « ${domain} » déjà utilisé par ${domains.get(domain)}`);
      domains.set(domain, id);
    }
  }

  // styles
  const tokensFile = join(dir, 'styles', 'tokens.css');
  if (!existsSync(tokensFile)) fail('styles/tokens.css manquant');
  else {
    const css = readFileSync(tokensFile, 'utf8');
    for (const token of REQUIRED_TOKENS) if (!new RegExp(`${token}\\s*:`).test(css)) fail(`tokens.css : ${token} non défini`);
  }

  // seed
  const seedFile = join(dir, 'seed', 'seed.json');
  if (!existsSync(seedFile)) return errors.concat('seed/seed.json manquant');
  let seed;
  try {
    seed = JSON.parse(readFileSync(seedFile, 'utf8'));
  } catch (error) {
    return errors.concat(`seed.json invalide : ${error.message}`);
  }
  if (/__[A-Z_]+__/.test(JSON.stringify(seed))) fail('seed.json : marqueur __XXX__ non remplacé');
  if (seed.tenant !== id) fail(`seed.tenant doit valoir « ${id} »`);
  for (const key of ['name']) if (!seed.shop?.[key]) fail(`seed.shop.${key} requis`);
  for (const key of ['siteName', 'email', 'currency', 'siteUrl']) if (!seed.settings?.[key]) fail(`seed.settings.${key} requis`);

  const image = (relative, where) => {
    if (relative && !existsSync(join(dir, 'seed', relative))) fail(`${where} : image introuvable (${relative})`);
  };
  image(seed.settings?.logo, 'settings.logo');
  image(seed.settings?.favicon, 'settings.favicon');

  const slugs = (list, label) => {
    const seen = new Set();
    for (const item of list ?? []) {
      if (!item.slug || !/^[a-z0-9-]+$/.test(item.slug)) fail(`${label} : slug invalide (${item.slug})`);
      else if (seen.has(item.slug)) fail(`${label} : slug en double (${item.slug})`);
      seen.add(item.slug);
    }
    return seen;
  };
  const categories = slugs(seed.categories, 'categories');
  const blogCategories = slugs(seed.blogCategories, 'blogCategories');
  const products = slugs(seed.products, 'products');
  slugs(seed.blogs, 'blogs');
  const pages = slugs(seed.pages, 'pages');

  if (!categories.size) fail('au moins une catégorie requise');
  if (!products.size) fail('au moins un produit requis');
  for (const p of seed.products ?? []) {
    if (!p.title) fail(`produit ${p.slug} : title requis`);
    if (!Number.isInteger(p.priceCents) || p.priceCents <= 0) fail(`produit ${p.slug} : priceCents doit être un entier > 0 (millimes)`);
    for (const c of p.categories ?? []) if (!categories.has(c)) fail(`produit ${p.slug} : catégorie inconnue « ${c} »`);
    image(p.image, `produit ${p.slug}`);
  }
  for (const b of seed.blogs ?? []) {
    if (!b.title) fail(`blog ${b.slug} : title requis`);
    if (b.category && !blogCategories.has(b.category)) fail(`blog ${b.slug} : catégorie inconnue « ${b.category} »`);
    image(b.image, `blog ${b.slug}`);
  }
  for (const slug of REQUIRED_PAGES) if (!pages.has(slug)) fail(`page légale manquante : ${slug}`);
  for (const page of seed.pages ?? []) if (!page.title || !page.sections?.length) fail(`page ${page.slug} : title et sections requis`);

  const home = seed.home;
  if (!home) fail('home requis (sans accueil, le site s\'affiche vide)');
  else {
    if (!home.heroSlides?.length) fail('home.heroSlides : au moins un slide');
    for (const slide of home.heroSlides ?? []) {
      if (!slide.image) fail('home.heroSlides : image obligatoire');
      image(slide.image, 'home.heroSlides');
    }
    if (home.banner) image(home.banner.image, 'home.banner');
    for (const c of home.categories ?? []) if (!categories.has(c)) fail(`home.categories : catégorie inconnue « ${c} »`);
    for (const list of HOME_PRODUCT_LISTS) {
      const refs = home[list];
      if (refs !== 'all' && refs !== undefined && !Array.isArray(refs)) fail(`home.${list} : "all" ou liste de slugs`);
      for (const slug of Array.isArray(refs) ? refs : []) if (!products.has(slug)) fail(`home.${list} : produit inconnu « ${slug} »`);
    }
  }

  // le footer pointe vers des catégories du seed
  for (const cat of [...indexSource.matchAll(/cat:\s*'([^']+)'/g)].map((m) => m[1])) {
    if (!categories.has(cat)) fail(`index.ts : footerUniverses.cat « ${cat} » absent de seed.categories`);
  }
  return errors;
}

if (wanted && !ids.length) {
  console.error(`Site introuvable : ${wanted}`);
  process.exit(1);
}
for (const id of ids) {
  const errors = checkSite(id);
  if (errors.length) {
    failures += errors.length;
    console.error(`✗ ${id}\n${errors.map((e) => `   - ${e}`).join('\n')}`);
  } else console.log(`✓ ${id}`);
}
process.exit(failures ? 1 : 0);
