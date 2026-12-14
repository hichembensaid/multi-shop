import type { Core } from '@strapi/strapi';

export type SitemapUrl = { path: string; lastmod?: string; changefreq: string; priority: string };

const MAX_AGE_MS = 60 * 60 * 1000; // filet de sécurité : régénération au moins toutes les heures
let cache: { at: number; urls: SitemapUrl[] } | null = null;

export const getSitemapCache = () => (cache && Date.now() - cache.at < MAX_AGE_MS ? cache.urls : null);
export const setSitemapCache = (urls: SitemapUrl[]) => { cache = { at: Date.now(), urls }; };
export const invalidateSitemapCache = () => { cache = null; };

const MODELS = new Set([
  'api::product.product',
  'api::category.category',
  'api::blog.blog',
  'api::blog-category.blog-category',
  'api::page.page',
  'api::setting.setting',
]);

/** Vide le cache du sitemap dès qu'un contenu référencé est créé, modifié, publié ou supprimé. */
export function watchSitemapChanges(strapi: Core.Strapi) {
  const invalidate = () => invalidateSitemapCache();
  strapi.db.lifecycles.subscribe({
    models: [...MODELS],
    afterCreate: invalidate,
    afterUpdate: invalidate,
    afterDelete: invalidate,
    afterCreateMany: invalidate,
    afterUpdateMany: invalidate,
    afterDeleteMany: invalidate,
  } as never);
}

