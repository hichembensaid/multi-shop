import type { Core } from '@strapi/strapi';
import type { Context, Next } from 'koa';
import { CONTACT_BODY_LIMIT, ContactRateLimiter, contactClientIp, isContactPath } from '../utils/contact-protection';

export default (_config: unknown, { strapi }: { strapi: Core.Strapi }) => {
  const submissions = new ContactRateLimiter(5, 100, 10 * 60 * 1000);
  const challenges = new ContactRateLimiter(20, 300, 60 * 1000);
  let active = 0;

  return async (ctx: Context, next: Next) => {
    if (!isContactPath(ctx.path) || ctx.method === 'OPTIONS') return next();
    ctx.set('Cache-Control', 'no-store');
    const challenge = /\/challenge\/?$/i.test(ctx.path);
    if (ctx.method !== (challenge ? 'GET' : 'POST')) {
      ctx.set('Allow', challenge ? 'GET, OPTIONS' : 'POST, OPTIONS');
      ctx.throw(405, 'Methode non autorisee.');
    }
    const retryAfter = (challenge ? challenges : submissions).take(contactClientIp(ctx));
    if (retryAfter || active >= 16) {
      ctx.set('Retry-After', String(retryAfter || 10));
      ctx.status = 429;
      ctx.body = { error: { status: 429, name: 'TooManyRequestsError', message: 'Trop de demandes. Reessayez dans quelques minutes.' } };
      return;
    }
    if (!challenge) {
      if (!ctx.is('application/json') || (ctx.get('content-encoding') && ctx.get('content-encoding') !== 'identity')) {
        ctx.throw(415, 'Seul un message JSON non compresse est accepte.');
      }
      const length = ctx.get('content-length');
      // Requiring a bounded, uncompressed length also covers direct/chunked requests.
      if (!/^\d+$/.test(length)) ctx.throw(411, 'La taille du message est requise.');
      if (Number(length) > CONTACT_BODY_LIMIT) ctx.throw(413, 'Le message est trop volumineux.');
    }
    active++;
    const timer = setTimeout(() => {
      strapi.log.warn('Contact request exceeded the 10 second deadline.');
      if (!ctx.res.headersSent) {
        ctx.res.writeHead(408, { 'Content-Type': 'application/json', Connection: 'close' });
        ctx.res.end(JSON.stringify({ error: { status: 408, message: 'La demande a expire. Reessayez.' } }));
      }
      ctx.req.destroy();
    }, 10_000);
    timer.unref();
    try {
      await next();
    } finally {
      clearTimeout(timer);
      active--;
    }
  };
};
