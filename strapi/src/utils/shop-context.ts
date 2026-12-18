import type { Core } from '@strapi/strapi';
import { timingSafeEqual } from 'node:crypto';

const SHOP_UID = 'api::shop.shop';

type ShopEntry = { id: number; documentId: string; slug: string; tenant?: string | null; isDefault?: boolean | null };

function firstHeader(value: unknown) {
  return (Array.isArray(value) ? value[0] : value) as string | undefined;
}

export async function getDefaultShop(strapi: Core.Strapi): Promise<ShopEntry | null> {
  return (await strapi.documents(SHOP_UID).findFirst({ filters: { isDefault: true } })) as ShopEntry | null;
}

type ShopHost = { slug?: string | null; domain?: string | null; subdomain?: string | null };

// Domaines parents des sous-domaines de boutiques (ex. lartdumeuble.<base>). Surcharge : SHOP_BASE_DOMAINS="a.tn,b.com".
export function baseDomains(): string[] {
  const fallback = process.env.NODE_ENV === 'production' ? 'lart-du-meuble.tn' : 'localhost';
  return (process.env.SHOP_BASE_DOMAINS ?? fallback).split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
}

export function hostnameOf(value: unknown): string {
  try {
    return new URL(String(value)).hostname.toLowerCase();
  } catch {
    return '';
  }
}

// Vrai si l'hôte (Origin / Referer) appartient à la boutique : son domaine, ou slug/sous-domaine sous un domaine parent.
export function hostBelongsToShop(shop: ShopHost, host: string): boolean {
  if (!host) return false;
  const bare = host.replace(/^www\./, '');
  const domain = shop.domain?.trim().toLowerCase();
  if (domain && (domain === host || domain === bare)) return true;
  return [shop.subdomain, shop.slug]
    .filter((label): label is string => Boolean(label))
    .some((label) => baseDomains().some((base) => host === `${label.toLowerCase()}.${base}`));
}

// Appel interne (SSR du store) : x-internal-key égale à INTERNAL_API_KEY. Sans clé configurée, accepté hors production.
export function isTrustedInternal(headers: Record<string, unknown> | undefined): boolean {
  const expected = process.env.INTERNAL_API_KEY;
  if (!expected) return process.env.NODE_ENV !== 'production';
  const received = Buffer.from(firstHeader(headers?.['x-internal-key']) ?? '');
  const wanted = Buffer.from(expected);
  return received.length === wanted.length && timingSafeEqual(received, wanted);
}

// Utilisateur de la requête : celui de l'authentification Strapi, ou celui du JWT Bearer sur les routes publiques (auth: false).
export async function requestUserId(strapi: Core.Strapi, ctx: any): Promise<number | null> {
  const fromState = ctx.state?.user?.id;
  if (fromState) return fromState;
  if (!ctx.request?.headers?.authorization) return null;
  try {
    const payload = await strapi.plugin('users-permissions').service('jwt').getToken(ctx);
    return payload?.id ?? null;
  } catch {
    return null;
  }
}

// Boutique de l'utilisateur connecté (admin), sinon boutique du domaine / sous-domaine / en-tête x-shop-slug
// (vitrine publique), sinon boutique par défaut. Pour un visiteur, x-shop-slug et x-forwarded-host ne sont
// acceptés que d'un appel interne de confiance, ou si l'Origin/Referer appartient à la boutique demandée.
export async function resolveShop(strapi: Core.Strapi, ctx: any): Promise<ShopEntry | null> {
  const headers = ctx.request?.headers as Record<string, unknown> | undefined;
  let isAdmin = false;
  const userId = await requestUserId(strapi, ctx);
  if (userId) {
    const user = await strapi.db.query('plugin::users-permissions.user').findOne({ where: { id: userId } });
    // Un utilisateur "admin" voit la boutique demandée (x-shop-slug) ou la boutique par défaut.
    if (user?.userType !== 'admin') {
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { owner: userId } });
      return (shop as ShopEntry) ?? null;
    }
    isAdmin = true;
  }

  const trusted = isAdmin || isTrustedInternal(headers);
  const host = ((trusted ? firstHeader(headers?.['x-forwarded-host']) : undefined) ?? firstHeader(headers?.host) ?? '')
    .split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  const slug = firstHeader(headers?.['x-shop-slug'])?.trim().toLowerCase();
  if (slug && !trusted) {
    const candidate = (await strapi.documents(SHOP_UID).findFirst({ filters: { shopStatus: 'active', slug } })) as (ShopEntry & ShopHost) | null;
    const origin = hostnameOf(firstHeader(headers?.origin) ?? firstHeader(headers?.referer));
    if (candidate && hostBelongsToShop(candidate, origin)) return candidate;
  }
  const or: Record<string, string>[] = [];
  if (slug && trusted) or.push({ slug });
  if (host) {
    or.push({ domain: host });
    const subdomain = host.split('.')[0];
    if (subdomain && host.includes('.')) or.push({ subdomain });
  }
  if (or.length) {
    const shop = await strapi.documents(SHOP_UID).findFirst({ filters: { shopStatus: 'active', $or: or } });
    if (shop) return shop as ShopEntry;
  }
  return getDefaultShop(strapi);
}

