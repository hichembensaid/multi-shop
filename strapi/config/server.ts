import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '127.0.0.1'),
  port: env.int('PORT', 1337),
  // Derrière Nginx (HTTPS) : cookies sécurisés et URL absolues correctes.
  // Strapi 5 : Koa doit faire confiance à X-Forwarded-Proto (sinon cookie secure refusé).
  proxy: { koa: env.bool('IS_PROXIED', true) },
  url: env('PUBLIC_URL', ''),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});

export default config;
