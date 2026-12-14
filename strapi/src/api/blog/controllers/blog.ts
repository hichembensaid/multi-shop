import { factories } from '@strapi/strapi';
import { imagePaths, removeImages } from '../../../utils/removed-images';

export default factories.createCoreController('api::blog.blog', ({ strapi }) => ({
  async find(ctx) {
    const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
    const page = Number(pagination?.page ?? 1);
    const pageSize = Number(pagination?.pageSize ?? 25);
    const search = typeof ctx.query._q === 'string' ? ctx.query._q.trim() : '';
    const categoryDocumentId = typeof ctx.query.categoryDocumentId === 'string'
      ? ctx.query.categoryDocumentId
      : undefined;
    const isFeatured = ctx.query.isFeatured === 'true';

    const conditions: Record<string, unknown>[] = [];
    if (search) {
      conditions.push({
        $or: [
          { title: { $containsi: search } },
          { excerpt: { $containsi: search } },
          { slug: { $containsi: search } },
          { externalId: { $containsi: search } },
        ],
      });
    }
    if (categoryDocumentId) conditions.push({ category: { documentId: categoryDocumentId } });
    if (isFeatured) conditions.push({ isFeatured: true });
    const filters = (conditions.length ? { $and: conditions } : undefined) as any;

    const [data, total] = await Promise.all([
      strapi.documents('api::blog.blog').findMany({
        start: (page - 1) * pageSize,
        limit: pageSize,
        sort: ['publishedDate:desc', 'createdAt:desc'],
        filters,
        populate: ['category'],
        status: 'published',
      }),
      strapi.documents('api::blog.blog').count({ filters, status: 'published' }),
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
    const blog = await strapi.db.query('api::blog.blog').findOne({
      where: {
        ...(/^\d+$/.test(identifier)
          ? { id: Number(identifier) }
          : { slug: identifier }),
        publishedAt: { $ne: null },
      },
      populate: ['category'],
    });

    if (!blog) return ctx.notFound('Article non trouvé');
    return { data: blog };
  },

  async delete(ctx) {
    const versions = await strapi.db.query('api::blog.blog').findMany({
      where: { documentId: ctx.params.id },
      select: ['image', 'images'],
    });
    const result = await super.delete(ctx);
    if (ctx.status >= 200 && ctx.status < 300) {
      try {
        await removeImages(strapi, new Set(versions.flatMap((entry) => [...imagePaths(entry)])), new Set());
      } catch (error) {
        strapi.log.error('Blog deleted, but image cleanup failed.', error);
        return ctx.internalServerError('Article supprimé, mais la suppression physique des photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },

  async update(ctx) {
    const previous = await strapi.documents('api::blog.blog').findOne({
      documentId: ctx.params.id,
    });
    const result = await super.update(ctx);
    if (result?.data) {
      try {
        await removeImages(strapi, imagePaths(previous), imagePaths({ ...previous, ...ctx.request.body.data }));
      } catch (error) {
        strapi.log.error('Blog saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Article enregistré, mais la suppression physique des anciennes photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
}));
