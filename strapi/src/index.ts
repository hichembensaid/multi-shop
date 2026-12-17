import type { Core } from '@strapi/strapi';
import fs from 'fs';
import path from 'path';
import { watchSitemapChanges } from './utils/sitemap-cache';
import { configureCommerceUploads } from './utils/commerce-uploads';
import { configureMediaLibraryFolders } from './utils/media-library-folders';
import { restoreMissingDrafts } from './utils/restore-missing-drafts';
import { backfillOrderHistory } from './utils/order-history';
import { migrateStorefrontCatalog } from './utils/migrate-storefront-catalog';
import { migrateShopBrand } from './utils/migrate-shop-brand';
import { SHOP_NAME } from './utils/shop-brand';
import { pageContentToBlocks } from './utils/page-content';
import { prepareMessagePermissions } from './utils/message-permissions';
import { prepareBookingPermissions } from './utils/booking-permissions';
import { prepareHomePermissions } from './utils/home-management';
import { backfillMissingOriginalPrices, normalizeImportedPricing } from './utils/import-product-pricing';
import { assignOrphansToShop, assignOrphansToTenant, ensureDefaultShop, getDefaultShop, shopFilter } from './utils/shop-context';
import { prepareRoles } from './utils/roles';
import { registerTenantMiddleware } from './utils/tenant-middleware';

interface Product {
  id: string;
  slug: string;
  categoryIds: string[];
  title: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  images: string[];
  tags: string[];
  stockStatus: 'in_stock' | 'out_of_stock' | 'pre_order';
  variants: any;
  image: string;
  priceCents: number;
  originalPriceCents: number | null;
  promotion: any;
  rating: any;
  stock: any;
  createdAt: string;
  updatedAt: string;
}

interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  parentId: string | null;
  image: string | null;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  metaTitle: string;
  metaDescription: string;
}

interface Order {
  id: string;
  createdAt: string;
  customer: any;
  shipping: any;
  items: any[];
  subtotalCents: number;
  totalCents: number;
  paymentMethod: string;
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  updatedAt?: string;
  statusHistory?: any[];
}

interface BlogCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string | null;
  sortOrder: number;
  isActive: boolean;
  metaTitle: string;
  metaDescription: string;
}

interface Blog {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  excerpt: string;
  content: any[];
  image: string | null;
  images: string[];
  tags: string[];
  authorName: string;
  publishedDate: string;
  readingTime: number;
  isFeatured: boolean;
  metaTitle: string;
  metaDescription: string;
}

const INITIAL_IMPORT_KEY = 'initial-json-import-v1';
const BLOG_IMPORT_KEY = 'blog-json-import-v1';

async function importBlogData(strapi: Core.Strapi): Promise<boolean> {
  const dataDir = path.join(process.cwd(), '..', 'data');
  const categoriesFile = path.join(dataDir, 'blog-categories.json');
  const blogsFile = path.join(dataDir, 'blogs.json');

  if (!fs.existsSync(categoriesFile) || !fs.existsSync(blogsFile)) {
    strapi.log.info('Blog data files not found, skipping blog import.');
    return false;
  }

  const categories: BlogCategory[] = JSON.parse(fs.readFileSync(categoriesFile, 'utf-8'));
  const blogs: Blog[] = JSON.parse(fs.readFileSync(blogsFile, 'utf-8'));
  const categoryQuery = strapi.documents('api::blog-category.blog-category');
  const blogQuery = strapi.documents('api::blog.blog');
  const categoryIdMap = new Map<string, string>();

  for (const cat of categories) {
    const existing = await categoryQuery.findFirst({ filters: { externalId: cat.id } });
    if (existing) {
      categoryIdMap.set(cat.id, existing.documentId);
      continue;
    }
    const created = await categoryQuery.create({
      status: 'published',
      data: {
        externalId: cat.id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        image: cat.image,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        metaTitle: cat.metaTitle,
        metaDescription: cat.metaDescription,
      },
    });
    categoryIdMap.set(cat.id, created.documentId);
  }

  for (const blog of blogs) {
    const existing = await blogQuery.findFirst({ filters: { externalId: blog.id } });
    if (existing) continue;
    await blogQuery.create({
      status: 'published',
      data: {
        externalId: blog.id,
        slug: blog.slug,
        title: blog.title,
        excerpt: blog.excerpt,
        content: blog.content,
        image: blog.image,
        images: blog.images,
        tags: blog.tags,
        authorName: blog.authorName,
        publishedDate: blog.publishedDate,
        readingTime: blog.readingTime,
        isFeatured: blog.isFeatured,
        metaTitle: blog.metaTitle,
        metaDescription: blog.metaDescription,
        category: categoryIdMap.get(blog.categoryId) ?? null,
      },
    });
  }

  strapi.log.info(`Imported ${categories.length} blog categories and ${blogs.length} blogs.`);
  return true;
}

