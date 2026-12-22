import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Core } from '@strapi/strapi';

/**
 * Brief de refonte d'une boutique, destiné à une IA : BRIEF.md, brief.json, PROMPT.md et brief/ (logo, favicon).
 * Aucune donnée n'est inventée : ce qui manque ou ressemble à un texte par défaut est marqué « À COMPLÉTER ».
 */
export const TODO = 'À COMPLÉTER';

type Shop = { documentId: string; tenant?: string | null; name?: string | null; domain?: string | null };
type Entry = string | Uint8Array;
type Palette = { name: string; explanation: string; colors: Record<string, string> };

const PLACEHOLDER = /bienvenue chez|à renseigner|a renseigner|000 000|example\.(com|org)|__[A-Z_]+__|lorem ipsum/i;
const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_MIME: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.avif': 'image/avif' };

const clean = (value: unknown): string => {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
  return text && !PLACEHOLDER.test(text) ? text : '';
};
const orTodo = (value: unknown) => clean(value) || TODO;
const stripHtml = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text);

function collectText(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') { const t = stripHtml(value); if (t && !/^(https?:|\/|#)/.test(t) && t.length > 2) out.push(t); }
  else if (Array.isArray(value)) value.forEach((v) => collectText(v, out));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => { if (!['id', 'type', 'image', 'icon', 'url', 'href'].includes(k)) collectText(v, out); });
  return out;
}

