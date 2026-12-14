import type { Context, Next } from 'koa';

/**
 * L'API et l'admin Strapi ne doivent pas être indexés par les moteurs de recherche.
 * Les images (/uploads) restent indexables (Google Images).
 */
export default () => async (ctx: Context, next: Next) => {
  await next();
  if (!ctx.path.startsWith('/uploads/')) {
    ctx.set('X-Robots-Tag', 'noindex, nofollow');
  }
};

