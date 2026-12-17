import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SiteService } from '../sites/_core/site.service';

const API_PREFIXES = ['/api/', environment.apiUrl.replace(/\/api$/, '') + '/api/'];

/**
 * Identifie la boutique (tenant) pour Strapi : l'id du site (sous-domaine ou domaine du registre) est envoyé
 * dans `x-shop-slug`, aussi bien par le navigateur que par le SSR, dont l'hôte d'origine est perdu.
 */
export const tenantInterceptor: HttpInterceptorFn = (req, next) => {
  if (!API_PREFIXES.some((prefix) => req.url.startsWith(prefix))) return next(req);
  return next(req.clone({ setHeaders: { 'x-shop-slug': inject(SiteService).site.id } }));
};
