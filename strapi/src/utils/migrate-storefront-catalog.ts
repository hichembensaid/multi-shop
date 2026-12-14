import type { Core } from '@strapi/strapi';
import fs from 'fs';
import path from 'path';
import { normalizeImportedPricing } from './import-product-pricing';
import { pageContentToBlocks } from './page-content';

const MIGRATION_KEY = 'storefront-catalog-migration-v1';

interface SeedCategory {
  slug: string;
  name: string;
  icon: string | null;
  description: string;
  sortOrder: number;
  parentSlug: string | null;
}

interface SeedProduct {
  slug: string;
  title: string;
  image: string;
  priceCents: number;
  originalPriceCents: number | null;
  discountPercent: number;
  discountEndDate: string | null;
  promotion: unknown;
  rating: unknown;
  stock: unknown;
  categorySlug: string | null;
}

const readJson = <T>(file: string): T | null => {
  const filename = path.join(process.cwd(), '..', 'data', file);
  return fs.existsSync(filename) ? (JSON.parse(fs.readFileSync(filename, 'utf-8')) as T) : null;
};

// Aligne le catalogue Strapi sur la taxonomie et les produits de la boutique Angular (data/storefront-catalog.json).
// Idempotent (exécuté une fois) : met à jour par slug, crée l'absent, et désactive (sans supprimer) les catégories
// et produits issus de l'import initial qui ne font pas partie de la boutique.
export async function migrateStorefrontCatalog(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'commerce' });
  if ((await store.get({ key: MIGRATION_KEY })) === true) return;
  const seed = readJson<{ categories: SeedCategory[]; products: SeedProduct[] }>('storefront-catalog.json');
  if (!seed) return;

  const categories = strapi.documents('api::category.category');
  const products = strapi.documents('api::product.product');
  const documentIds = new Map<string, string>();

  // Les parents (parentSlug null) sont listés avant leurs sous-catégories.
  for (const category of seed.categories) {
    const data = {
      slug: category.slug,
      name: category.name,
      description: pageContentToBlocks(category.description ?? ''),
      icon: category.icon,
      sortOrder: category.sortOrder,
      isActive: true,
      parent: category.parentSlug ? (documentIds.get(category.parentSlug) ?? null) : null,
    };
    const existing = await categories.findFirst({ filters: { slug: category.slug }, status: 'published' });
    const saved = existing
      ? await categories.update({ documentId: existing.documentId, data, status: 'published' })
      : await categories.create({ data, status: 'published' });
    if (saved) documentIds.set(category.slug, saved.documentId);
  }

  for (const product of seed.products) {
    const data: Record<string, unknown> = {
      slug: product.slug,
      title: product.title,
      image: product.image,
      images: [product.image],
      ...normalizeImportedPricing({
        priceCents: product.priceCents,
        originalPriceCents: product.originalPriceCents,
        discountPercent: product.discountPercent,
        discountEndDate: product.discountEndDate,
      }),
      promotion: product.promotion,
      rating: product.rating,
      stock: product.stock,
      isActive: true,
    };
    const categoryId = product.categorySlug ? documentIds.get(product.categorySlug) : undefined;
    if (categoryId) data.categories = { set: [categoryId] };
    const existing = await products.findFirst({ filters: { slug: product.slug }, status: 'published' });
    if (existing) await products.update({ documentId: existing.documentId, data: data as any, status: 'published' });
    else await products.create({ data: { stockStatus: 'in_stock', ...data } as any, status: 'published' });
  }

  const legacyCategories = readJson<{ id: string; slug: string }[]>('categories.json') ?? [];
  const legacyProducts = readJson<{ products: { id: string; slug: string }[] }>('products.json')?.products ?? [];
  const keptCategories = new Set(seed.categories.map((c) => c.slug));
  const keptProducts = new Set(seed.products.map((p) => p.slug));
  for (const { slug } of legacyCategories.filter((c) => !keptCategories.has(c.slug))) {
    const entry = await categories.findFirst({ filters: { slug }, status: 'published' });
    if (entry) await categories.update({ documentId: entry.documentId, data: { isActive: false }, status: 'published' });
  }
  for (const { slug } of legacyProducts.filter((p) => !keptProducts.has(p.slug))) {
    const entry = await products.findFirst({ filters: { slug }, status: 'published' });
    if (entry) await products.update({ documentId: entry.documentId, data: { isActive: false }, status: 'published' });
  }

  await store.set({ key: MIGRATION_KEY, value: true });
  strapi.log.info(`Storefront catalog migrated: ${seed.categories.length} categories, ${seed.products.length} products.`);
}
