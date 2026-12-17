'use strict';

// Crée le tenant "secondelife" : 1 utilisateur boutique, 1 boutique, 1 catégorie, 3 produits, 2 articles de blog.
// Idempotent. Usage : node scripts/seed-secondelife.cjs   (nécessite `npm run build` à jour)
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '..');
const TENANT = 'secondelife';
const USER = { username: 'secondelife', email: 'secondelife@example.com', password: process.env.SECONDELIFE_PASSWORD || 'SecondeLife#2026' };

const block = (text) => [{ type: 'paragraph', children: [{ type: 'text', text }] }];

const PRODUCTS = [
  { slug: 'secondelife-fauteuil-vintage', title: 'Fauteuil vintage restauré', priceCents: 29000, text: 'Fauteuil des années 70 entièrement restauré.' },
  { slug: 'secondelife-table-basse-bois', title: 'Table basse en bois massif', priceCents: 18000, text: 'Table basse en bois massif récupéré et poncé à la main.' },
  { slug: 'secondelife-lampe-industrielle', title: 'Lampe industrielle', priceCents: 9500, text: 'Lampe d’atelier industrielle remise à neuf.' },
];

const BLOGS = [
  { slug: 'secondelife-pourquoi-seconde-main', title: 'Pourquoi choisir le meuble de seconde main', excerpt: 'Économie, durabilité et caractère : les avantages du réemploi.' },
  { slug: 'secondelife-restaurer-un-fauteuil', title: 'Comment restaurer un fauteuil vintage', excerpt: 'Les étapes clés pour redonner vie à un vieux fauteuil.' },
];

const PAGES = [
  ['a-propos', 'À propos', [
    ['Notre histoire', 'Seconde Life restaure et revend des meubles de seconde main : des pièces uniques, remises à neuf avec soin dans notre atelier de Tunis.'],
    ['Notre démarche', 'Nous croyons au réemploi : donner une seconde vie aux meubles, c’est économique, durable et plein de caractère.'],
  ]],
  ['aide', 'Aide et FAQ', [
    ['Comment commander ?', 'Ajoutez les pièces au panier puis validez la commande. Nous vous appelons pour la confirmer.'],
    ['Une question ?', 'Écrivez-nous via la page contact, nous répondons sous 24 heures.'],
  ]],
  ['cgv', 'Conditions générales de vente', [
    ['1. Vendeur', 'Seconde Life, 1 rue du Réemploi, 1000 Tunis, Tunisie.'],
    ['2. Commandes', 'Les commandes sont confirmées par téléphone. Chaque pièce étant unique, le stock est limité à un exemplaire.'],
    ['3. Prix et paiement', 'Les prix sont indiqués en dinars tunisiens (DT), toutes taxes comprises. Le paiement s’effectue à la livraison.'],
  ]],
  ['garantie', 'Garantie', [
    ['Contrôle avant vente', 'Tous nos meubles sont contrôlés et restaurés avant la vente.'],
    ['Garantie de 3 mois', 'Un défaut de restauration constaté dans les 3 mois est réparé gratuitement.'],
  ]],
  ['livraison-retours', 'Livraison et retours', [
    ['Livraison', 'Livraison partout en Tunisie, sous 3 à 7 jours ouvrés.'],
    ['Retours', 'Retour possible sous 7 jours si la pièce ne correspond pas à sa description.'],
  ]],
  ['mentions-legales', 'Mentions légales', [
    ['Éditeur', 'Seconde Life, boutique de démonstration, 1 rue du Réemploi, 1000 Tunis, Tunisie.'],
    ['Propriété intellectuelle', 'Les textes, photographies et éléments graphiques du site sont la propriété de Seconde Life.'],
  ]],
  ['confidentialite', 'Politique de confidentialité', [
    ['Données collectées', 'Vos données sont utilisées uniquement pour traiter vos commandes et demandes de contact.'],
    ['Vos droits', 'Vous pouvez demander l’accès, la rectification ou la suppression de vos données en nous écrivant.'],
  ]],
];

