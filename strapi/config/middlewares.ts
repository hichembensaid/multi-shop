import type { Core } from '@strapi/strapi';
import { shopCorsOrigin } from '../src/utils/cors-origins';

const config: Core.Config.Middlewares = [
  'strapi::logger',
  'strapi::errors',
  'global::noindex',
  'strapi::security',
  {
    name: 'strapi::cors',
    config: {
      // Origines exactes du front. Local : Angular 4200, admin 5173/4173. Production : www + admin.
      // Surcharge possible avec CORS_ORIGIN (liste séparée par des virgules).
      // Les origines des boutiques actives (domaine / sous-domaine) sont ajoutées dynamiquement.
      origin: shopCorsOrigin(process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean)
        || (process.env.NODE_ENV === 'production'
          ? ['https://www.lart-du-meuble.tn', 'https://admin.lart-du-meuble.tn']
          : ['http://localhost:4200', 'http://localhost:5173', 'http://localhost:4173'])),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      headers: ['Content-Type', 'Authorization', 'Accept', 'X-Shop-Slug'],
      credentials: true,
      keepHeaderOnError: true,
    },
  },
  {
    name: 'strapi::poweredBy',
    config: { poweredBy: '' },
  },
  'strapi::query',
  'global::contact-guard',
  'global::checkout-guard',
  'strapi::body',
  'strapi::session',
  'strapi::favicon',
  'strapi::public',
];

export default config;
