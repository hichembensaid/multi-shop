import { factories } from '@strapi/strapi';
import type { Modules } from '@strapi/strapi';
import { withEffectivePrice } from '../../../utils/discount';
import { HOME_POPULATE, homeInput } from '../../../utils/home-management';
import { resolveShop, shopFilter } from '../../../utils/shop-context';

const PRODUCT_FIELDS = [
  'slug', 'title', 'image', 'images', 'priceCents', 'originalPriceCents',
  'discountPercent', 'discountEndDate', 'stockStatus', 'stockQuantity',
  'rating', 'stock', 'promotion',
] as const;
const VISIBLE = { publishedAt: { $notNull: true }, isActive: true };
const CATEGORY_FIELDS = ['slug', 'name', 'icon', 'isActive', 'publishedAt'] as const;
const productSelection = {
  fields: [...PRODUCT_FIELDS],
  filters: VISIBLE,
  populate: {
    categories: {
      fields: ['slug', 'name', 'isActive', 'publishedAt'] satisfies Array<'slug' | 'name' | 'isActive' | 'publishedAt'>,
      filters: VISIBLE,
      populate: { parent: { fields: ['slug', 'name', 'isActive', 'publishedAt'] satisfies Array<'slug' | 'name' | 'isActive' | 'publishedAt'> } },
    },
  },
};
const image = { fields: ['url', 'width', 'height'] satisfies Array<'url' | 'width' | 'height'> };

export default factories.createCoreController('api::home.home', ({ strapi }) => ({
  async manageFind(ctx) {
    ctx.set('Cache-Control', 'no-store');
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const filters = shopFilter(shop);
    const home = await strapi.documents('api::home.home').findFirst({
      status: 'draft', filters, populate: HOME_POPULATE,
    });
    const published = await strapi.documents('api::home.home').findFirst({
      status: 'published', filters, fields: ['publishedAt'],
    });
    return this.transformResponse(await this.sanitizeOutput(home, ctx), {
      publishedAt: published?.publishedAt ?? null,
    });
  },

  async manageUpdate(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const input = ctx.request.body?.data;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return ctx.badRequest('Missing "data" object in the request body.');
    }
    const allowed = homeInput(strapi, input) as Record<string, unknown>;
    delete allowed.shop;
    await this.validateInput(allowed, ctx);
    const data = await this.sanitizeInput(allowed, ctx) as Modules.Documents.Params.Data.Input<'api::home.home'>;
    const documents = strapi.documents('api::home.home');
    const filters = shopFilter(shop);
    const current = await documents.findFirst({ status: 'draft', filters });
    const saved = current
      ? await documents.update({ documentId: current.documentId, status: 'draft', data })
      : await documents.create({ status: 'draft', data: { ...data, shop: shop.documentId } as typeof data });
    if (!saved) return ctx.notFound('Home draft not found.');
    const home = await documents.findOne({
      documentId: saved.documentId, status: 'draft', populate: HOME_POPULATE,
    });
    const published = await documents.findFirst({ status: 'published', filters, fields: ['publishedAt'] });
    ctx.set('Cache-Control', 'no-store');
    return this.transformResponse(await this.sanitizeOutput(home, ctx), {
      publishedAt: published?.publishedAt ?? null,
    });
  },

  async publish(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const documents = strapi.documents('api::home.home');
    const current = await documents.findFirst({ status: 'draft', filters: shopFilter(shop) });
    if (!current) return ctx.notFound('Home draft not found.');
    // The Document Service performs strict native publication validation.
    await documents.publish({ documentId: current.documentId });
    const home = await documents.findOne({
      documentId: current.documentId, status: 'published', populate: HOME_POPULATE,
    });
    ctx.set('Cache-Control', 'no-store');
    return this.transformResponse(await this.sanitizeOutput(home, ctx), {
      publishedAt: home?.publishedAt ?? null,
    });
  },

  async find(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    // The public projection cannot be overridden to request drafts or other relations.
    const home = await strapi.documents('api::home.home').findFirst({
      status: 'published',
      filters: shopFilter(shop),
      populate: {
        popularTerms: true,
        homeIntro: { populate: ['primaryButton', 'secondaryButton'] },
        heroSlides: { populate: { button: true, image } },
        reassuranceItems: true,
        banner: { populate: { button: true, image } },
        categories: {
          fields: [...CATEGORY_FIELDS],
          filters: VISIBLE,
          populate: { parent: { fields: [...CATEGORY_FIELDS], populate: { parent: { fields: ['slug'] } } } },
        },
        flashProducts: productSelection,
        popularProducts: productSelection,
        bestSellers: productSelection,
        featuredProducts: productSelection,
      },
    });
    if (!home) return ctx.notFound('La page d\'accueil n\'est pas encore publiee.');

    const selection = (products: NonNullable<typeof home.popularProducts>) =>
      products.flatMap((product) => {
        const categories = (product.categories ?? []).filter((category) =>
          !category.parent || (category.parent.isActive === true && category.parent.publishedAt),
        );
        return product.slug && categories.length
          ? [{ ...withEffectivePrice(product), categories }]
          : [];
      });

    return {
      data: {
        id: home.id,
        documentId: home.documentId,
        popularTerms: home.popularTerms ?? [],
        homeIntro: home.homeIntro,
        heroSlides: home.heroSlides,
        reassuranceItems: home.reassuranceItems ?? [],
        banner: home.banner,
        categories: (home.categories ?? []).filter(category =>
          category.slug && (!category.parent || (
            category.parent.slug && category.parent.isActive === true &&
            category.parent.publishedAt && !category.parent.parent
          )),
        ),
        flashProducts: selection(home.flashProducts ?? []),
        popularProducts: selection(home.popularProducts ?? []),
        bestSellers: selection(home.bestSellers ?? []),
        featuredProducts: selection(home.featuredProducts ?? []),
      },
    };
  },
}));