const heading = (level, text) => ({ type: 'heading', level, children: [{ type: 'text', text }] });

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="72" viewBox="0 0 240 72"><circle cx="36" cy="36" r="26" fill="#2f7d4f"/><path d="M36 20c-9 0-16 7-16 16h6a10 10 0 0 1 10-10v6l9-9-9-9z" fill="#fff"/><text x="72" y="45" font-family="Arial,Helvetica,sans-serif" font-size="26" font-weight="700" fill="#2f7d4f">Seconde Life</text></svg>`;
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2f7d4f"/><path d="M32 14c-10 0-18 8-18 18h7a11 11 0 0 1 11-11v7l10-10-10-10z" fill="#fff"/></svg>`;

// Dossier media-library <tenant>/<name> (créé au besoin).
async function ensureTenantFolder(app, name) {
  const folderQuery = app.db.query('plugin::upload.folder');
  const folderService = app.plugin('upload').service('folder');
  const admin = { user: { id: 1 } };
  const find = async (folderName, parent) =>
    (await folderQuery.findMany({ populate: { parent: true } })).find((f) => f.name === folderName && f.parent?.id === parent)
      ?? folderService.create({ name: folderName, parent }, admin);
  const rootFolder = await folderQuery.findOne({ where: { path: '/1' } });
  const shopFolder = await find(TENANT, rootFolder.id);
  return find(name, shopFolder.id);
}

// Logo et favicon propres à la boutique : fichiers SVG envoyés dans <tenant>/setting, URLs stockées dans les réglages.
async function seedBranding(app, settings) {
  const siteUrl = settings.siteUrl || process.env.SECONDELIFE_SITE_URL || 'http://secondelife.localhost:4200';
  if (settings.logo && settings.favicon && settings.siteUrl) return settings;
  const data = { siteUrl };
  if (!settings.logo || !settings.favicon) {
    const folder = await ensureTenantFolder(app, 'setting');
    const upload = async (name, svg) => {
      const tmp = path.join(require('node:os').tmpdir(), name);
      fs.writeFileSync(tmp, svg);
      const [file] = await app.plugin('upload').service('upload').upload({
        data: { fileInfo: { name, folder: folder.id } },
        files: { filepath: tmp, originalFilename: name, mimetype: 'image/svg+xml', size: fs.statSync(tmp).size },
      });
      return file.url;
    };
    data.logo = await upload('logo.svg', LOGO_SVG);
    data.favicon = await upload('favicon.svg', FAVICON_SVG);
  }
  console.log('Branding:', data);
  return app.documents('api::setting.setting').update({ documentId: settings.documentId, data });
}

async function seedSettingsAndPages(app, shop) {
  const settings = app.documents('api::setting.setting');
  let current = await settings.findFirst({ filters: { shop: { documentId: shop.documentId } } });
  if (!current) {
    current = await settings.create({
      data: {
        siteName: 'Seconde Life', tagline: 'Le meuble de seconde main restauré', email: USER.email, phone: '+216 70 000 000',
        addressLine: '1 rue du Réemploi', city: 'Tunis', postalCode: '1000', country: 'Tunisie',
        openingHours: 'Lun-Sam : 9h - 18h', currency: 'DT', shippingInfo: 'Livraison partout en Tunisie.',
        metaTitle: 'Seconde Life', metaDescription: 'Meubles de seconde main restaurés.',
        copyright: '© Seconde Life', siteUrl: process.env.SECONDELIFE_SITE_URL || 'http://secondelife.localhost:4200', shop: shop.documentId,
      },
    });
    console.log('Settings created.');
  }
  await seedBranding(app, current);
  const pages = app.documents('api::page.page');
  for (const [slug, title, sections] of PAGES) {
    const data = {
      slug, title, tenant: TENANT, isActive: true, metaTitle: `${title} | Seconde Life`, metaDescription: sections[0][1],
      content: [heading(1, title), ...sections.flatMap(([h, text]) => [heading(2, h), ...block(text)])],
    };
    const existing = await pages.findFirst({ filters: { slug, tenant: TENANT } });
    if (existing) await pages.update({ documentId: existing.documentId, data });
    else await pages.create({ data });
  }
}

