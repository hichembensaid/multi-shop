import { factories } from '@strapi/strapi';
import { imagePaths, removeImages } from '../../../utils/removed-images';
import { copyImage } from '../../../utils/copy-images';
import { mergeRelated, withEffectivePrice, withEffectivePrices } from '../../../utils/discount';

const RELATED_FIELDS = ['title', 'slug', 'image', 'priceCents', 'originalPriceCents', 'discountPercent', 'discountEndDate', 'stockStatus'];

export default factories.createCoreController('api::product.product', ({ strapi }) => ({
  async find(ctx) {
    const categoryDocumentId = typeof ctx.query.categoryDocumentId === 'string'
      ? ctx.query.categoryDocumentId
      : undefined;

    if (!categoryDocumentId) {
      const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
      const page = Number(pagination?.page ?? 1);
      const pageSize = Number(pagination?.pageSize ?? 25);
      const search = typeof ctx.query._q === 'string' ? ctx.query._q.trim() : '';
      const filters = search
        ? {
            $or: [
              { title: { $containsi: search } },
              { externalId: { $containsi: search } },
              { slug: { $containsi: search } },
            ],
          }
        : undefined;
      const [data, total] = await Promise.all([
        strapi.documents('api::product.product').findMany({
          start: (page - 1) * pageSize,
          limit: pageSize,
          sort: 'createdAt:desc',
          filters,
          populate: { categories: { populate: ['parent'] }, relatedProducts: { fields: RELATED_FIELDS as any }, relatedBy: { fields: RELATED_FIELDS as any } },
          status: 'published',
        }),
        strapi.documents('api::product.product').count({ filters, status: 'published' }),
      ]);
      return {
        data: data.map((product) => withEffectivePrices(mergeRelated(product))),
        meta: { pagination: {
          page,
          pageSize,
          pageCount: Math.ceil(total / pageSize),
          total,
        } },
      };
    }

    const where = {
      categories: { documentId: categoryDocumentId },
      publishedAt: { $ne: null },
    };
    const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
    const page = Number(pagination?.page ?? 1);
    const pageSize = Number(pagination?.pageSize ?? 25);
    const [data, total] = await Promise.all([
      strapi.db.query('api::product.product').findMany({
        where,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        populate: { categories: { populate: ['parent'] }, relatedProducts: { select: ['id', 'documentId', ...RELATED_FIELDS] }, relatedBy: { select: ['id', 'documentId', ...RELATED_FIELDS] } },
      }),
      strapi.db.query('api::product.product').count({ where }),
    ]);

    return {
      data: data.map((product) => withEffectivePrices(mergeRelated(product))),
      meta: { pagination: {
        page,
        pageSize,
        pageCount: Math.ceil(total / pageSize),
        total,
      } },
    };
  },

  async findOne(ctx) {
    const identifier = ctx.params.id;
    const product = await strapi.db.query('api::product.product').findOne({
      where: {
        ...(/^\d+$/.test(identifier)
          ? { id: Number(identifier) }
          : { slug: identifier }),
        publishedAt: { $ne: null },
      },
      populate: { categories: { populate: ['parent'] }, relatedProducts: { select: ['id', 'documentId', ...RELATED_FIELDS] }, relatedBy: { select: ['id', 'documentId', ...RELATED_FIELDS] } },
    });

    if (!product) return ctx.notFound('Produit non trouvé');
    return { data: withEffectivePrices(mergeRelated(product)) };
  },

  async duplicate(ctx) {
    const body = (ctx.request.body?.data ?? {}) as { title?: unknown; slug?: unknown };
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
    if (!title || !slug) return ctx.badRequest('Le titre et le slug sont obligatoires.');

    const documents = strapi.documents('api::product.product');
    const populate = ['categories', 'relatedProducts', 'relatedBy'] as const;
    const found = await documents.findOne({ documentId: ctx.params.id, status: 'published', populate: [...populate] })
      ?? await documents.findOne({ documentId: ctx.params.id, status: 'draft', populate: [...populate] });
    if (!found) return ctx.notFound('Produit non trouvé');
    const source = withEffectivePrice(mergeRelated(found));

    const taken = await strapi.db.query('api::product.product').findOne({ where: { slug }, select: ['id'] });
    if (taken) return ctx.badRequest('Ce slug est déjà utilisé par un autre produit.');

    const copies: string[] = [];
    const copied = new Map<string, string>();
    const copy = async (url: string) => {
      const existing = copied.get(url);
      if (existing) return existing;
      const next = await copyImage(strapi, url, copies);
      copied.set(url, next);
      return next;
    };
    try {
      const image = typeof source.image === 'string' && source.image ? await copy(source.image) : source.image;
      const images: unknown[] = [];
      for (const url of Array.isArray(source.images) ? source.images : []) {
        images.push(typeof url === 'string' && url ? await copy(url) : url);
      }
      const created = await documents.create({
        status: 'published',
        data: {
          title,
          slug,
          externalId: null,
          isActive: false,
          description: source.description,
          metaTitle: source.metaTitle,
          metaDescription: source.metaDescription,
          image,
          images,
          tags: source.tags,
          stockStatus: source.stockStatus,
          stockQuantity: source.stockQuantity,
          variants: source.variants,
          priceCents: source.priceCents,
          originalPriceCents: source.originalPriceCents,
          discountPercent: source.discountPercent,
          discountEndDate: source.discountEndDate,
          promotion: source.promotion,
          rating: source.rating,
          stock: source.stock,
          categories: { set: (source.categories ?? []).map((category: { documentId: string }) => category.documentId) },
          relatedProducts: { set: (source.relatedProducts ?? []).map((related: { documentId: string }) => related.documentId) },
        } as any,
      });
      return { data: created };
    } catch (error) {
      strapi.log.error('Product duplication failed.', error);
      try {
        await removeImages(strapi, new Set(copies), new Set());
      } catch (cleanupError) {
        strapi.log.error('Cleanup of duplicated images failed.', cleanupError);
      }
      return ctx.internalServerError('La duplication du produit a échoué. Consultez les logs Strapi.');
    }
  },

  async delete(ctx) {
    const versions = await strapi.db.query('api::product.product').findMany({
      where: { documentId: ctx.params.id },
      select: ['image', 'images'],
    });
    const result = await super.delete(ctx);
    if (ctx.status >= 200 && ctx.status < 300) {
      try {
        await removeImages(strapi, new Set(versions.flatMap((entry) => [...imagePaths(entry)])), new Set());
      } catch (error) {
        strapi.log.error('Product deleted, but image cleanup failed.', error);
        return ctx.internalServerError('Produit supprimé, mais la suppression physique des photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
  async update(ctx) {
    // Les liens sont réciproques : la liste envoyée remplace tous les liens du produit, dans les deux sens.
    const data = ctx.request.body?.data;
    if (data && 'relatedProducts' in data) data.relatedBy = { set: [] };
    const previous = await strapi.documents('api::product.product').findOne({
      documentId: ctx.params.id,
    });
    const result = await super.update(ctx);
    if (result?.data) {
      try {
        await removeImages(strapi, imagePaths(previous), imagePaths({ ...previous, ...ctx.request.body.data }));
      } catch (error) {
        strapi.log.error('Product saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Produit enregistré, mais la suppression physique des anciennes photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
}));