// ---- Couleurs ----
function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hsl(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function buildPalettes(primary: string, accent: string): Palette[] {
  const [h, s, l] = hexToHsl(primary);
  const sat = clamp(s, 0.25, 0.85);
  const accentHex = accent || hsl(h + 30, clamp(sat, 0.4, 0.75), 0.55);
  return [
    {
      name: 'Fidèle à l\'identité',
      explanation: 'Reprend la couleur actuelle de la boutique avec ses déclinaisons (survol, fonds teintés) : continuité maximale pour les clients existants.',
      colors: { primaire: primary, 'primaire-survol': hsl(h, s, clamp(l - 0.08)), 'primaire-clair': hsl(h, clamp(s, 0, 0.5), 0.93), accent: accentHex, fond: hsl(h, clamp(s, 0, 0.3), 0.97), texte: hsl(h, clamp(s, 0, 0.3), 0.14) },
    },
    {
      name: 'Contrastée et dynamique',
      explanation: 'Associe la couleur actuelle à son complémentaire pour des boutons et appels à l\'action très visibles, sur fond clair : plus énergique et orientée conversion.',
      colors: { primaire: primary, accent: hsl(h + 180, clamp(sat, 0.5, 0.85), 0.5), 'fond-sombre': hsl(h, clamp(s, 0.2, 0.5), 0.12), fond: '#ffffff', 'fond-doux': hsl(h + 180, 0.3, 0.96), texte: hsl(h, 0.2, 0.1) },
    },
    {
      name: 'Sobre et premium',
      explanation: 'Teintes désaturées autour de la même tonalité, neutres chauds et accent discret : image haut de gamme, élégante et intemporelle.',
      colors: { primaire: hsl(h, clamp(s * 0.45, 0.12, 0.4), 0.28), accent: hsl(h + 15, 0.4, 0.62), fond: hsl(h, 0.12, 0.96), 'fond-alternatif': hsl(h, 0.1, 0.9), texte: hsl(h, 0.15, 0.12), 'texte-attenue': hsl(h, 0.08, 0.42) },
    },
  ];
}

// ---- Données ----
const readJson = (file: string) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

async function safeFind(strapi: Core.Strapi, uid: string, params: Record<string, unknown>): Promise<any[]> {
  try { return (await (strapi.documents as any)(uid).findMany(params)) ?? []; } catch { return []; }
}

function readImage(value: string, seedDir: string): { data: Uint8Array; ext: string } | null {
  if (!value || /^https?:\/\//i.test(value)) return null;
  const candidates = value.startsWith('/uploads/') ? [join(process.cwd(), 'public', value)] : [join(seedDir, value)];
  for (const file of candidates) {
    if (existsSync(file) && IMAGE_MIME[extname(file).toLowerCase()]) return { data: readFileSync(file), ext: extname(file).toLowerCase() };
  }
  return null;
}

const publicUrl = (value: string, siteUrl: string) => {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return siteUrl && value.startsWith('/') ? `${siteUrl.replace(/\/+$/, '')}${value}` : '';
};

export async function buildBriefFiles(strapi: Core.Strapi, shop: Shop, siteDir: string): Promise<Record<string, Entry>> {
  const seedDir = join(siteDir, 'seed');
  const seed = readJson(join(seedDir, 'seed.json')) ?? {};
  const tenant = shop.tenant ?? '';
  const shopName = shop.name || tenant;

  const dbSetting = (await safeFind(strapi, 'api::setting.setting', { filters: { shop: { documentId: shop.documentId } }, limit: 1 }))[0];
  const setting: Record<string, any> = { ...(seed.settings ?? {}), ...Object.fromEntries(Object.entries(dbSetting ?? {}).filter(([, v]) => v !== null && v !== '')) };

  let categories: string[] = (await safeFind(strapi, 'api::category.category', { filters: { tenant }, limit: 100 })).map((c) => clean(c.name)).filter(Boolean);
  if (!categories.length) categories = (seed.categories ?? []).map((c: any) => clean(c.name)).filter(Boolean);
  let products = (await safeFind(strapi, 'api::product.product', { filters: { tenant }, limit: 100 })).map((p) => ({ title: clean(p.title), description: clean(p.description) }));
  if (!products.length) products = (seed.products ?? []).map((p: any) => ({ title: clean(p.title), description: clean(p.description) }));
  products = products.filter((p) => p.title);
  const aboutDb = (await safeFind(strapi, 'api::page.page', { filters: { tenant, slug: 'a-propos' }, limit: 1 }))[0];
  const aboutSource = aboutDb?.sections?.length ? aboutDb.sections : aboutDb?.content ?? (seed.pages ?? []).find((p: any) => p.slug === 'a-propos')?.sections;
  const about = shorten(collectText(aboutSource).join(' '), 700);

  // Description : uniquement déduite des données existantes
  const parts: string[] = [];
  const tagline = clean(setting.tagline);
  const metaDescription = clean(setting.metaDescription);
  if (tagline) parts.push(`${tagline}.`.replace(/\.\.$/, '.'));
  if (metaDescription && metaDescription !== tagline) parts.push(metaDescription);
  if (about) parts.push(about);
  if (categories.length) parts.push(`Catégories proposées : ${categories.join(', ')}.`);
  const sample = products.slice(0, 8).map((p) => p.title);
  if (sample.length) parts.push(`Exemples de produits : ${sample.join(', ')}.`);
  const activity = parts.join('\n\n');

  // Couleurs
  const tokens = existsSync(join(siteDir, 'styles', 'tokens.css')) ? readFileSync(join(siteDir, 'styles', 'tokens.css'), 'utf8') : '';
  const fromTokens = (name: string) => tokens.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\b`))?.[1] ?? '';
  const themeColor = [setting.themeColor, fromTokens('--color-primary')].find((c) => typeof c === 'string' && HEX.test(c)) ?? '';
  const themeAccent = [setting.themeAccent, fromTokens('--color-warning')].find((c) => typeof c === 'string' && HEX.test(c)) ?? '';
  const palettes = themeColor ? buildPalettes(themeColor.toLowerCase(), themeAccent.toLowerCase()) : [];

  // Images
  const files: Record<string, Entry> = {};
  const siteUrl = clean(setting.siteUrl) || (shop.domain ? `https://${shop.domain}` : '');
  const imageInfo = (key: 'logo' | 'favicon') => {
    const value = typeof setting[key] === 'string' ? setting[key] : '';
    const image = readImage(value, seedDir);
    const file = image ? `brief/${key}${image.ext}` : null;
    if (image && file) files[file] = image.data;
    return { file: file ?? TODO, url: publicUrl(value, siteUrl) || TODO };
  };
  const logo = imageInfo('logo');
  const favicon = imageInfo('favicon');

  const contact = {
    email: orTodo(setting.email), telephone: orTodo(setting.phone), whatsapp: orTodo(setting.whatsapp),
    adresse: [clean(setting.addressLine), clean(setting.postalCode), clean(setting.city), clean(setting.country)].filter(Boolean).join(', ') || TODO,
    horaires: orTodo(setting.openingHours),
  };
  const links = {
    siteWeb: siteUrl || TODO, facebook: orTodo(setting.facebookUrl), instagram: orTodo(setting.instagramUrl),
    googleMaps: orTodo(setting.mapUrl), tiktok: orTodo(setting.tiktokUrl), youtube: orTodo(setting.youtubeUrl),
  };
  const extra = {
    devise: orTodo(setting.currency), livraison: orTodo(setting.shippingInfo), langue: 'fr',
    pays: orTodo(setting.country),
    nombreProduits: products.length || TODO, categories: categories.length ? categories : TODO,
  };

  const brief = {
    boutique: { nom: shopName, identifiant: tenant, domaine: shop.domain || TODO, accroche: orTodo(setting.tagline) },
    activite: { description: activity || TODO, statut: activity ? 'déduite des données de la boutique, à valider' : TODO },
    logo, favicon,
    couleursActuelles: { primaire: themeColor || TODO, accent: themeAccent || TODO },
    palettesProposees: palettes.length ? palettes : TODO,
    liens: links, contact, informationsUtiles: extra,
  };
  files['brief.json'] = JSON.stringify(brief, null, 2);

  const md = renderMarkdown(brief, palettes);
  files['BRIEF.md'] = md;
  files['PROMPT.md'] = renderPrompt(shopName, md);
  return files;
}

function renderMarkdown(b: any, palettes: Palette[]): string {
  const line = (label: string, value: unknown) => `- **${label}** : ${value}`;
  const paletteMd = palettes.length
    ? palettes.map((p, i) => `### Palette ${i + 1} — ${p.name}\n\n${p.explanation}\n\n${Object.entries(p.colors).map(([k, v]) => `- ${k} : \`${v}\``).join('\n')}`).join('\n\n')
    : `Couleur actuelle inconnue : ${TODO}`;
  return `# Brief de refonte — ${b.boutique.nom}

> Les champs « ${TODO} » n'ont pas été renseignés dans la boutique : ne rien inventer, les signaler ou demander.

## Identité

${line('Nom', b.boutique.nom)}
${line('Identifiant', b.boutique.identifiant)}
${line('Domaine', b.boutique.domaine)}
${line('Accroche', b.boutique.accroche)}
${line('Couleur principale actuelle', b.couleursActuelles.primaire)}
${line('Couleur d\'accent actuelle', b.couleursActuelles.accent)}

## Logo

${line('Fichier (dans le ZIP)', b.logo.file)}
${line('URL publique', b.logo.url)}
${line('Favicon (fichier)', b.favicon.file)}
${line('Favicon (URL)', b.favicon.url)}

## Activité et offre (${b.activite.statut})

${b.activite.description}

## Trois propositions de palettes

${paletteMd}

## Liens en ligne

${line('Site web', b.liens.siteWeb)}
${line('Facebook', b.liens.facebook)}
${line('Instagram', b.liens.instagram)}
${line('Google Maps', b.liens.googleMaps)}
${line('TikTok', b.liens.tiktok)}
${line('YouTube', b.liens.youtube)}

## Contact et horaires

${line('E-mail', b.contact.email)}
${line('Téléphone', b.contact.telephone)}
${line('WhatsApp', b.contact.whatsapp)}
${line('Adresse', b.contact.adresse)}
${line('Horaires', b.contact.horaires)}

## Autres informations utiles

${line('Devise', b.informationsUtiles.devise)}
${line('Livraison', b.informationsUtiles.livraison)}
${line('Langue du site', b.informationsUtiles.langue)}
${line('Pays', b.informationsUtiles.pays)}
${line('Nombre de produits', b.informationsUtiles.nombreProduits)}
${line('Catégories', Array.isArray(b.informationsUtiles.categories) ? b.informationsUtiles.categories.join(', ') : b.informationsUtiles.categories)}
`;
}

function renderPrompt(name: string, briefMd: string): string {
  return `# Prompt prêt à l'emploi — refonte de « ${name} »

Copiez tout ce qui suit dans ChatGPT (ou un autre outil d'IA). Joignez le logo du dossier \`brief/\` si l'outil accepte les images.

---

Tu es directeur artistique et consultant e-commerce senior. Je te confie la refonte de ma boutique en ligne « ${name} ».

Voici le brief complet de la boutique : activité, identité, palettes de départ, liens et coordonnées.

${briefMd}

## Règles

- Appuie-toi uniquement sur les informations du brief. Pour tout champ « ${TODO} », ne fabrique pas de donnée : signale-le dans une liste « Informations à me demander » et pose-moi tes questions à la fin.
- Tiens compte de l'activité, du logo et de l'identité actuelle (couleurs, ton). Les trois palettes fournies sont des points de départ : critique-les, choisis-en une ou propose-en une meilleure, en justifiant.
- Réponds en français, de façon structurée et concrète.

## Si tu fournis aussi les fichiers du site (ZIP ré-importable)

Lis \`INSTRUCTIONS-IA.md\` et respecte-le : seuls \`site/styles/*.css\`, \`site/seed/seed.json\` et \`site/seed/images/*\` sont importés.
Points qui font échouer l'import : images de blocs introuvables dans \`site/seed/images/\`, \`@import\` ou \`javascript:\` dans les CSS,
slugs invalides, pages légales manquantes, champs inconnus dans les blocs (voir \`_reference/page-blocks/*.json\`).

## Livrables attendus

1. **Analyse** : lecture de l'activité, de la cible probable et du positionnement (à valider avec moi).
2. **Direction artistique** : concept, ambiance, style des visuels et des photos, éléments graphiques, iconographie.
3. **Palette de couleurs** : palette finale avec codes hexadécimaux (primaire, secondaire, accent, fonds, textes) et règles d'usage, contraste AA vérifié.
4. **Typographies** : 2 polices maximum (titres et texte), avec hiérarchie des tailles et alternatives de repli.
5. **Structure des pages** : arborescence du site et, pour l'accueil, la fiche produit, la boutique/catalogue, le blog, la page « À propos » et la page contact, la liste ordonnée des sections avec leur objectif.
6. **Maquette de l'accueil** : description section par section (ou schéma texte) du haut de page jusqu'au pied de page, version mobile incluse.
7. **Recommandations de contenu** : textes d'accroche, titres, descriptions types de produits, appels à l'action, idées d'articles de blog, conseils de photographie.
8. **Ton éditorial** : personnalité de la marque, vocabulaire à privilégier et à éviter, exemples de phrases.
9. **Plan de mise en œuvre** : priorités, ce qui peut être fait rapidement et ce qui demande plus de travail.

Commence par lister les informations manquantes, puis livre les éléments ci-dessus.
`;
}
