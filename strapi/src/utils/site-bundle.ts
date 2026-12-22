import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, extname, join, posix, relative } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Core } from '@strapi/strapi';
import buttonComponent from '../components/shared/button.json';
import { mapBlockImages, parseSections } from './page-sections';
import { buildBriefFiles } from './site-brief';
import { applySeed } from './seed-demo';
import { createBackup, shopLocks } from './site-backup';
import { storeDir } from './site-folder';

/**
 * Export / import du « pack de refonte » d'une boutique (ZIP) :
 *   site/…        fichiers modifiables : styles/*.css, seed/seed.json, seed/images/*, index.ts (lecture seule à l'import)
 *   _reference/…  références en lecture seule : CSS partagées, templates HTML des pages, HTML rendu, guide, blocs
 * À l'import, seuls site/styles et site/seed sont pris en compte.
 */
export class BundleError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export const STYLE_FILES = [
  'tokens.css', 'base.css', 'header.css', 'home.css', 'product-cards.css', 'product.css',
  'home-sections.css', 'footer.css', 'motion.css', 'overrides.css',
];
const IMAGE_EXTENSIONS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.svg', '.gif', '.avif']);
const REQUIRED_PAGES = ['a-propos', 'aide', 'cgv', 'garantie', 'livraison-retours', 'mentions-legales', 'confidentialite'];
const MAX_ZIP_BYTES = 60 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 150 * 1024 * 1024;
const MAX_CSS_BYTES = 512 * 1024;
const MAX_SEED_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 600;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

type Shop = { documentId: string; slug: string; tenant?: string | null; name?: string | null; domain?: string | null };

export type BundleReport = {
  errors: string[];
  warnings: string[];
  summary: { styles: string[]; products: number; categories: number; blogs: number; pages: number; images: number };
};
export type ParsedBundle = BundleReport & {
  seed: any | null;
  styles: Record<string, string>;
  images: Map<string, Uint8Array>;
};

const validTenant = (value?: string | null): value is string => !!value && /^[a-z][a-z0-9-]{1,39}$/.test(value);

function siteDirectory(shop: Shop) {
  const dir = storeDir();
  if (!dir) throw new BundleError('Dossier du store introuvable sur ce serveur (variable STORE_DIR) : export et import indisponibles.', 409);
  if (!validTenant(shop.tenant)) throw new BundleError('Identifiant de boutique invalide.');
  const site = join(dir, 'src', 'app', 'sites', shop.tenant);
  if (!existsSync(site)) throw new BundleError(`Le dossier du site « ${shop.tenant} » est introuvable dans le store.`, 409);
  return { storeRoot: dir, site, sites: join(dir, 'src', 'app', 'sites') };
}

function walk(dir: string, accept: (file: string) => boolean, skip: (dirName: string) => boolean = () => false): string[] {
  if (!existsSync(dir)) return [];
  const result: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!skip(entry.name)) result.push(...walk(full, accept, skip)); }
    else if (accept(full)) result.push(full);
  }
  return result;
}

const toPosix = (path: string) => path.split('\\').join('/');

// Instantané HTML rendu côté serveur (SSR) : le host d'en-tête sélectionne la boutique. Les échecs sont ignorés.
function fetchRendered(base: string, host: string, path: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const url = new URL(path, base);
      const client = url.protocol === 'https:' ? https : http;
      const req = client.request(url, { method: 'GET', headers: { host, 'x-forwarded-host': host, accept: 'text/html' }, timeout: 10_000 }, (res) => {
        if (res.statusCode !== 200) { res.resume(); resolve(null); return; }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 3 * 1024 * 1024) { req.destroy(); resolve(null); } else chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
      req.end();
    } catch { resolve(null); }
  });
}

const cleanRendered = (html: string) => html
  .replace(/<script\b[\s\S]*?<\/script>/gi, '')
  .replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