// Boutique active correspondant strictement à l'hôte du visiteur (domaine propre, ou slug/sous-domaine sous un
// domaine parent), sans repli sur la boutique par défaut. L'hôte vient de x-shop-host pour un appel interne
// (SSR), sinon de l'Origin/Referer du navigateur.
export async function resolveShopByHost(strapi: Core.Strapi, ctx: any): Promise<(ShopEntry & ShopHost & { name?: string }) | null> {
  const headers = ctx.request?.headers as Record<string, unknown> | undefined;
  const raw = isTrustedInternal(headers) && firstHeader(headers?.['x-shop-host'])
    ? firstHeader(headers?.['x-shop-host'])!
    : hostnameOf(firstHeader(headers?.origin) ?? firstHeader(headers?.referer));
  const host = raw.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  if (!host.includes('.')) return null;
  const bare = host.replace(/^www\./, '');
  const label = host.split('.')[0];
  const candidates = (await strapi.documents(SHOP_UID).findMany({
    filters: { shopStatus: 'active', $or: [{ domain: host }, { domain: bare }, { subdomain: label }, { slug: label }] },
  })) as (ShopEntry & ShopHost & { name?: string })[];
  return candidates.find((shop) => hostBelongsToShop(shop, host)) ?? null;
}

export const shopFilter = (shop: { documentId: string }) => ({ shop: { documentId: shop.documentId } });

// Utilisateur admin connecté sans boutique ciblée (en-tête x-shop-slug) : accès à toutes les boutiques.
export async function seesAllTenants(strapi: Core.Strapi, ctx: any): Promise<boolean> {
  if (ctx.state.seesAllTenants !== undefined) return ctx.state.seesAllTenants;
  let result = false;
  const userId = await requestUserId(strapi, ctx);
  if (userId && !firstHeader(ctx.request?.headers?.['x-shop-slug'])?.trim()) {
    const user = await strapi.db.query('plugin::users-permissions.user').findOne({ where: { id: userId } });
    result = user?.userType === 'admin';
  }
  ctx.state.seesAllTenants = result;
  return result;
}

export const DEFAULT_TENANT = 'default';
export const TENANT_UIDS = [
  'api::product.product', 'api::category.category', 'api::order.order', 'api::page.page',
  'api::blog.blog', 'api::blog-category.blog-category', 'api::message.message',
    'api::booking.booking', 'api::booking-setting.booking-setting', 'api::booking-schedule.booking-schedule',
  ];

export async function ensureDefaultShop(strapi: Core.Strapi, name: string): Promise<ShopEntry> {
  const users = strapi.db.query('plugin::users-permissions.user');
  await users.updateMany({ where: { userType: null }, data: { userType: 'shop' } });
  const existing = await getDefaultShop(strapi);
  if (existing) {
    if (existing.tenant) return existing;
    await strapi.db.query(SHOP_UID).update({ where: { id: existing.id }, data: { tenant: DEFAULT_TENANT } });
    return { ...existing, tenant: DEFAULT_TENANT };
  }
  const [firstUser] = await users.findMany({ where: { shop: null, userType: 'shop' }, orderBy: { id: 'asc' }, limit: 1 });
  return (await strapi.documents(SHOP_UID).create({
    data: { name, slug: 'default', tenant: DEFAULT_TENANT, shopStatus: 'active', isDefault: true, owner: firstUser?.id ?? null },
  })) as ShopEntry;
}

// Donne le tenant de la boutique par défaut aux enregistrements créés avant le multi-boutique
// (brouillons et versions publiées comprises).
export async function assignOrphansToTenant(strapi: Core.Strapi, shop: ShopEntry) {
  if (!shop.tenant) return;
  for (const uid of TENANT_UIDS) {
    await strapi.db.query(uid as any).updateMany({ where: { tenant: null }, data: { tenant: shop.tenant } });
  }
}

// Rattache à la boutique par défaut les enregistrements créés avant le multi-boutique.
export async function assignOrphansToShop(strapi: Core.Strapi, uids: string[], shop: ShopEntry) {
  for (const uid of uids) {
    const query = strapi.db.query(uid as any);
    const rows = await query.findMany({ where: { shop: null }, select: ['id'] });
    for (const row of rows) await query.update({ where: { id: row.id }, data: { shop: shop.id } });
  }
}