async function importBlogDataOnce(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'commerce' });
  if ((await store.get({ key: BLOG_IMPORT_KEY })) === true) return;
  if (await importBlogData(strapi)) await store.set({ key: BLOG_IMPORT_KEY, value: true });
}

async function importData(strapi: Core.Strapi): Promise<boolean> {
  const dataDir = path.join(process.cwd(), '..', 'data');

  if (!fs.existsSync(dataDir)) {
    strapi.log.info('Data directory not found, skipping initial import.');
    return false;
  }

  console.log('Starting data import...');

  const categoriesData = JSON.parse(fs.readFileSync(path.join(dataDir, 'categories.json'), 'utf-8'));
  const productsData = JSON.parse(fs.readFileSync(path.join(dataDir, 'products.json'), 'utf-8'));
  const ordersData = JSON.parse(fs.readFileSync(path.join(dataDir, 'order.json'), 'utf-8'));

  console.log(`Importing ${categoriesData.length} categories...`);
  const categoryIdMap = new Map<string, string>();
  const categoryQuery = strapi.documents('api::category.category');

  for (const cat of categoriesData as Category[]) {
    const existing = await categoryQuery.findFirst({
      filters: { externalId: cat.id }
    });

    if (existing) {
      categoryIdMap.set(cat.id, existing.documentId);
      console.log(`Category "${cat.name}" already exists, skipping...`);
      continue;
    }

    let parentId = null;
    if (cat.parentId) {
      parentId = categoryIdMap.get(cat.parentId) || null;
    }

    const created = await categoryQuery.create({
      status: 'published',
      data: {
        externalId: cat.id,
        slug: cat.slug,
        name: cat.name,
        description: pageContentToBlocks(cat.description || ''),
        parent: parentId,
        image: cat.image,
        icon: cat.icon,
        sortOrder: cat.sortOrder || 0,
        isActive: cat.isActive !== false,
        metaTitle: cat.metaTitle || '',
        metaDescription: cat.metaDescription || ''
      }
    });

    categoryIdMap.set(cat.id, created.documentId);
    console.log(`Created category: ${cat.name}`);
  }

  console.log(`\nImporting ${productsData.products.length} products...`);
  const productIdMap = new Map<string, string | number>();
  const productQuery = strapi.documents('api::product.product');

  for (const product of productsData.products as Product[]) {
    const existing = await productQuery.findFirst({
      filters: { externalId: product.id }
    });

    if (existing) {
      productIdMap.set(product.id, existing.id);
      console.log(`Product "${product.title}" already exists, skipping...`);
      continue;
    }

    const categoryIds = product.categoryIds
      .map((catId: string) => categoryIdMap.get(catId))
      .filter((id): id is string => id !== undefined);

    const created = await productQuery.create({
      status: 'published',
      data: {
        externalId: product.id,
        slug: product.slug,
        title: product.title,
        description: pageContentToBlocks(product.description ?? ''),
        metaTitle: product.metaTitle,
        metaDescription: product.metaDescription,
        image: product.image,
        images: product.images,
        tags: product.tags,
        stockStatus: product.stockStatus,
        variants: product.variants,
        ...normalizeImportedPricing({
          priceCents: product.priceCents,
          originalPriceCents: product.originalPriceCents,
        }),
        promotion: product.promotion,
        rating: product.rating,
        stock: product.stock,
        categories: { set: categoryIds }
      }
    });

    productIdMap.set(product.id, created.id);
    console.log(`Created product: ${product.title}`);
  }

  console.log(`\nImporting ${ordersData.orders.length} orders...`);
  const orderQuery = strapi.documents('api::order.order');

  for (const order of ordersData.orders as Order[]) {
    const existing = await orderQuery.findFirst({
      filters: { externalId: order.id }
    });

    if (existing) {
      console.log(`Order "${order.id}" already exists, skipping...`);
      continue;
    }

    const mappedItems = order.items.map((item: any) => ({
      ...item,
      productId: productIdMap.get(item.id) || item.id
    }));

    await orderQuery.create({
      status: 'published',
      data: {
        externalId: order.id,
        customer: order.customer,
        shipping: order.shipping,
        items: mappedItems,
        subtotalCents: order.subtotalCents,
        totalCents: order.totalCents,
        paymentMethod: order.paymentMethod,
        orderStatus: order.status,
        statusHistory: order.statusHistory || []
      }
    });

    console.log(`Created order: ${order.id}`);
  }

  console.log('\nData import completed!');
  return true;
}

