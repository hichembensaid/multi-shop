'use strict';

// Importe un site (tenant) dans Strapi à partir de son dossier seed : utilisateur, boutique, réglages, pages,
// catégories, produits, blog et page d'accueil. Idempotent (les éléments existants ne sont pas modifiés,
// sauf les pages et les réglages manquants).
// Usage : node scripts/import-site.cjs <dossier-seed | seed.json>   (nécessite `npm run build` à jour)
// Mot de passe du compte boutique : variable SITE_OWNER_PASSWORD, sinon généré et affiché une seule fois.
// Format du seed : store/src/app/sites/SITE-GUIDE.md
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };

const block = (text) => String(text).split(/\n{2,}/).map((part) => ({ type: 'paragraph', children: [{ type: 'text', text: part }] }));
const heading = (level, text) => ({ type: 'heading', level, children: [{ type: 'text', text }] });

// Pages au format page builder : `blocks: [{id, type, data}]` (texte enrichi donné en chaîne), validées comme dans l'admin.
function pageBlocks(blocks, slug) {
  const { parseSections } = require(path.join(root, 'dist', 'src', 'utils', 'page-sections'));
  const input = blocks.map((b) => (b.type === 'richtext' && typeof b.data?.content === 'string' ? { ...b, data: { ...b.data, content: block(b.data.content) } } : b));
  const parsed = parseSections(input);
  if (parsed.error) throw new Error(`Page ${slug} : ${parsed.error}`);
  return parsed.sections;
}

function readSeed(arg) {
  if (!arg) throw new Error('Usage : node scripts/import-site.cjs <dossier-seed | seed.json>');
  const file = fs.existsSync(arg) && fs.statSync(arg).isDirectory() ? path.join(arg, 'seed.json') : arg;
  if (!fs.existsSync(file)) throw new Error(`Seed introuvable : ${file}`);
  return { seed: JSON.parse(fs.readFileSync(file, 'utf8')), dir: path.dirname(path.resolve(file)) };
}

