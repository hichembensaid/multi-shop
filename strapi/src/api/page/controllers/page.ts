import { factories, type Core } from '@strapi/strapi';
import type { Context } from 'koa';
import { parseNavigation, resolveNavigation, type NavConfig } from '../../../utils/navigation';
import { PAGE_BLOCKS, parseSections } from '../../../utils/page-sections';
import { resolveShop, shopFilter } from '../../../utils/shop-context';
import { removeImages } from '../../../utils/removed-images';

// Toutes les images locales (/uploads/...) référencées par les blocs (champs image, images du texte riche) et l'ancien contenu.
function pageImages(entry: { content?: unknown; sections?: unknown } | null) {
  const found = new Set<string>();
  const walk = (node: unknown, depth = 0) => {
    if (depth > 12) return;
    if (typeof node === 'string') {
      if (node.startsWith('/uploads/')) found.add(node);
    } else if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1));
    } else if (node && typeof node === 'object') {
      Object.values(node).forEach((item) => walk(item, depth + 1));
    }
  };
  walk(entry?.sections);
  walk(entry?.content);
  return found;
}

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

// Remplace les sections du corps de requête par leur version validée ; retourne un message en cas d'erreur.
function sanitizeSections(ctx: Context): string | null {
  const data = ctx.request.body?.data;
  if (!data || data.sections === undefined || data.sections === null) return null;
  const parsed = parseSections(data.sections);
  if ('error' in parsed) return parsed.error;
  data.sections = parsed.sections;
  return null;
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
  blocks() {
    return { data: PAGE_BLOCKS };
  },
  async create(ctx) {
    const error = sanitizeSections(ctx);
    if (error) return ctx.badRequest(error);
    return super.create(ctx);
  },
  async update(ctx) {
    const error = sanitizeSections(ctx);
    if (error) return ctx.badRequest(error);
    const previous = await strapi.documents('api::page.page').findOne({ documentId: ctx.params.id });
    const result = await super.update(ctx);
    if (result?.data && previous) {
      try {
        await removeImages(strapi, pageImages(previous), pageImages({ ...previous, ...ctx.request.body.data }));
      } catch (cleanupError) {
        strapi.log.error('Page saved, but removed image cleanup failed.', cleanupError);
        return ctx.internalServerError('Page enregistrée, mais la suppression physique des anciennes photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
  async delete(ctx) {
    const versions = await strapi.db.query('api::page.page').findMany({
      where: { documentId: ctx.params.id },
      select: ['content', 'sections'],
    });
    const result = await super.delete(ctx);
    if (ctx.status >= 200 && ctx.status < 300) {
      try {
        await removeImages(strapi, new Set(versions.flatMap((entry) => [...pageImages(entry)])), new Set());
      } catch (cleanupError) {
        strapi.log.error('Page deleted, but image cleanup failed.', cleanupError);
        return ctx.internalServerError('Page supprimée, mais la suppression physique des photos a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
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