async function importInitialDataOnce(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'commerce' });
  const alreadyImported = await store.get({ key: INITIAL_IMPORT_KEY });

  if (alreadyImported === true) {
    strapi.log.info('Initial JSON import already completed; skipping.');
    return;
  }

  const imported = await importData(strapi);
  if (imported) {
    await store.set({ key: INITIAL_IMPORT_KEY, value: true });
  }
}

// Les champs isActive et discountPercent sont apparus après la création des produits : les anciens produits restent actifs
// et leur remise est déduite de l'écart entre prix initial et prix affiché.
// Le droit de dupliquer est donné aux rôles qui peuvent déjà modifier un produit.
async function prepareProductStatus(strapi: Core.Strapi) {
  await strapi.db.query('api::product.product').updateMany({
    where: { isActive: null },
    data: { isActive: true },
  });

  const products = strapi.db.query('api::product.product');
  const withoutDiscount = await products.findMany({
    where: { discountPercent: null },
    select: ['id', 'priceCents', 'originalPriceCents'],
  });
  for (const product of withoutDiscount) {
    const { priceCents, originalPriceCents } = product;
    const discountPercent = typeof priceCents === 'number' && typeof originalPriceCents === 'number' && originalPriceCents > priceCents
      ? Math.round((1 - priceCents / originalPriceCents) * 100)
      : 0;
    await products.update({ where: { id: product.id }, data: { discountPercent } });
  }

  const action = 'api::product.product.duplicate';
  const permissions = strapi.db.query('plugin::users-permissions.permission');
  const updates = await permissions.findMany({
    where: { action: 'api::product.product.update' },
    populate: ['role'],
  });
  for (const update of updates) {
    if (!update.role) continue;
    const existing = await permissions.findOne({ where: { action, role: update.role.id } });
    if (!existing) await permissions.create({ data: { action, role: update.role.id } });
  }
}

interface StaticPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  metaTitle: string;
  metaDescription: string;
}

const PAGES_IMPORT_KEY = 'pages-json-import-v1';

// Importe les pages de départ une seule fois et donne les droits d'écriture aux rôles qui peuvent déjà modifier un produit.
async function preparePages(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'commerce' });
  const file = path.join(process.cwd(), '..', 'data', 'pages.json');
  if ((await store.get({ key: PAGES_IMPORT_KEY })) !== true && fs.existsSync(file)) {
    const pages = strapi.documents('api::page.page');
    for (const page of JSON.parse(fs.readFileSync(file, 'utf-8')) as StaticPage[]) {
      if (await pages.findFirst({ filters: { slug: page.slug } })) continue;
      await pages.create({
        data: {
          slug: page.slug,
          title: page.title,
          content: pageContentToBlocks(page.content),
          metaTitle: page.metaTitle,
          metaDescription: page.metaDescription,
          isActive: true,
        },
      });
    }
    await store.set({ key: PAGES_IMPORT_KEY, value: true });
  }

  const permissions = strapi.db.query('plugin::users-permissions.permission');
  for (const operation of ['create', 'update', 'delete']) {
    const source = await permissions.findMany({ where: { action: `api::product.product.${operation}` }, populate: ['role'] });
    const action = `api::page.page.${operation}`;
    for (const entry of source) {
      if (!entry.role) continue;
      const existing = await permissions.findOne({ where: { action, role: entry.role.id } });
      if (!existing) await permissions.create({ data: { action, role: entry.role.id } });
    }
  }
}

