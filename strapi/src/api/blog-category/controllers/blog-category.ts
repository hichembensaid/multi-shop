import { factories } from '@strapi/strapi';
import { imagePaths, removeImages } from '../../../utils/removed-images';

export default factories.createCoreController('api::blog-category.blog-category', ({ strapi }) => ({
  async find(ctx) {
    const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
    const page = Number(pagination?.page ?? 1);
    const pageSize = Number(pagination?.pageSize ?? 25);
    const search = typeof ctx.query._q === 'string' ? ctx.query._q.trim() : '';
    const filters = search
      ? {
          $or: [
            { name: { $containsi: search } },
            { slug: { $containsi: search } },
            { externalId: { $containsi: search } },
          ],
        }
      : undefined;
    const [data, total] = await Promise.all([
      strapi.documents('api::blog-category.blog-category').findMany({
        start: (page - 1) * pageSize,
        limit: pageSize,
        sort: ['sortOrder:asc', 'name:asc'],
        filters,
        status: 'published',
      }),
      strapi.documents('api::blog-category.blog-category').count({ filters, status: 'published' }),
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
    const category = await strapi.db.query('api::blog-category.blog-category').findOne({
      where: {
        ...(/^\d+$/.test(identifier)
          ? { id: Number(identifier) }
          : { slug: identifier }),
        publishedAt: { $ne: null },
      },
    });

    if (!category) return ctx.notFound('Catégorie de blog non trouvée');
    return { data: category };
  },

  async delete(ctx) {
    const versions = await strapi.db.query('api::blog-category.blog-category').findMany({
      where: { documentId: ctx.params.id },
      select: ['image'],
    });
    const result = await super.delete(ctx);
    if (ctx.status >= 200 && ctx.status < 300) {
      try {
        await removeImages(strapi, new Set(versions.flatMap((entry) => [...imagePaths(entry)])), new Set());
      } catch (error) {
        strapi.log.error('Blog category deleted, but image cleanup failed.', error);
        return ctx.internalServerError('Catégorie de blog supprimée, mais la suppression physique des photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },

  async update(ctx) {
    const previous = await strapi.documents('api::blog-category.blog-category').findOne({
      documentId: ctx.params.id,
    });
    const result = await super.update(ctx);
    if (result?.data) {
      try {
        await removeImages(strapi, imagePaths(previous), imagePaths({ ...previous, ...ctx.request.body.data }));
      } catch (error) {
        strapi.log.error('Blog category saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Catégorie de blog enregistrée, mais la suppression physique de l’ancienne photo a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
}));
