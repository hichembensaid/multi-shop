import type { Core } from '@strapi/strapi';
import type { Context, Next } from 'koa';
import { ContactRateLimiter, contactClientIp } from '../utils/contact-protection';

const CHECKOUT_BODY_LIMIT = 64 * 1024;
const MAX_ACTIVE = 32;

const isCheckoutPath = (path: string) => /^\/api\/storefront\/orders\/?$/i.test(path);

export default (_config: unknown, { strapi }: { strapi: Core.Strapi }) => {
  // 10 commandes / 10 min par IP, 300 / 10 min au total.
  const limiter = new ContactRateLimiter(10, 300, 10 * 60 * 1000);
  let active = 0;

  return async (ctx: Context, next: Next) => {
    if (!isCheckoutPath(ctx.path) || ctx.method === 'OPTIONS') return next();
    ctx.set('Cache-Control', 'no-store');
    if (ctx.method !== 'POST') {
      ctx.set('Allow', 'POST, OPTIONS');
      ctx.throw(405, 'Methode non autorisee.');
    }
    const retryAfter = limiter.take(contactClientIp(ctx));
    if (retryAfter || active >= MAX_ACTIVE) {
      ctx.set('Retry-After', String(retryAfter || 10));
      ctx.status = 429;
      ctx.body = { error: { status: 429, name: 'TooManyRequestsError', message: 'Trop de demandes. Reessayez dans quelques minutes.' } };
      return;
    }
    if (!ctx.is('application/json') || (ctx.get('content-encoding') && ctx.get('content-encoding') !== 'identity')) {
      ctx.throw(415, 'Seule une commande JSON non compressee est acceptee.');
    }
    const length = ctx.get('content-length');
    if (!/^\d+$/.test(length)) ctx.throw(411, 'La taille de la commande est requise.');
    if (Number(length) > CHECKOUT_BODY_LIMIT) ctx.throw(413, 'La commande est trop volumineuse.');
    active++;
    try {
      await next();
    } finally {
      active--;
    }
  };
};