// Pré-remplit robots.txt et llms.txt (modifiables depuis l'admin) tant qu'ils sont vides.
async function seedSeoFiles(strapi: Core.Strapi) {
  const settings = strapi.documents('api::setting.setting');
  const shop = await getDefaultShop(strapi);
  const current = shop ? await settings.findFirst({ filters: shopFilter(shop) }) : null;
  if (!current) return;
  const origin = (process.env.SITE_URL || 'http://localhost:4000').replace(/\/+$/, '');
  const data: Record<string, string> = {};
  if (!current.robotsTxt) {
    data.robotsTxt = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /panier',
      'Disallow: /commande',
      'Disallow: /commande-confirmee',
      'Disallow: /favoris',
      'Disallow: /hors-ligne',
      'Disallow: /recherche',
      'Disallow: /boutique?*q=',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
    ].join('\n');
  }
  if (!current.llmsTxt) {
    data.llmsTxt = [
      `# ${current.siteName || SHOP_NAME}`,
      '',
      `> ${current.metaDescription || current.tagline || 'Boutique en ligne de meubles en Tunisie.'}`,
      '',
      '## Boutique',
      `- [Catalogue complet](${origin}/boutique): tous les produits, filtres par catégorie, prix et note`,
      `- [Ventes flash](${origin}/promotions): produits en promotion`,
      '',
      '## Informations',
      `- [À propos](${origin}/a-propos): présentation de la boutique`,
      `- [Livraison et retours](${origin}/livraison-retours): délais, frais et retours`,
      `- [Garantie](${origin}/garantie): conditions de garantie`,
      `- [Aide et FAQ](${origin}/aide): questions fréquentes`,
      `- [Conditions générales de vente](${origin}/cgv)`,
      `- [Mentions légales](${origin}/mentions-legales)`,
      `- [Politique de confidentialité](${origin}/confidentialite)`,
      '',
      '## Contact et blog',
      `- [Contact](${origin}/contact): nous écrire`,
      `- [Blog](${origin}/blog): conseils et actualités`,
      '',
      '## Optionnel',
      `- [Sitemap](${origin}/sitemap.xml)`,
    ].join('\n');
  }
  if (Object.keys(data).length) await settings.update({ documentId: current.documentId, data: data as never });
}

// Crée les paramètres du site avec des valeurs d'exemple à modifier depuis l'admin, puis autorise
// la modification aux rôles qui peuvent déjà modifier un produit.
async function prepareSettings(strapi: Core.Strapi) {
  const settings = strapi.documents('api::setting.setting');
  const shop = await ensureDefaultShop(strapi, SHOP_NAME);
  await assignOrphansToShop(strapi, ['api::setting.setting', 'api::home.home'], shop);
  await assignOrphansToTenant(strapi, shop);
  if (!(await settings.findFirst({ filters: shopFilter(shop) }))) {
    await settings.create({
      data: {
        shop: shop.documentId,
        siteName: SHOP_NAME,
        tagline: 'Votre boutique en ligne',
        email: 'contact@maboutique.example',
        phone: '+216 00 000 000',
        addressLine: '1 rue de la Boutique',
        city: 'Tunis',
        postalCode: '1000',
        country: 'Tunisie',
        openingHours: 'Lundi - Samedi : 9h00 - 19h00',
        latitude: 36.8065,
        longitude: 10.1815,
        mapUrl: 'https://maps.google.com/?q=36.8065,10.1815',
        facebookUrl: 'https://facebook.com/maboutique',
        instagramUrl: 'https://instagram.com/maboutique',
        currency: 'DT',
        metaTitle: `Meubles en Tunisie : bureau, salon, chambre | ${SHOP_NAME}`,
        metaDescription: `${SHOP_NAME} à Radès : meubles de bureau, chambres à coucher, salons, salles à manger et cuisines en Tunisie. Découvrez nos collections.`,
        copyright: `© ${SHOP_NAME}. Tous droits réservés.`,
      },
    });
  }

  const action = 'api::setting.setting.update';
  await seedSeoFiles(strapi);
  const permissions = strapi.db.query('plugin::users-permissions.permission');
  const updates = await permissions.findMany({
    where: { action: 'api::product.product.update' },
    populate: ['role'],
  });
  for (const update of updates) {
    if (!update.role) continue;
    const existing = await permissions.findOne({ where: { action, role: update.role.id } });
    if (!existing) await permissions.create({ data: { action, role: update.role.id } });
  }
}

export default {
  register({ strapi }: { strapi: Core.Strapi }) {
    registerTenantMiddleware(strapi);
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    watchSitemapChanges(strapi);
    await configureCommerceUploads(strapi);
    await configureMediaLibraryFolders(strapi);
    await restoreMissingDrafts(strapi);
    await importInitialDataOnce(strapi);
    await importBlogDataOnce(strapi);
    await prepareProductStatus(strapi);
    await migrateStorefrontCatalog(strapi);
    await backfillMissingOriginalPrices(strapi);
    await prepareSettings(strapi);
    await preparePages(strapi);
    await assignOrphansToTenant(strapi, await ensureDefaultShop(strapi, SHOP_NAME));
    await migrateShopBrand(strapi);
    await backfillOrderHistory(strapi);
    await prepareMessagePermissions(strapi);
    await prepareBookingPermissions(strapi);
    await prepareHomePermissions(strapi);
    await prepareRoles(strapi);
  },
};
