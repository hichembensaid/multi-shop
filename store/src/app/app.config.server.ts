import { HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SITE_ORIGIN } from './core/site-seo.service';
import { tenantInterceptor } from './core/tenant.interceptor';
import { SiteService } from './sites/_core/site.service';

/** Origine de Strapi, jointe par le serveur SSR pour les appels relatifs (/api, /uploads). */
const API_ORIGIN = (typeof process !== 'undefined' && process.env['API_ORIGIN']) || 'http://localhost:1337';

const INTERNAL_API_KEY = (typeof process !== 'undefined' && process.env['INTERNAL_API_KEY']) || '';

/** Le SSR prouve à Strapi qu'il est un appel interne (clé jamais envoyée au navigateur) : x-shop-slug est alors accepté. */
const absoluteApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/') || req.url.startsWith('//')) return next(req);
  let headers = INTERNAL_API_KEY ? req.headers.set('x-internal-key', INTERNAL_API_KEY) : req.headers;
  const host = inject(SiteService).site.host;
  if (host) headers = headers.set('x-shop-host', host);
  return next(req.clone({ url: API_ORIGIN + req.url, headers }));
};

/** Origine publique du site pour les URL absolues (canonical, og:url, JSON-LD). Ex. SITE_URL=https://monsite.com */
const SITE_URL = ((typeof process !== 'undefined' && process.env['SITE_URL']) || 'http://localhost:4000').replace(/\/+$/, '');

const serverConfig: ApplicationConfig = {
  providers: [
    { provide: SITE_ORIGIN, useValue: SITE_URL },
    provideServerRendering(withRoutes(serverRoutes)),
    provideHttpClient(withFetch(), withInterceptors([tenantInterceptor, absoluteApiInterceptor])),
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);