// Page d'accueil publiée : les images (obligatoires) sont envoyées dans la médiathèque, dossier <tenant>/home.
async function seedHome(app, shop, category) {
  const documents = app.documents('api::home.home');
  if (await documents.findFirst({ status: 'published', filters: { shop: { documentId: shop.documentId } } })) return;

  const folderQuery = app.db.query('plugin::upload.folder');
  const folderService = app.plugin('upload').service('folder');
  const admin = { user: { id: 1 } };
  const ensureFolder = async (name, parent) => {
    const rows = await folderQuery.findMany({ populate: { parent: true } });
    return rows.find((f) => f.name === name && f.parent?.id === parent)
      ?? folderService.create({ name, parent }, admin);
  };
  const rootFolder = await folderQuery.findOne({ where: { path: '/1' } });
  const shopFolder = await ensureFolder(TENANT, rootFolder.id);
  const homeFolder = await ensureFolder('home', shopFolder.id);

  const sourceDir = path.join(root, 'public', 'uploads', 'lartdumeuble', 'home');
  const source = fs.readdirSync(sourceDir).find((name) => /^home_.*\.webp$/.test(name));
  if (!source) throw new Error('Aucune image de démonstration trouvée dans uploads/lartdumeuble/home.');
  const upload = async (name) => {
    const tmp = path.join(require('node:os').tmpdir(), name);
    fs.copyFileSync(path.join(sourceDir, source), tmp);
    const [file] = await app.plugin('upload').service('upload').upload({
      data: { fileInfo: { name, folder: homeFolder.id } },
      files: { filepath: tmp, originalFilename: name, mimetype: 'image/webp', size: fs.statSync(tmp).size },
    });
    return file;
  };
  const slideImage = await upload('secondelife-hero.webp');
  const bannerImage = await upload('secondelife-banner.webp');

  const products = await app.documents('api::product.product').findMany({
    status: 'published', filters: { tenant: TENANT }, fields: ['documentId'],
  });
  const ids = products.map((p) => p.documentId);
  const button = (label, link) => ({ label, link });
  const data = {
    shop: shop.documentId,
    popularTerms: [button('Fauteuils', '/boutique?q=fauteuil'), button('Lampes', '/boutique?q=lampe')],
    homeIntro: {
      eyebrow: 'Seconde Life', title: 'Le meuble de seconde main, restauré avec soin',
      description: 'Des pièces uniques, remises à neuf et prêtes à vivre une seconde vie chez vous.',
      primaryButton: button('Voir la boutique', '/boutique'), secondaryButton: button('Nous contacter', '/contact'),
    },
    heroSlides: [{
      tone: 'sand', eyebrow: 'Nouveautés', title: 'Des pièces uniques', text: 'Mobilier vintage et industriel restauré.',
      button: button('Découvrir', '/boutique'), image: slideImage.id, alt: 'Mobilier de seconde main restauré',
      width: slideImage.width || 500, height: slideImage.height || 375, priority: true,
    }],
    reassuranceItems: [
      { icon: 'ti-recycle', title: 'Seconde vie', text: 'Chaque meuble est restauré à la main.' },
      { icon: 'ti-truck-delivery', title: 'Livraison', text: 'Partout en Tunisie.' },
      { icon: 'ti-shield-check', title: 'Qualité garantie', text: 'Pièces contrôlées avant la vente.' },
    ],
    banner: {
      eyebrow: 'Réemploi', title: 'Choisir la seconde main',
      description: 'Économique, durable et plein de caractère.', button: button('Voir la collection', '/boutique'),
      image: bannerImage.id, alt: '',
    },
    categories: [category.documentId],
    flashProducts: ids, popularProducts: ids, bestSellers: ids, featuredProducts: ids,
  };
  const created = await documents.create({ data });
  await documents.publish({ documentId: created.documentId });
  console.log('Home created and published.');
}

