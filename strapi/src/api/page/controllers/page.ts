import { factories, type Core } from '@strapi/strapi';
import type { Context } from 'koa';
import { parseNavigation, resolveNavigation, type NavConfig } from '../../../utils/navigation';
import { resolveShop, shopFilter } from '../../../utils/shop-context';

async function findPages(strapi: Core.Strapi, ctx: Context, visibleOnly: boolean) {
  const pagination = ctx.query.pagination as { page?: number | string; pageSize?: number | string } | undefined;
  const page = Number(pagination?.page ?? 1);
  const pageSize = Number(pagination?.pageSize ?? 25);
  const search = typeof ctx.query._q === 'string' ? ctx.query._q.trim() : '';

  const filters = {
    ...(visibleOnly ? { isActive: true } : {}),
    ...(search ? {
      $or: [
        { title: { $containsi: search } },
        { slug: { $containsi: search } },
      ],
    } : {}),
  };

  const [data, total] = await Promise.all([
    strapi.documents('api::page.page').findMany({
      start: (page - 1) * pageSize,
      limit: pageSize,
      sort: ['title:asc'],
      filters,
    }),
    strapi.documents('api::page.page').count({ filters }),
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

async function findPage(strapi: Core.Strapi, ctx: Context, visibleOnly: boolean) {
  const identifier = ctx.params.id;
  const entry = await strapi.db.query('api::page.page').findOne({
    where: {
      ...(/^\d+$/.test(identifier)
        ? { id: Number(identifier) }
        : { $or: [{ slug: identifier }, { documentId: identifier }] }),
      ...(visibleOnly ? { isActive: true } : {}),
    },
  });

  if (!entry) return ctx.notFound('Page non trouvée');
  return { data: entry };
}

export default factories.createCoreController('api::page.page', ({ strapi }) => ({
  // Pages référencées par la navigation, limitées à la boutique résolue.
  async menu(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    const pages = await strapi.db.query('api::page.page').findMany({
      where: { isActive: true, ...(shop.tenant ? { tenant: shop.tenant } : {}) },
      select: ['documentId', 'title', 'slug', 'isActive'],
    });
    return { data: resolveNavigation(setting?.navigation as NavConfig | null, pages) };
  },
  async manageNavigation(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    return { data: (setting?.navigation as NavConfig | null) ?? {} };
  },
  async saveNavigation(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const parsed = parseNavigation(ctx.request.body?.data);
    if ('error' in parsed) return ctx.badRequest(parsed.error);
    const ids = [...new Set(Object.values(parsed.config).flat().flatMap((item) => (item.type === 'page' ? [item.page] : [])))];
    if (ids.length) {
      const found = await strapi.db.query('api::page.page').findMany({
        where: { documentId: { $in: ids }, ...(shop.tenant ? { tenant: shop.tenant } : {}) },
        select: ['documentId'],
      });
      const known = new Set(found.map((page) => page.documentId));
      const missing = ids.filter((id) => !known.has(id));
      if (missing.length) return ctx.badRequest('Une page sélectionnée n\'existe plus.');
    }
    const documents = strapi.documents('api::setting.setting');
    const setting = await documents.findFirst({ filters: shopFilter(shop) });
    if (!setting) return ctx.notFound('Paramètres introuvables.');
    await documents.update({ documentId: setting.documentId, data: { navigation: parsed.config } as never });
    return { data: parsed.config };
  },

  async navigation() {
    const pages = await strapi.db.query('api::page.page').findMany({
      where: { isActive: true },
      select: ['slug'],
      orderBy: { slug: 'asc' },
    });
    return { data: pages.map(page => page.slug).filter((slug): slug is string => typeof slug === 'string' && slug.length > 0) };
  },
  find(ctx) {
    return findPages(strapi, ctx, true);
  },
  findOne(ctx) {
    return findPage(strapi, ctx, true);
  },
  manageFind(ctx) {
    return findPages(strapi, ctx, false);
  },
  manageFindOne(ctx) {
    return findPage(strapi, ctx, false);
  },
}));
