import type { Core } from '@strapi/strapi';
import { resolveShop } from '../../../utils/shop-context';

const FILE_UID = 'plugin::upload.file';
const NO_SHOP = 'Aucune boutique n\'est associée à cet utilisateur.';

// Les fichiers de la médiathèque d'un site vivent dans uploads/<slug>/media/.
const mediaPrefix = (slug: string) => `/uploads/${slug}/media/`;

const toItem = (file: any) => ({
  id: file.id,
  name: file.name,
  url: file.url,
  mime: file.mime,
  size: file.size,
  width: file.width,
  height: file.height,
  createdAt: file.createdAt,
});

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async manageFind(ctx: any) {
    ctx.set('Cache-Control', 'no-store');
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden(NO_SHOP);
    const page = Math.max(1, Number(ctx.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(ctx.query.pageSize) || 24));
    const search = typeof ctx.query.search === 'string' ? ctx.query.search.trim() : '';
    const where: Record<string, unknown> = { url: { $startsWith: mediaPrefix(shop.slug) } };
    if (search) where.name = { $containsi: search };
    const [files, total] = await Promise.all([
      strapi.db.query(FILE_UID).findMany({
        where, orderBy: { createdAt: 'desc' }, limit: pageSize, offset: (page - 1) * pageSize,
      }),
      strapi.db.query(FILE_UID).count({ where }),
    ]);
    return {
      data: files.map(toItem),
      meta: { pagination: { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) } },
    };
  },

  async manageDelete(ctx: any) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden(NO_SHOP);
    const id = Number(ctx.params.id);
    if (!Number.isInteger(id) || id < 1) return ctx.badRequest('Identifiant invalide.');
    const file = await strapi.db.query(FILE_UID).findOne({ where: { id } });
    if (!file || !String(file.url).startsWith(mediaPrefix(shop.slug))) return ctx.notFound('Image introuvable.');
    await strapi.plugin('upload').service('upload').remove(file);
    ctx.status = 204;
  },
});