async function main() {
  process.chdir(root);
  const { createStrapi } = require('@strapi/strapi');
  const app = createStrapi({ appDir: root, distDir: path.join(root, 'dist') });
  await app.load();
  try {
    const docs = (uid) => app.documents(uid);
    const sample = await app.db.query('api::product.product').findOne({ where: { image: { $notNull: true }, tenant: { $ne: TENANT } }, select: ['image'] });
    // Les images de démo sont copiées dans uploads/<tenant>/<dossier>/ : chaque boutique garde ses propres fichiers.
    const copyImage = (kind) => {
      if (!sample?.image) return null;
      const name = path.basename(sample.image);
      const dir = path.join(root, 'public', 'uploads', TENANT, kind);
      fs.mkdirSync(dir, { recursive: true });
      for (const prefix of ['', 'small_', 'large_']) {
        const source = path.join(root, 'public', path.dirname(sample.image), prefix + name);
        if (fs.existsSync(source)) fs.copyFileSync(source, path.join(dir, prefix + name));
      }
      return `/uploads/${TENANT}/${kind}/${name}`;
    };
    const productImage = copyImage('product');
    const blogImage = copyImage('blog');

    let user = await app.db.query('plugin::users-permissions.user').findOne({ where: { username: USER.username } });
    if (!user) {
      const role = await app.db.query('plugin::users-permissions.role').findOne({ where: { type: 'authenticated' } });
      user = await app.plugin('users-permissions').service('user').add({
        ...USER, provider: 'local', confirmed: true, blocked: false, userType: 'shop', role: role.id,
      });
      console.log('User created:', user.id);
    }

    let shop = await docs('api::shop.shop').findFirst({ filters: { tenant: TENANT } });
    if (!shop) {
      shop = await docs('api::shop.shop').create({
        data: {
          name: 'Seconde Life', slug: 'secondelife', tenant: TENANT, subdomain: 'secondelife', shopStatus: 'active',
          isDefault: false, email: USER.email, owner: user.id,
        },
      });
      console.log('Shop created:', shop.documentId);
    }

    const upsert = async (uid, slug, data) => {
      if (await docs(uid).findFirst({ filters: { slug } })) return;
      const created = await docs(uid).create({ data: { ...data, slug, tenant: TENANT }, status: 'published' });
      return created;
    };

    await upsert('api::category.category', 'secondelife-mobilier', { name: 'Mobilier', isActive: true });
    const category = await docs('api::category.category').findFirst({ filters: { slug: 'secondelife-mobilier' } });
    await upsert('api::blog-category.blog-category', 'secondelife-conseils', { name: 'Conseils', isActive: true });
    const blogCategory = await docs('api::blog-category.blog-category').findFirst({ filters: { slug: 'secondelife-conseils' } });

    for (const p of PRODUCTS) {
      await upsert('api::product.product', p.slug, {
        title: p.title, description: block(p.text), image: productImage, images: productImage ? [productImage] : [], priceCents: p.priceCents,
        stockStatus: 'in_stock', stockQuantity: 1, isActive: true, categories: [category.documentId],
      });
    }
    for (const b of BLOGS) {
      await upsert('api::blog.blog', b.slug, {
        title: b.title, excerpt: b.excerpt, content: block(b.excerpt), image: blogImage, authorName: 'Seconde Life',
        publishedDate: new Date().toISOString(), readingTime: 3, category: blogCategory.documentId,
      });
    }
    await seedHome(app, shop, category);
    await seedSettingsAndPages(app, shop);
    console.log(`Done. Login: ${USER.email} / ${USER.password}`);
  } finally {
    await app.destroy();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