const instructions = (shop: Shop) => `# Refonte graphique et éditoriale — ${shop.name || shop.tenant}

Ce pack décrit la boutique « ${shop.name || shop.tenant} » (identifiant : \`${shop.tenant}\`). Tu proposes une refonte du design
(couleurs, typographie, mise en page via CSS) et des textes. Le résultat est ré-importé dans l'administration.

## Ce que tu peux modifier (dossier \`site/\`)

| Fichier | Rôle |
|---|---|
| \`site/styles/tokens.css\` | Jetons de couleurs (\`--color-*\`, \`--lart-*\`) : palette du site, y compris le bloc sombre |
| \`site/styles/base.css\`, \`header.css\`, \`home.css\`, \`product-cards.css\`, \`product.css\`, \`home-sections.css\`, \`footer.css\`, \`motion.css\` | Chaque fichier est chargé **juste après** la CSS partagée de même nom (\`_reference/shared-styles/\`) et la surcharge : il est souvent vide |
| \`site/styles/overrides.css\` | Surcharges finales, chargé en dernier |
| \`site/seed/seed.json\` | Contenu : réglages, catégories, produits, blog, pages, accueil |
| \`site/seed/images/*\` | Images référencées par le seed (chemins relatifs à \`site/seed/\`) |

## Ce que tu ne dois PAS modifier

- Tout \`_reference/\` (lecture seule : CSS partagées, templates HTML, HTML rendu, guide, blocs de pages). Il sert à
  connaître les classes et la structure HTML pour écrire des sélecteurs CSS précis.
- \`site/index.ts\`, \`manifest.json\`, et les templates HTML : ils sont **partagés par toutes les boutiques**. La refonte passe
  uniquement par les CSS du site, le seed et les images.
- Ne renomme pas les fichiers CSS et n'en ajoute pas d'autres : les 10 fichiers listés ci-dessus sont les seuls pris en compte.

## Règles CSS

- Écrire par-dessus les CSS partagées : mêmes sélecteurs ou plus spécifiques. Pas de \`!important\` sauf nécessité.
- Pas de \`@import\`, pas de \`javascript:\`, \`expression()\`, ni de balises HTML dans les CSS.
- Polices : pas de chargement externe ; utiliser les polices système ou déjà embarquées. Contraste de texte WCAG AA.
- \`tokens.css\` : conserver tous les jetons de \`_reference/template-tokens.css\` (dont \`--lart-shadow-rgb\` au format \`R G B\`)
  et le bloc \`[theme-color="dark"]\`.
- Responsive : vérifier mobile et desktop.

## Règles seed.json

Format détaillé dans \`_reference/SITE-GUIDE.md\` (section seed.json). Points bloquants à l'import :

- \`tenant\` doit rester \`${shop.tenant}\` ; slugs en minuscules/chiffres/tirets, uniques par collection.
- Les 7 pages légales sont obligatoires : ${REQUIRED_PAGES.join(', ')}.
- \`products[].priceCents\` : entier (millimes). Références (catégories, produits de l'accueil) vers des slugs existants.
- Chaque image référencée (logo, favicon, hero, bannière, produits, blog) doit exister sous \`site/seed/\`. Formats : webp, png, jpg, svg, gif, avif ; 10 Mo max.
- Blocs de pages (\`pages[].blocks\`) : types et champs dans \`_reference/page-blocks/*.json\`. Les champs \`image\` d'un bloc sont soit un chemin
  relatif à \`site/seed/\` (ex. \`images/hero.webp\`, le fichier doit exister), soit une URL \`https://…\` ou un chemin commençant par \`/\`.
  Les champs \`link\` : \`https://…\`, \`mailto:\`, \`tel:\`, \`/chemin\` ou \`#ancre\`. Un champ texte riche (ex. \`answer\` d'un accordéon) peut être une chaîne.
- Aucun marqueur \`__XXX__\` restant. Textes en français.
- **L'import remplace entièrement** le contenu (catalogue, blog, pages, accueil, réglages) : le seed doit donc être complet, pas un extrait.

## Livrable

Un ZIP avec la même arborescence (\`site/styles/…\`, \`site/seed/…\`), sans \`_reference/\` obligatoire.

## Contenu du pack

- \`BRIEF.md\` / \`brief.json\` : brief de la boutique (activité, palettes, liens, contact). Les champs « À COMPLÉTER » sont à ne pas inventer.
- \`brief/\` : logo et favicon de la boutique.
- \`PROMPT.md\` : prompt prêt à copier dans l'IA (brief intégré). Pour un résultat ré-importable, y ajouter les règles de ce fichier.
- \`photos/\` : photos fournies par l'utilisateur, à exploiter (copier celles retenues dans \`site/seed/images/\`).
- \`_reference/shared-styles/\` : CSS partagées de toutes les boutiques (chargées après les styles globaux).
- \`_reference/global-styles/\` : styles globaux de la vitrine (thème \`themes/hbsbase/*.css\` : mise en page, catalogue, panier,
  blog, contact…, \`fonts.css\`, \`styles.scss\` qui liste l'ordre de chargement). Bootstrap, Tabler Icons, Animate.css et Swiper
  (bibliothèques tierces) ne sont pas inclus : leurs classes standard sont utilisées dans les templates.
- \`_reference/templates/\` : templates HTML (et CSS de composants) de toutes les pages et composants de la vitrine.
- \`_reference/rendered/\` : HTML rendu de pages de la boutique (si le serveur de vitrine était joignable à l'export).
`;

