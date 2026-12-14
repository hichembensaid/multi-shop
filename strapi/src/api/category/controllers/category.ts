import { factories } from '@strapi/strapi';
import { imagePaths, removeImages } from '../../../utils/removed-images';

export default factories.createCoreController('api::category.category', ({ strapi }) => ({
  async navigation(ctx) {
    // Fixed projection and visibility rules, independent of caller-supplied populate/filters.
    const categories = await strapi.db.query('api::category.category').findMany({
      where: { publishedAt: { $ne: null }, isActive: true },
      select: ['id', 'documentId', 'slug', 'name', 'description', 'icon', 'image', 'sortOrder'],
      populate: { parent: { select: ['documentId'] } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { documentId: 'asc' }],
    });
    const roots = new Set(categories.filter((category) => category.slug && !category.parent).map((category) => category.documentId));

    return {
      data: categories
        .filter((category) => category.slug && (!category.parent || roots.has(category.parent.documentId)))
        .map((category) => ({
          id: category.id,
          documentId: category.documentId,
          slug: category.slug,
          name: category.name,
          description: category.description,
          icon: category.icon,
          image: category.image,
          sortOrder: category.sortOrder,
          parent: category.parent ? { documentId: category.parent.documentId } : null,
        })),
    };
  },

  async find(ctx) {
    const parentDocumentId = typeof ctx.query.parentDocumentId === 'string'
      ? ctx.query.parentDocumentId
      : undefined;
    const categoryRoot = ctx.query.categoryRoot === 'true';

    if (!parentDocumentId && !categoryRoot) {
      const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
      const page = Number(pagination?.page ?? 1);
      const pageSize = Number(pagination?.pageSize ?? 25);
      const search = typeof ctx.query._q === 'string' ? ctx.query._q.trim() : '';
      const where: Record<string, unknown> = {
        publishedAt: { $ne: null },
        ...(search
          ? {
              $or: [
                { name: { $containsi: search } },
                { slug: { $containsi: search } },
                { externalId: { $containsi: search } },
              ],
            }
          : {}),
      };
      const [data, total] = await Promise.all([
        strapi.db.query('api::category.category').findMany({
          where,
          limit: pageSize,
          offset: (page - 1) * pageSize,
          populate: ['parent'],
        }),
        strapi.db.query('api::category.category').count({ where }),
      ]);
      return {
        data,
        meta: { pagination: {
          page,
          pageSize,
          pageCount: Math.ceil(total / pageSize),
          total,
        } },
      };
    }

    const where: Record<string, unknown> = {
      publishedAt: { $ne: null },
      parent: categoryRoot ? null : { documentId: parentDocumentId },
    };

    const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
    const page = Number(pagination?.page ?? 1);
    const pageSize = Number(pagination?.pageSize ?? 25);
    const [data, total] = await Promise.all([
      strapi.db.query('api::category.category').findMany({
        where,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        populate: ['parent'],
      }),
      strapi.db.query('api::category.category').count({ where }),
    ]);

    return {
      data,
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
    const category = await strapi.db.query('api::category.category').findOne({
      where: {
        ...(/^\d+$/.test(identifier)
          ? { id: Number(identifier) }
          : { $or: [{ slug: identifier }, { documentId: identifier }] }),
        publishedAt: { $ne: null },
      },
      populate: ['parent'],
    });

    if (!category) return ctx.notFound('Catégorie non trouvée');
    return { data: category };
  },

  async delete(ctx) {
    const versions = await strapi.db.query('api::category.category').findMany({
      where: { documentId: ctx.params.id },
      select: ['image'],
    });
    const result = await super.delete(ctx);
    if (ctx.status >= 200 && ctx.status < 300) {
      try {
        await removeImages(strapi, new Set(versions.flatMap((entry) => [...imagePaths(entry)])), new Set());
      } catch (error) {
        strapi.log.error('Category deleted, but image cleanup failed.', error);
        return ctx.internalServerError('Catégorie supprimée, mais la suppression physique des photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
  async update(ctx) {
    const previous = await strapi.documents('api::category.category').findOne({
      documentId: ctx.params.id,
    });
    const result = await super.update(ctx);
    if (result?.data) {
      try {
        await removeImages(strapi, imagePaths(previous), imagePaths({ ...previous, ...ctx.request.body.data }));
      } catch (error) {
        strapi.log.error('Category saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Catégorie enregistrée, mais la suppression physique de l’ancienne photo a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
}));