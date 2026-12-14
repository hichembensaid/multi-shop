import type { Core } from '@strapi/strapi';

type ImportedPricing = {
  priceCents: number;
  originalPriceCents?: number | null;
  discountPercent?: number;
  discountEndDate?: string | null;
};

export function normalizeImportedPricing<T extends ImportedPricing>(product: T) {
  if (product.originalPriceCents != null) return product;
  if (!Number.isInteger(product.priceCents) || product.priceCents < 0) {
    throw new Error('Cannot fill the initial product price without a valid final price in cents.');
  }
  return {
    ...product,
    originalPriceCents: product.priceCents,
    discountPercent: 0,
    discountEndDate: null,
  };
}

export async function backfillMissingOriginalPrices(strapi: Core.Strapi) {
  await strapi.db.transaction(async () => {
    const products = strapi.db.query('api::product.product');
    // Repair each stored version without publishing unrelated draft changes.
    const missing = await products.findMany({
      where: { originalPriceCents: null, priceCents: { $notNull: true } },
      select: ['id', 'priceCents'],
    });
    for (const product of missing) {
      const pricing = normalizeImportedPricing({ priceCents: product.priceCents });
      await products.update({ where: { id: product.id }, data: pricing });
    }
    if (missing.length) strapi.log.info(`Filled missing initial prices for ${missing.length} product versions.`);
  });
}
