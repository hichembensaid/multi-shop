import { factories, type Core } from '@strapi/strapi';
import type { Context } from 'koa';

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
