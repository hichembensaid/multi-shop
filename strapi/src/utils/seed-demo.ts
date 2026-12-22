import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';
import type { Core } from '@strapi/strapi';
import { storeDir } from './site-folder';
import { mapBlockImages, parseSections } from './page-sections';

type Shop = { documentId: string; tenant?: string | null; name?: string | null; domain?: string | null; slug?: string | null };

const MIME: Record<string, string> = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };
const block = (text: string) => String(text).split(/\n{2,}/).map((part) => ({ type: 'paragraph', children: [{ type: 'text', text: part }] }));
const heading = (level: number, text: string) => ({ type: 'heading', level, children: [{ type: 'text', text }] });

/**
 * Alimente une nouvelle boutique avec des données fictives (lorem ipsum) issues de store/src/app/sites/_template/seed :
 * catégories, produits, blog, pages, réglages, logo et page d'accueil complète. Ne fait rien si la boutique a déjà des produits.
 * Hors développement local (dossier du store absent), les données fictives ne sont pas créées.
 */
export async function seedDemoShop(strapi: Core.Strapi, shop: Shop): Promise<void> {
  const tenant = shop.tenant;
  const dir = storeDir();
  if (!tenant || !dir) return;
  const templateDir = join(dir, 'src', 'app', 'sites', '_template', 'seed');
  const seedFile = join(templateDir, 'seed.json');
  if (!existsSync(seedFile)) return;

  const docs = (uid: string) => (strapi as any).documents(uid);
  if (await docs('api::product.product').findFirst({ filters: { tenant } })) return;

  const name = shop.name || tenant;
  const values: Record<string, string> = {
    __ID__: tenant, __NAME__: name, __DOMAIN__: shop.domain || `${shop.slug || tenant}.tn`,
    __TAGLINE__: `Bienvenue chez ${name}`, __CATEGORY_NAME__: 'Catégorie',
  };
  let raw = readFileSync(seedFile, 'utf8');
  for (const [marker, value] of Object.entries(values)) raw = raw.replaceAll(marker, JSON.stringify(value).slice(1, -1));
  const seed = JSON.parse(raw);

  await applySeed(strapi, shop, seed, templateDir);
}

async function removeDocuments(strapi: Core.Strapi, uid: string, where: Record<string, unknown>) {
  const rows = await strapi.db.query(uid as any).findMany({ where, select: ['documentId'] });
  for (const documentId of new Set(rows.map((row: any) => row.documentId).filter(Boolean))) {
    await strapi.documents(uid as any).delete({ documentId: documentId as string });
  }
}

export type ApplySeedOptions = { replace?: boolean };

/**
 * Applique un seed (format SITE-GUIDE.md) à une boutique ; les images sont lues relativement à assetDir.
 * `replace` : supprime d'abord catalogue, blog, pages et accueil, puis écrase réglages, navigation et bandeau.
 */
