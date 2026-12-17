import type { Core } from '@strapi/strapi';

export type SitemapUrl = { path: string; lastmod?: string; changefreq: string; priority: string };

const MAX_AGE_MS = 60 * 60 * 1000; // filet de sécurité : régénération au moins toutes les heures
const cache = new Map<string, { at: number; urls: SitemapUrl[] }>();

export const getSitemapCache = (key: string) => {
  const entry = cache.get(key);
  return entry && Date.now() - entry.at < MAX_AGE_MS ? entry.urls : null;
};
export const setSitemapCache = (key: string, urls: SitemapUrl[]) => { cache.set(key, { at: Date.now(), urls }); };
export const invalidateSitemapCache = () => { cache.clear(); };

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

