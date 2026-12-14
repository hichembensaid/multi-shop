import { HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SITE_ORIGIN } from './core/site-seo.service';

/** Origine de Strapi, jointe par le serveur SSR pour les appels relatifs (/api, /uploads). */
const API_ORIGIN = (typeof process !== 'undefined' && process.env['API_ORIGIN']) || 'http://localhost:1337';

const absoluteApiInterceptor: HttpInterceptorFn = (req, next) =>
  next(req.url.startsWith('/') && !req.url.startsWith('//') ? req.clone({ url: API_ORIGIN + req.url }) : req);

/** Origine publique du site pour les URL absolues (canonical, og:url, JSON-LD). Ex. SITE_URL=https://monsite.com */
const SITE_URL = ((typeof process !== 'undefined' && process.env['SITE_URL']) || 'http://localhost:4000').replace(/\/+$/, '');

const serverConfig: ApplicationConfig = {
  providers: [
    { provide: SITE_ORIGIN, useValue: SITE_URL },
    provideServerRendering(withRoutes(serverRoutes)),
    provideHttpClient(withFetch(), withInterceptors([absoluteApiInterceptor])),
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);