async function main() {
  const { seed, dir } = readSeed(process.argv[2]);
  const TENANT = seed.tenant;
  if (!/^[a-z0-9-]{2,60}$/.test(TENANT || '')) throw new Error('seed.tenant invalide (a-z, 0-9, tirets).');
  const asset = (relative) => {
    const file = path.resolve(dir, relative);
    if (!fs.existsSync(file)) throw new Error(`Image introuvable : ${relative}`);
    return file;
  };

  process.chdir(root);
  const { createStrapi } = require('@strapi/strapi');
  const app = createStrapi({ appDir: root, distDir: path.join(root, 'dist') });
  await app.load();
  try {
    const docs = (uid) => app.documents(uid);

    // Médiathèque : dossier <tenant>/<name>.
    const folderQuery = app.db.query('plugin::upload.folder');
    const folderService = app.plugin('upload').service('folder');
    const ensureFolder = async (name, parent) =>
      (await folderQuery.findMany({ populate: { parent: true } })).find((f) => f.name === name && f.parent?.id === parent)
        ?? folderService.create({ name, parent }, { user: { id: 1 } });
    const tenantFolder = async (name) => {
      const rootFolder = await folderQuery.findOne({ where: { path: '/1' } });
      return ensureFolder(name, (await ensureFolder(TENANT, rootFolder.id)).id);
    };
    const upload = async (relative, folderName, uploadName) => {
      const source = asset(relative);
      const name = uploadName || path.basename(source);
      const tmp = path.join(os.tmpdir(), `${TENANT}-${name}`);
      fs.copyFileSync(source, tmp);
      const [file] = await app.plugin('upload').service('upload').upload({
        data: { fileInfo: { name, folder: (await tenantFolder(folderName)).id } },
        files: { filepath: tmp, originalFilename: name, mimetype: MIME[path.extname(name).toLowerCase()] || 'application/octet-stream', size: fs.statSync(tmp).size },
      });
      return file;
    };
    // Images produits/blog : copiées dans public/uploads/<tenant>/<kind>/ et référencées par URL.
    const copyImage = (relative, kind) => {
      if (!relative) return null;
      const source = asset(relative);
      const target = path.join(root, 'public', 'uploads', TENANT, kind);
      fs.mkdirSync(target, { recursive: true });
      fs.copyFileSync(source, path.join(target, path.basename(source)));
      return `/uploads/${TENANT}/${kind}/${path.basename(source)}`;
    };

    const owner = seed.owner || {};
    let user = await app.db.query('plugin::users-permissions.user').findOne({ where: { username: owner.username || TENANT } });
    if (!user) {
      const password = process.env.SITE_OWNER_PASSWORD || crypto.randomBytes(9).toString('base64url');
      const role = await app.db.query('plugin::users-permissions.role').findOne({ where: { type: 'authenticated' } });
      user = await app.plugin('users-permissions').service('user').add({
        username: owner.username || TENANT, email: owner.email || `${TENANT}@example.com`, password,
        provider: 'local', confirmed: true, blocked: false, userType: 'shop', role: role.id,
      });
      console.log(`Compte boutique : ${user.email} / ${password}   (à noter, affiché une seule fois)`);
    }

    let shop = await docs('api::shop.shop').findFirst({ filters: { tenant: TENANT } });
    if (!shop) {
      shop = await docs('api::shop.shop').create({
        data: {
          name: seed.shop.name, slug: TENANT, tenant: TENANT, subdomain: seed.shop.subdomain || TENANT,
          ...(seed.shop.domain ? { domain: seed.shop.domain } : {}), shopStatus: 'active', isDefault: false, owner: user.id,
        },
      });
      console.log('Boutique créée :', shop.documentId);
    }

    const upsert = async (uid, slug, data) => {
      const existing = await docs(uid).findFirst({ filters: { slug, tenant: TENANT } });
      if (existing) return existing;
      return docs(uid).create({ data: { ...data, slug, tenant: TENANT }, status: 'published' });
    };

    const categories = {};
    for (const { slug, ...rest } of seed.categories || []) categories[slug] = await upsert('api::category.category', slug, { isActive: true, ...rest });
    const blogCategories = {};
    for (const { slug, ...rest } of seed.blogCategories || []) blogCategories[slug] = await upsert('api::blog-category.blog-category', slug, { isActive: true, ...rest });

    for (const { slug, description, image, categories: cats = [], ...rest } of seed.products || []) {
      const url = copyImage(image, 'product');
      await upsert('api::product.product', slug, {
        stockStatus: 'in_stock', stockQuantity: 1, isActive: true, ...rest,
        description: block(description || rest.title), image: url, images: url ? [url] : [],
        categories: cats.map((c) => categories[c]?.documentId).filter(Boolean),
      });
    }
    for (const { slug, content, image, category, ...rest } of seed.blogs || []) {
      await upsert('api::blog.blog', slug, {
        authorName: seed.shop.name, publishedDate: new Date().toISOString(), readingTime: 3, ...rest,
        content: block(content || rest.excerpt || rest.title), image: copyImage(image, 'blog'),
        category: blogCategories[category]?.documentId,
      });
    }

    // Réglages : créés au premier import ; logo/favicon envoyés dans <tenant>/setting.
    const settingsDocs = docs('api::setting.setting');
    let settings = await settingsDocs.findFirst({ filters: { shop: { documentId: shop.documentId } } });
    const { logo, favicon, ...settingsData } = seed.settings || {};
    if (!settings) {
      settings = await settingsDocs.create({ data: { siteName: seed.shop.name, ...settingsData, shop: shop.documentId } });
      console.log('Réglages créés.');
    }
    const branding = {};
    if (logo && !settings.logo) branding.logo = (await upload(logo, 'setting')).url;
    if (favicon && !settings.favicon) branding.favicon = (await upload(favicon, 'setting')).url;
    if (Object.keys(branding).length) await settingsDocs.update({ documentId: settings.documentId, data: branding });

    for (const page of seed.pages || []) {
      const sections = page.sections || [];
      const blocks = page.blocks ? pageBlocks(page.blocks, page.slug) : undefined;
      const data = {
        slug: page.slug, title: page.title, tenant: TENANT, isActive: true,
        metaTitle: page.metaTitle || `${page.title} | ${seed.shop.name}`, metaDescription: page.metaDescription || sections[0]?.text || page.title,
        content: [heading(1, page.title), ...sections.flatMap((s) => [heading(2, s.heading), ...block(s.text)])],
        ...(blocks ? { sections: blocks } : {}),
      };
      const existing = await docs('api::page.page').findFirst({ filters: { slug: page.slug, tenant: TENANT } });
      if (existing) await docs('api::page.page').update({ documentId: existing.documentId, data });
      else await docs('api::page.page').create({ data });
    }

    if (seed.home && !(await docs('api::home.home').findFirst({ status: 'published', filters: { shop: { documentId: shop.documentId } } }))) {
      const home = seed.home;
      const productIds = async (refs) => {
        const all = await docs('api::product.product').findMany({ status: 'published', filters: { tenant: TENANT }, fields: ['documentId', 'slug'] });
        return (refs === 'all' || !refs ? all : all.filter((p) => refs.includes(p.slug))).map((p) => p.documentId);
      };
      const slides = [];
      for (const { image, ...slide } of home.heroSlides || []) {
        const file = await upload(image, 'home');
        slides.push({ ...slide, image: file.id, width: file.width || 500, height: file.height || 375 });
      }
      const banner = home.banner ? { ...home.banner, image: (await upload(home.banner.image, 'home')).id } : undefined;
      const created = await docs('api::home.home').create({
        data: {
          shop: shop.documentId, popularTerms: home.popularTerms, homeIntro: home.homeIntro, heroSlides: slides,
          reassuranceItems: home.reassuranceItems, banner,
          categories: (home.categories || Object.keys(categories)).map((c) => categories[c]?.documentId).filter(Boolean),
          flashProducts: await productIds(home.flashProducts), popularProducts: await productIds(home.popularProducts),
          bestSellers: await productIds(home.bestSellers), featuredProducts: await productIds(home.featuredProducts),
        },
      });
      await docs('api::home.home').publish({ documentId: created.documentId });
      console.log('Accueil créé et publié.');
    }
    console.log(`Import terminé : ${TENANT}`);
  } finally {
    await app.destroy();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