/** Construit le ZIP de refonte de la boutique. */
export async function exportSiteBundle(strapi: Core.Strapi, shop: Shop): Promise<Buffer> {
  const { storeRoot, site, sites } = siteDirectory(shop);
  const files: Record<string, Uint8Array> = {};
  const add = (path: string, content: string | Uint8Array) => { files[path] = typeof content === 'string' ? strToU8(content) : content; };
  const addFrom = (base: string, file: string, target: string) => add(`${target}/${toPosix(relative(base, file))}`, readFileSync(file));

  if (existsSync(join(site, 'index.ts'))) add('site/index.ts', readFileSync(join(site, 'index.ts')));
  for (const name of STYLE_FILES) {
    const file = join(site, 'styles', name);
    add(`site/styles/${name}`, existsSync(file) ? readFileSync(file) : '');
  }
  const seedDir = join(site, 'seed');
  for (const file of walk(seedDir, () => true)) addFrom(seedDir, file, 'site/seed');

  const sharedDir = join(sites, '_core', 'styles');
  for (const file of walk(sharedDir, (f) => f.endsWith('.css'))) addFrom(sharedDir, file, '_reference/shared-styles');
  const templateTokens = join(sites, '_template', 'styles', 'tokens.css');
  if (existsSync(templateTokens)) add('_reference/template-tokens.css', readFileSync(templateTokens));
  const guide = join(sites, 'SITE-GUIDE.md');
  if (existsSync(guide)) add('_reference/SITE-GUIDE.md', readFileSync(guide));

  const appDir = join(storeRoot, 'src', 'app');
  const stylesDir = join(storeRoot, 'src', 'styles');
  for (const file of walk(stylesDir, (f) => f.endsWith('.css'), (name) => name === 'vendor')) addFrom(stylesDir, file, '_reference/global-styles');
  const globalScss = join(storeRoot, 'src', 'styles.scss');
  if (existsSync(globalScss)) add('_reference/global-styles/styles.scss', readFileSync(globalScss));
  const appFiles = walk(appDir, (f) => /\.(html|css)$/.test(f), (name) => name === 'sites' || name === 'node_modules');
  for (const file of appFiles) addFrom(appDir, file, '_reference/templates');

  const blocksDir = join(process.cwd(), 'src', 'page-blocks');
  const distBlocks = join(process.cwd(), 'dist', 'src', 'page-blocks');
  const blocksSource = existsSync(blocksDir) ? blocksDir : distBlocks;
  for (const file of walk(blocksSource, (f) => f.endsWith('.json'))) addFrom(blocksSource, file, '_reference/page-blocks');

  const base = process.env.STOREFRONT_URL || 'http://localhost:4200';
  const host = shop.domain || `${shop.tenant}.localhost`;
  const seedFile = join(seedDir, 'seed.json');
  let pageSlugs: string[] = [];
  try { pageSlugs = (JSON.parse(readFileSync(seedFile, 'utf8')).pages ?? []).map((p: any) => String(p.slug)); } catch { /* seed illisible : pages rendues seulement */ }
  const routes: [string, string][] = [['/', 'accueil'], ['/boutique', 'boutique'], ['/blog', 'blog'], ['/contact', 'contact'], ...pageSlugs.filter((s) => SLUG.test(s)).map((s): [string, string] => [`/${s}`, s])];
  let rendered = 0;
  for (const [path, name] of routes) {
    const html = await fetchRendered(base, host, path);
    if (html) { add(`_reference/rendered/${name}.html`, cleanRendered(html)); rendered += 1; }
  }
  if (!rendered) strapi.log.warn(`Export du site « ${shop.tenant} » : vitrine injoignable (${base}), HTML rendu omis.`);

  add('INSTRUCTIONS-IA.md', instructions(shop));
  for (const [path, content] of Object.entries(await buildBriefFiles(strapi, shop, site))) add(path, content);
  add('photos/LISEZ-MOI.txt', 'Déposez ici les photos que l\'IA doit utiliser (logo, accueil, produits, blog), puis rezippez le pack.\nElles servent de matière première : l\'IA copie celles retenues dans site/seed/images/ et les référence dans seed.json.\nCe dossier n\'est pas importé tel quel : seules les images de site/seed/images/ le sont.\n');
  add('manifest.json', JSON.stringify({
    format: 1, tenant: shop.tenant, name: shop.name, domain: shop.domain ?? null, exportedAt: new Date().toISOString(),
    editable: [...STYLE_FILES.map((n) => `site/styles/${n}`), 'site/seed/seed.json', 'site/seed/images/*'], renderedPages: rendered,
  }, null, 2));

  return Buffer.from(zipSync(files, { level: 6 }));
}