export async function applySeed(strapi: Core.Strapi, shop: Shop, seed: any, assetDir: string, options: ApplySeedOptions = {}): Promise<void> {
  const tenant = shop.tenant;
  if (!tenant) throw new Error('Boutique sans identifiant (tenant).');
  const replace = options.replace === true;
  const name = shop.name || tenant;
  const docs = (uid: string) => (strapi as any).documents(uid);
  const asset = (relative: string) => join(assetDir, relative);
  const root = process.cwd();

  if (replace) {
    for (const uid of ['api::product.product', 'api::blog.blog', 'api::category.category', 'api::blog-category.blog-category', 'api::page.page']) {
      await removeDocuments(strapi, uid, { tenant });
    }
    await removeDocuments(strapi, 'api::home.home', { shop: { documentId: shop.documentId } });
  }

  const folderQuery = strapi.db.query('plugin::upload.folder');
  const folderService = strapi.plugin('upload').service('folder');
  const ensureFolder = async (folderName: string, parent: number) =>
    (await folderQuery.findMany({ populate: { parent: true } })).find((f: any) => f.name === folderName && f.parent?.id === parent)
      ?? folderService.create({ name: folderName, parent }, { user: { id: 1 } });
  const tenantFolder = async (folderName: string) => {
    const rootFolder = await folderQuery.findOne({ where: { path: '/1' } });
    return ensureFolder(folderName, (await ensureFolder(tenant, rootFolder.id)).id);
  };
  const upload = async (relative: string, folderName: string) => {
    const source = asset(relative);
    const fileName = basename(source);
    const tmp = join(tmpdir(), `${tenant}-${fileName}`);
    copyFileSync(source, tmp);
    const [file] = await strapi.plugin('upload').service('upload').upload({
      data: { fileInfo: { name: fileName, folder: (await tenantFolder(folderName)).id } },
      files: { filepath: tmp, originalFilename: fileName, mimetype: MIME[extname(fileName).toLowerCase()] || 'application/octet-stream', size: statSync(tmp).size },
    });
    return file;
  };
  // Copie l'image dans public/uploads/<tenant>/<kind>/ avec ses variantes small_/large_ (attendues par la vitrine),
  // puis l'enregistre dans la médiathèque (dossier <tenant>/<kind>).
  const copyImage = async (relative: string | undefined, kind: string) => {
    if (!relative) return null;
    const source = asset(relative);
    const fileName = basename(source);
    const ext = extname(fileName).toLowerCase();
    const target = join(root, 'public', 'uploads', tenant, kind);
    mkdirSync(target, { recursive: true });
    copyFileSync(source, join(target, fileName));
    const url = `/uploads/${tenant}/${kind}/${fileName}`;
    try {
      const hash = basename(fileName, ext);
      const formats: Record<string, unknown> = {};
      const original = await sharp(source).metadata();
      for (const [prefix, width] of Object.entries({ small: 500, large: 1000 })) {
        const variant = `${prefix}_${fileName}`;
        const buffer = await sharp(source).rotate().resize({ width, withoutEnlargement: true })
          .webp({ quality: 80 }).toBuffer();
        writeFileSync(join(target, variant), buffer);
        const meta = await sharp(buffer).metadata();
        formats[prefix] = {
          name: variant, hash: `${prefix}_${hash}`, ext, mime: MIME[ext], path: null, width: meta.width, height: meta.height,
          size: Number((buffer.length / 1024).toFixed(2)), sizeInBytes: buffer.length, url: `/uploads/${tenant}/${kind}/${variant}`,
        };
      }
      const query = strapi.db.query('plugin::upload.file');
      if (!(await query.findOne({ where: { url } }))) {
        const folder = await tenantFolder(kind);
        await query.create({
          data: {
            name: fileName, hash, ext, mime: MIME[ext], size: Number((statSync(source).size / 1024).toFixed(2)),
            width: original.width ?? null, height: original.height ?? null, formats,
            provider: 'local', url, folderPath: folder.path, folder: folder.id,
          },
        });
      }
    } catch (error) {
      strapi.log.warn(`Image ${url} : variantes ou médiathèque non générées (${(error as Error).message}).`);
    }
    return url;
  };
  const upsert = async (uid: string, slug: string, data: Record<string, unknown>) => {
    const existing = await docs(uid).findFirst({ filters: { slug, tenant } });
    return existing ?? docs(uid).create({ data: { ...data, slug, tenant }, status: 'published' });
  };

  const categories: Record<string, any> = {};
  for (const { slug, ...rest } of seed.categories ?? []) categories[slug] = await upsert('api::category.category', slug, { isActive: true, ...rest });
  const blogCategories: Record<string, any> = {};
  for (const { slug, ...rest } of seed.blogCategories ?? []) blogCategories[slug] = await upsert('api::blog-category.blog-category', slug, { isActive: true, ...rest });

  for (const { slug, description, image, categories: cats = [], ...rest } of seed.products ?? []) {
    const url = await copyImage(image, 'product');
    await upsert('api::product.product', slug, {
      stockStatus: 'in_stock', stockQuantity: 10, isActive: true, ...rest,
      description: block(description || rest.title), image: url, images: url ? [url] : [],
      categories: cats.map((c: string) => categories[c]?.documentId).filter(Boolean),
    });
  }
  for (const { slug, content, image, category, ...rest } of seed.blogs ?? []) {
    await upsert('api::blog.blog', slug, {
      authorName: name, publishedDate: new Date().toISOString(), readingTime: 3, ...rest,
      content: block(content || rest.excerpt || rest.title), image: await copyImage(image, 'blog'),
      category: blogCategories[category]?.documentId,
    });
  }

  const settingsDocs = docs('api::setting.setting');
  const settings = await settingsDocs.findFirst({ filters: { shop: { documentId: shop.documentId } } });
  if (settings) {
    const { logo, favicon, ...settingsData } = seed.settings ?? {};
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(settingsData))     if (replace || settings[key] === null || settings[key] === undefined || settings[key] === '') patch[key] = value;
        if (logo && (replace || !settings.logo)) patch.logo = (await upload(logo, 'setting')).url;
        if (favicon && (replace || !settings.favicon)) patch.favicon = (await upload(favicon, 'setting')).url;
    if (Object.keys(patch).length) await settingsDocs.update({ documentId: settings.documentId, data: patch });
  }

  const pageIds: Record<string, string> = {};
  for (const page of seed.pages ?? []) {
    const sections = page.sections ?? [];
    const existing = await docs('api::page.page').findFirst({ filters: { slug: page.slug, tenant } });
    const content = [heading(1, page.title), ...sections.flatMap((s: any) => [heading(2, s.heading), ...block(s.text)])];
    // Un bloc texte reprenant le contenu ; la page « à propos » ajoute un bloc hero d'exemple vers la page contact.
    const blocks: { id: string; type: string; data: Record<string, unknown> }[] = [{ id: 'texte', type: 'richtext', data: { content } }];
    if (Array.isArray(page.blocks)) {
      const paths = new Set<string>();
      mapBlockImages(page.blocks, (path) => { paths.add(path); return path; });
      const urls = new Map<string, string>();
      for (const path of paths) urls.set(path, (await upload(path, 'page')).url);
      const mapped = mapBlockImages(page.blocks, (path) => urls.get(path) ?? path);
      const input = mapped.map((b: any) => (b.type === 'richtext' && typeof b.data?.content === 'string' ? { ...b, data: { ...b.data, content: block(b.data.content) } } : b));
      const parsed = parseSections(input);
      if ('error' in parsed) throw new Error(`Page ${page.slug} : ${parsed.error}`);
      blocks.splice(0, blocks.length, ...parsed.sections);
    } else if (page.slug === 'a-propos') {
      blocks.push({ id: 'contact', type: 'hero', data: {
        title: 'Une question ?', subtitle: 'Notre équipe vous répond avec plaisir.', image: '', align: 'center', ctaLabel: 'Nous contacter', ctaLink: '/contact',
      } });
    }
    const data = {
      slug: page.slug, title: page.title, tenant, isActive: true,
      metaTitle: page.metaTitle || `${page.title} | ${name}`, metaDescription: page.metaDescription || sections[0]?.text || page.title,
      content, sections: blocks,
    };
    const saved = existing
      ? await docs('api::page.page').update({ documentId: existing.documentId, data })
      : await docs('api::page.page').create({ data });
    pageIds[page.slug] = (saved ?? existing).documentId;
  }

  // Navigation par défaut des nouvelles boutiques ; une configuration déjà saisie dans l'admin n'est jamais écrasée.
  const navSettings = await settingsDocs.findFirst({ filters: { shop: { documentId: shop.documentId } } });
  if (navSettings && (replace || !navSettings.navigation)) {
    const pageItems = (slugs: string[]) => slugs.filter((s) => pageIds[s]).map((s) => ({ type: 'page', page: pageIds[s] }));
    const navigation = {
      'desktop-nav': [{ type: 'system', key: 'home' }, { type: 'system', key: 'catalog' }, { type: 'system', key: 'blog' },
        { type: 'system', key: 'booking' }, ...pageItems(['a-propos']), { type: 'system', key: 'contact' }],
      'footer-nav': [{ type: 'system', key: 'home' }, { type: 'system', key: 'catalog' }, { type: 'system', key: 'contact' }],
      sidenav: [{ type: 'system', key: 'home' }, { type: 'system', key: 'catalog' }, { type: 'system', key: 'blog' },
        ...pageItems(['a-propos', 'aide']), { type: 'system', key: 'contact' }],
      'footer-bottom': pageItems(['a-propos', 'cgv', 'livraison-retours', 'garantie', 'mentions-legales', 'confidentialite', 'aide']),
    };
    await settingsDocs.update({ documentId: navSettings.documentId, data: { navigation } });
  }

  // Bandeau d'annonce d'exemple, désactivé : à activer depuis « Mise en page ».
  const layoutSettings = await settingsDocs.findFirst({ filters: { shop: { documentId: shop.documentId } } });
  if (layoutSettings && !layoutSettings.layout && !seed.settings?.layout) {
    const announcement = { enabled: false, message: 'Livraison offerte dès 100 DT', linkLabel: 'Découvrir', linkUrl: '/boutique', tone: 'promo', dismissible: true };
    await settingsDocs.update({ documentId: layoutSettings.documentId, data: { layout: { announcement } } });
  }

  const home = seed.home;
  if (home && !(await docs('api::home.home').findFirst({ status: 'published', filters: { shop: { documentId: shop.documentId } } }))) {
    const all = await docs('api::product.product').findMany({ status: 'published', filters: { tenant }, fields: ['documentId', 'slug'] });
    const ids = all.map((p: any) => p.documentId);
    // Import d'un seed fourni : les listes (« all » ou slugs) du seed sont respectées.
    const refIds = (refs: unknown, fallback: string[]) => {
      if (!replace) return fallback;
      if (refs === 'all') return ids;
      return Array.isArray(refs) ? all.filter((p: any) => refs.includes(p.slug)).map((p: any) => p.documentId) : fallback;
    };
    const slides = [];
    for (const { image, ...slide } of home.heroSlides ?? []) {
      const file = await upload(image, 'home');
      slides.push({ ...slide, image: file.id, width: file.width || 500, height: file.height || 375 });
    }
    const banner = home.banner ? { ...home.banner, image: (await upload(home.banner.image, 'home')).id } : undefined;
    const created = await docs('api::home.home').create({
      data: {
        shop: shop.documentId, popularTerms: home.popularTerms, homeIntro: home.homeIntro, heroSlides: slides,
        reassuranceItems: home.reassuranceItems, banner,
        categories: (home.categories ?? Object.keys(categories)).map((c: string) => categories[c]?.documentId).filter(Boolean),
        flashProducts: refIds(home.flashProducts, ids.slice(0, 6)), popularProducts: refIds(home.popularProducts, ids.slice(0, 8)),
        bestSellers: refIds(home.bestSellers, ids.slice(3, 9)), featuredProducts: refIds(home.featuredProducts, ids.slice(0, 9)),
      },
    });
    await docs('api::home.home').publish({ documentId: created.documentId });
  }
}
