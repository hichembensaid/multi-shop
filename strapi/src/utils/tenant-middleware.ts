import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { TENANT_UIDS, resolveShop, seesAllTenants } from './shop-context';

const LIST_ACTIONS = new Set(['findMany', 'findFirst', 'count']);
const DOCUMENT_ACTIONS = new Set(['findOne', 'update', 'delete', 'publish', 'unpublish', 'discardDraft', 'clone']);

// Le slug est unique par boutique (et non plus globalement) : deux boutiques peuvent avoir « a-propos ».
async function assertSlugUniqueInTenant(strapi: Core.Strapi, context: { uid: string; action: string; params: any }) {
  const { action, params } = context;
  if (action !== 'create' && action !== 'update') return;
  const slug = params.data?.slug;
  if (typeof slug !== 'string' || !slug) return;
  const query = strapi.db.query(context.uid as any);
  let tenant: string | null | undefined = params.data.tenant;
  if (action === 'update' && params.documentId) {
    const row = await query.findOne({ where: { documentId: params.documentId }, select: ['tenant'] });
    tenant = row?.tenant ?? tenant;
  }
  if (tenant === undefined) return;
  const where: Record<string, unknown> = { slug, tenant: tenant ?? null };
  if (params.documentId) where.documentId = { $ne: params.documentId };
  if (await query.count({ where })) {
    throw new errors.ValidationError('Ce slug est déjà utilisé.', { errors: [{ path: ['slug'], message: 'This attribute must be unique' }] } as never);
  }
}

// Isolation par tenant des requêtes /api : le tenant est celui de la boutique résolue (utilisateur, domaine,
// en-tête x-shop-slug ou boutique par défaut). Le code interne sans requête (bootstrap, imports) n'est pas filtré.
export function registerTenantMiddleware(strapi: Core.Strapi) {
  // Les contrôleurs qui lisent via strapi.db.query contournent le middleware de documents : on filtre aussi au niveau DB.
  const scopeDbRead = async (event: { params: { where?: Record<string, any> } }) => {
    const ctx = strapi.requestContext.get();
    if (!ctx || !String(ctx.request?.url ?? '').startsWith('/api/')) return;
    if (await seesAllTenants(strapi, ctx)) return;
    if (ctx.state.shopResolved === undefined) {
      ctx.state.shopResolved = (await resolveShop(strapi, ctx)) ?? null;
    }
    const scope = { tenant: ctx.state.shopResolved?.tenant ?? '__none__' };
    event.params.where = event.params.where ? { $and: [event.params.where, scope] } : scope;
  };
  strapi.db.lifecycles.subscribe({
    models: TENANT_UIDS as string[],
    beforeFindMany: scopeDbRead,
    beforeFindOne: scopeDbRead,
    beforeCount: scopeDbRead,
  });

  strapi.documents.use(async (context, next) => {
    if (!(TENANT_UIDS as string[]).includes(context.uid)) return next();
    const guarded = async () => {
      await assertSlugUniqueInTenant(strapi, context);
      return next();
    };
    const ctx = strapi.requestContext.get();
    if (!ctx || !String(ctx.request?.url ?? '').startsWith('/api/')) return guarded();

    const params = context.params as Record<string, any>;
    const action = context.action as string;
    const all = await seesAllTenants(strapi, ctx);

    if (all) {
      // Admin : lecture et modification de toutes les boutiques ; une création vise la boutique par défaut sauf tenant explicite.
      if (action === 'create') {
        const tenant = params.data?.tenant || ctx.state.shopResolved?.tenant || (await resolveShop(strapi, ctx))?.tenant;
        if (!tenant) throw new errors.ForbiddenError('Aucune boutique n\'est associée à cette requête.');
        params.data = { ...params.data, tenant };
      } else if (action === 'update' && params.data) {
        delete params.data.tenant;
      }
      return guarded();
    }

    if (ctx.state.shopResolved === undefined) {
      ctx.state.shopResolved = (await resolveShop(strapi, ctx)) ?? null;
    }
    const tenant: string | null = ctx.state.shopResolved?.tenant ?? null;
    if (LIST_ACTIONS.has(action)) {
      const scope = { tenant: tenant ?? '__none__' };
      params.filters = params.filters ? { $and: [params.filters, scope] } : scope;
    } else if (action === 'create') {
      if (!tenant) throw new errors.ForbiddenError('Aucune boutique n\'est associée à cette requête.');
      params.data = { ...params.data, tenant };
    } else if (DOCUMENT_ACTIONS.has(action) && params.documentId) {
      const row = await strapi.db.query(context.uid as any).findOne({
        where: { documentId: params.documentId }, select: ['tenant'],
      });
      if (row && row.tenant !== tenant) throw new errors.NotFoundError('Not Found');
      if (action === 'update' && params.data) delete params.data.tenant;
    }
    return guarded();
  });
}