function validateCss(name: string, css: string, report: BundleReport) {
  const prefix = `site/styles/${name}`;
  if (/<\/?style|<script/i.test(css)) report.errors.push(`${prefix} : balises HTML interdites.`);
  if (/@import\b/i.test(css)) report.errors.push(`${prefix} : @import interdit.`);
  if (/javascript\s*:|expression\s*\(|(?<![\w-])behavior\s*:|-moz-binding/i.test(css)) report.errors.push(`${prefix} : construction CSS dangereuse.`);
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
  let depth = 0;
  for (const char of noComments) {
    if (char === '{') depth += 1;
    else if (char === '}' && --depth < 0) break;
  }
  if (depth !== 0) report.errors.push(`${prefix} : accolades { } non équilibrées.`);
  if (/url\(\s*["']?\s*(https?:)?\/\//i.test(css)) {
    report.warnings.push(`${prefix} : ressource externe (url http) : préférer des images/polices locales.`);
  }
}

function normalizeEntries(raw: Record<string, Uint8Array>): Record<string, Uint8Array> {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, data] of Object.entries(raw)) {
    const clean = name.replace(/\\/g, '/').replace(/^\.?\//, '');
    if (!clean || clean.endsWith('/') || clean.split('/').some((part) => part === '..' || part === '')) continue;
    entries[clean] = data;
  }
  // Dossier racine unique ajouté en recompressant le dossier (ex. « salma/site/… »).
  const topLevels = new Set(Object.keys(entries).map((n) => n.split('/')[0]));
  if (topLevels.size === 1 && !['site', '_reference'].includes([...topLevels][0])) {
    const root = `${[...topLevels][0]}/`;
    return Object.fromEntries(Object.entries(entries).filter(([n]) => n.startsWith(root)).map(([n, d]) => [n.slice(root.length), d]));
  }
  return entries;
}

function validateSeed(seed: any, shop: Shop, images: Map<string, Uint8Array>, report: BundleReport) {
  const err = (message: string) => report.errors.push(`seed.json : ${message}`);
  if (!seed || typeof seed !== 'object' || Array.isArray(seed)) return err('objet attendu.');
  if (seed.tenant !== shop.tenant) err(`tenant « ${seed.tenant} » différent de la boutique (« ${shop.tenant} »).`);
  if (!seed.shop || typeof seed.shop.name !== 'string') err('shop.name manquant.');
  if (/__[A-Z_]+__/.test(JSON.stringify(seed))) err('marqueur « __XXX__ » non remplacé.');

  const imageExists = (value: unknown, where: string) => {
    if (typeof value !== 'string' || !value) return err(`${where} : chemin d'image manquant.`);
    const key = posix.normalize(`seed/${value}`);
    if (value.startsWith('/') || key.startsWith('..') || !images.has(`site/${key}`)) err(`${where} : image introuvable (${value}).`);
  };
  const slugs = (list: unknown, collection: string, required: boolean) => {
    if (list === undefined && !required) return new Set<string>();
    if (!Array.isArray(list)) { err(`${collection} : tableau attendu.`); return new Set<string>(); }
    const seen = new Set<string>();
    for (const item of list) {
      const slug = item?.slug;
      if (typeof slug !== 'string' || !SLUG.test(slug)) err(`${collection} : slug invalide (${String(slug)}).`);
      else if (seen.has(slug)) err(`${collection} : slug en double (${slug}).`);
      else seen.add(slug);
    }
    return seen;
  };

  const categories = slugs(seed.categories, 'categories', false);
  const blogCategories = slugs(seed.blogCategories, 'blogCategories', false);
  const products = slugs(seed.products, 'products', false);
  slugs(seed.blogs, 'blogs', false);
  const pages = slugs(seed.pages, 'pages', true);
  for (const slug of REQUIRED_PAGES) if (!pages.has(slug)) err(`page légale obligatoire manquante : ${slug}.`);

  for (const p of seed.products ?? []) {
    if (!p?.title) err(`products/${p?.slug} : title manquant.`);
    if (!Number.isInteger(p?.priceCents) || p.priceCents < 0) err(`products/${p?.slug} : priceCents doit être un entier positif.`);
    for (const c of p?.categories ?? []) if (!categories.has(c)) err(`products/${p.slug} : catégorie inconnue (${c}).`);
    if (p?.image) imageExists(p.image, `products/${p.slug}.image`);
  }
  for (const b of seed.blogs ?? []) {
    if (!b?.title) err(`blogs/${b?.slug} : title manquant.`);
    if (b?.category && !blogCategories.has(b.category)) err(`blogs/${b.slug} : catégorie de blog inconnue (${b.category}).`);
    if (b?.image) imageExists(b.image, `blogs/${b.slug}.image`);
  }
  for (const page of seed.pages ?? []) {
    if (!page?.title) err(`pages/${page?.slug} : title manquant.`);
    if (page?.blocks !== undefined) {
      const checked = Array.isArray(page.blocks)
        ? mapBlockImages(page.blocks, (path) => { imageExists(path, `pages/${page.slug} : image de bloc`); return '/seed-image'; })
        : page.blocks;
      const input = (checked as any[]).map?.((b) => (b?.type === 'richtext' && typeof b.data?.content === 'string' ? { ...b, data: { ...b.data, content: [{ type: 'paragraph', children: [{ type: 'text', text: b.data.content }] }] } } : b));
      const parsed = parseSections(input);
      if ('error' in parsed) err(`pages/${page.slug} : ${parsed.error}`);
    }
  }
  for (const key of ['logo', 'favicon']) if (seed.settings?.[key]) imageExists(seed.settings[key], `settings.${key}`);

  const home = seed.home;
  if (home) {
    if (!Array.isArray(home.heroSlides) || !home.heroSlides.length) err('home.heroSlides : au moins une slide requise.');
    (home.heroSlides ?? []).forEach((s: any, i: number) => imageExists(s?.image, `home.heroSlides[${i}].image`));
    if (home.banner) imageExists(home.banner.image, 'home.banner.image');
    const buttonLink = new RegExp(buttonComponent.attributes.link.regex);
    const checkButtons = (value: any, path: string) => {
      if (Array.isArray(value)) return value.forEach((v, i) => checkButtons(v, `${path}[${i}]`));
      if (!value || typeof value !== 'object') return;
      for (const [key, v] of Object.entries<any>(value)) {
        if (/button$/i.test(key) && v && typeof v.link === 'string' && !buttonLink.test(v.link)) err(`${path}.${key}.link : lien invalide (« ${v.link} ») : /chemin, https://, tel: ou mailto: attendu.`);
        else checkButtons(v, `${path}.${key}`);
      }
    };
    checkButtons(home, 'home');
    for (const c of home.categories ?? []) if (!categories.has(c)) err(`home.categories : catégorie inconnue (${c}).`);
    for (const key of ['flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts']) {
      const refs = home[key];
      if (refs === undefined || refs === 'all') continue;
      if (!Array.isArray(refs)) { err(`home.${key} : « all » ou liste de slugs attendu.`); continue; }
      for (const ref of refs) if (!products.has(ref)) err(`home.${key} : produit inconnu (${ref}).`);
    }
  }
}

/** Lit et valide un ZIP de refonte, sans rien appliquer. */
export function parseBundle(zip: Uint8Array, shop: Shop): ParsedBundle {
  const report: ParsedBundle = {
    errors: [], warnings: [], seed: null, styles: {}, images: new Map(),
    summary: { styles: [], products: 0, categories: 0, blogs: 0, pages: 0, images: 0 },
  };
  if (zip.byteLength > MAX_ZIP_BYTES) { report.errors.push('ZIP trop volumineux (60 Mo maximum).'); return report; }

  let raw: Record<string, Uint8Array>;
  try {
    let total = 0;
    let count = 0;
    let ignoredReference = 0;
    raw = unzipSync(zip, {
      filter: (file) => {
        count += 1;
        total += file.originalSize;
        if (count > MAX_ENTRIES || total > MAX_UNZIPPED_BYTES) throw new BundleError('ZIP trop volumineux une fois décompressé.');
        // Les références ne sont jamais importées : inutile de les décompresser.
        if (/^(\.?\/)?([^/]+\/)?_reference\//.test(file.name)) { ignoredReference += 1; return false; }
        return true;
      },
    });
    if (ignoredReference) report.warnings.push(`${ignoredReference} fichier(s) de _reference/ ignoré(s) (lecture seule : styles globaux et partagés, templates).`);
  } catch (error) {
    report.errors.push(error instanceof BundleError ? error.message : 'Fichier ZIP illisible.');
    return report;
  }
  const files = normalizeEntries(raw);

  const manifest = files['manifest.json'];
  if (manifest) {
    try {
      const tenant = JSON.parse(strFromU8(manifest)).tenant;
      if (tenant && tenant !== shop.tenant) report.errors.push(`Ce pack appartient à la boutique « ${tenant} », pas à « ${shop.tenant} ».`);
    } catch { report.warnings.push('manifest.json illisible (ignoré).'); }
  }

  for (const [path, data] of Object.entries(files)) {
    if (path.startsWith('site/styles/')) {
      const name = path.slice('site/styles/'.length);
      if (!STYLE_FILES.includes(name)) { report.warnings.push(`${path} : fichier CSS non reconnu, ignoré.`); continue; }
      if (data.byteLength > MAX_CSS_BYTES) { report.errors.push(`${path} : trop volumineux (512 Ko maximum).`); continue; }
      const css = strFromU8(data);
      validateCss(name, css, report);
      report.styles[name] = css;
    } else if (path === 'site/seed/seed.json') {
      if (data.byteLength > MAX_SEED_BYTES) { report.errors.push('seed.json : trop volumineux (5 Mo maximum).'); continue; }
      try { report.seed = JSON.parse(strFromU8(data)); } catch { report.errors.push('seed.json : JSON invalide.'); }
    } else if (path.startsWith('site/seed/')) {
      const ext = extname(path).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) { report.warnings.push(`${path} : type de fichier non autorisé, ignoré.`); continue; }
      if (data.byteLength > MAX_IMAGE_BYTES) { report.errors.push(`${path} : image trop volumineuse (10 Mo maximum).`); continue; }
      if (ext === '.svg' && /<script|\son[a-z]+\s*=|javascript:/i.test(strFromU8(data))) { report.errors.push(`${path} : SVG avec script interdit.`); continue; }
      report.images.set(path, data);
    } else if (!path.startsWith('_reference/') && !['manifest.json', 'INSTRUCTIONS-IA.md', 'PROMPT.md', 'site/index.ts'].includes(path) && !path.startsWith('photos/')) {
      report.warnings.push(`${path} : fichier hors périmètre, ignoré.`);
    }
  }
  report.summary.styles = Object.keys(report.styles);
  report.summary.images = report.images.size;
  if (!report.seed && !report.errors.some((e) => e.startsWith('seed.json'))) report.errors.push('site/seed/seed.json introuvable dans le ZIP.');
  if (report.seed) {
    validateSeed(report.seed, shop, report.images, report);
    report.summary.products = report.seed.products?.length ?? 0;
    report.summary.categories = report.seed.categories?.length ?? 0;
    report.summary.blogs = report.seed.blogs?.length ?? 0;
    report.summary.pages = report.seed.pages?.length ?? 0;
  }
  return report;
}


/** Concatène les CSS du pack dans l'ordre de chargement (tokens → overrides). */
export function mergeStyles(styles: Record<string, string>): string {
  return STYLE_FILES.filter((name) => styles[name]?.trim())
    .map((name) => `/* ${name} */\n${styles[name].trim()}\n`)
    .join('\n');
}

/** Stocke les CSS du pack dans les réglages de la boutique ; un pack sans CSS conserve celles en place. */
async function saveCustomCss(strapi: Core.Strapi, shop: Shop, styles: Record<string, string>) {
  const css = mergeStyles(styles);
  if (!css) return;
  const documents = strapi.documents('api::setting.setting');
  const setting = await documents.findFirst({ filters: { shop: { documentId: shop.documentId } } as never });
  if (!setting) return;
  await documents.update({ documentId: setting.documentId, data: { customCss: css } as never });
}

/** Remplace le contenu de la boutique par le seed du pack (réglages, catalogue, blog, pages, accueil). */
export async function applyBundle(strapi: Core.Strapi, shop: Shop, bundle: ParsedBundle): Promise<void> {
  if (bundle.errors.length || !bundle.seed) throw new BundleError('Le pack contient des erreurs : import refusé.');
  if (shopLocks.has(shop.documentId)) throw new BundleError('Un import est déjà en cours pour cette boutique.', 409);
  shopLocks.add(shop.documentId);
  const tmp = mkdtempSync(join(tmpdir(), `site-import-${shop.tenant}-`));
  try {
    await createBackup(strapi, shop, 'avant-import');
    for (const [path, data] of bundle.images) {
      const target = join(tmp, path.slice('site/'.length));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, data);
    }
    const seedDir = join(tmp, 'seed');
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, 'seed.json'), JSON.stringify(bundle.seed));
    await strapi.requestContext.run(undefined as any, () => applySeed(strapi, shop, bundle.seed, seedDir, { replace: true }));
    await saveCustomCss(strapi, shop, bundle.styles);
  } finally {
    shopLocks.delete(shop.documentId);
    rmSync(tmp, { recursive: true, force: true });
  }
}

