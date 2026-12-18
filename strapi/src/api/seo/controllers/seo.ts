import type { Core } from '@strapi/strapi';
import { getSitemapCache, setSitemapCache, type SitemapUrl } from '../../../utils/sitemap-cache';
import { getDefaultShop, resolveShop, shopFilter } from '../../../utils/shop-context';

type Entry = Record<string, any>;

// Adresse par défaut écrite dans les fichiers pré-remplis : remplacée par l'origine réelle à l'envoi.
const PLACEHOLDER_ORIGIN = 'http://localhost:4000';

// Slugs servis par le front Angular comme pages de contenu : tout slug simple qui ne masque pas une route de l'application.
const RESERVED_SLUGS = ['boutique', 'blog', 'reservation', 'contact', 'panier', 'favoris', 'commande', 'commande-confirmee', 'promotions', 'recherche', 'hors-ligne'];
const isContentSlug = (slug: unknown): slug is string => typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && !RESERVED_SLUGS.includes(slug);

const DEFAULT_ROBOTS = `User-agent: *
Allow: /
Disallow: /panier
Disallow: /commande
Disallow: /commande-confirmee
Disallow: /favoris
Disallow: /hors-ligne
Disallow: /recherche
`;

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function cleanOrigin(value: unknown, configured?: unknown): string {
  const valid = (input: unknown) => {
    const raw = typeof input === 'string' ? input.trim().replace(/\/+$/, '') : '';
    return /^https?:\/\/[^\s/?#]+$/i.test(raw) ? raw : '';
  };
  const isLocal = (input: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(input);
  // Priorité : URL définie dans les paramètres de l'admin, puis paramètre ?origin, puis SITE_URL.
  // Une adresse locale (ex. importée depuis le dev) n'est retenue qu'en dernier recours.
  const candidates = [valid(configured), valid(value), valid(process.env.SITE_URL)].filter(Boolean);
  return candidates.find((candidate) => !isLocal(candidate)) || candidates[0] || 'http://localhost:4000';
}

function normalizePath(value: string) {
  const path = value.trim();
  if (!path) return '';
  return path.startsWith('/') ? path : `/${path}`;
}

function iso(value: unknown) {
  const date = typeof value === 'string' || value instanceof Date ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined;
}

async function currentShop(strapi: Core.Strapi, ctx: any) {
  return (await resolveShop(strapi, ctx)) ?? (await getDefaultShop(strapi));
}

async function getSettings(strapi: Core.Strapi, ctx: any): Promise<Entry> {
  const shop = await currentShop(strapi, ctx);
  if (!shop) return {};
  return (await strapi.documents('api::setting.setting' as any).findFirst({ filters: shopFilter(shop) })) ?? {};
}

async function collect(strapi: Core.Strapi, ctx: any): Promise<SitemapUrl[]> {
  const key = (await currentShop(strapi, ctx))?.tenant ?? 'default';
  const cached = getSitemapCache(key);
  if (cached) return cached;
  const settings = await getSettings(strapi, ctx);
  const excluded = new Set(String(settings.sitemapExclude ?? '').split(/\r?\n/).map(normalizePath).filter(Boolean));
  const list = (uid: string, options: Entry): Promise<Entry[]> =>
    strapi.documents(uid as any).findMany({ status: 'published', limit: -1, ...options }) as Promise<Entry[]>;

  const [categories, products, blogs, blogCategories, pages] = await Promise.all([
    list('api::category.category', { filters: { isActive: true }, populate: { parent: true } }),
    list('api::product.product', { filters: { isActive: true }, populate: { categories: { filters: { isActive: true }, populate: { parent: true } } } }),
    list('api::blog.blog', { populate: { category: true } }),
    list('api::blog-category.blog-category', { filters: { isActive: true } }),
    strapi.documents('api::page.page' as any).findMany({ filters: { isActive: true }, limit: -1 }) as Promise<Entry[]>,
  ]);

  const urls: SitemapUrl[] = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/boutique', changefreq: 'daily', priority: '0.9' },
    { path: '/promotions', changefreq: 'daily', priority: '0.7' },
    { path: '/blog', changefreq: 'weekly', priority: '0.6' },
    { path: '/contact', changefreq: 'yearly', priority: '0.4' },
  ];

  for (const category of categories) {
    if (!category.slug) continue;
    const parentSlug = category.parent?.slug;
    urls.push({
      path: parentSlug ? `/boutique/${parentSlug}/${category.slug}` : `/boutique/${category.slug}`,
      lastmod: iso(category.updatedAt), changefreq: 'weekly', priority: parentSlug ? '0.7' : '0.8',
    });
  }

  for (const product of products) {
    if (!product.slug) continue;
    const cats: Entry[] = product.categories ?? [];
    const child = cats.find((category) => category.parent);
    const root = child?.parent ?? cats[0];
    if (!root?.slug) continue;
    urls.push({
      path: child ? `/boutique/${root.slug}/${child.slug}/${product.slug}` : `/boutique/${root.slug}/${product.slug}`,
      lastmod: iso(product.updatedAt), changefreq: 'weekly', priority: '0.8',
    });
  }

  for (const category of blogCategories) {
    if (category.slug) urls.push({ path: `/blog/${category.slug}`, lastmod: iso(category.updatedAt), changefreq: 'weekly', priority: '0.5' });
  }
  for (const blog of blogs) {
    if (blog.slug && blog.category?.slug) {
      urls.push({ path: `/blog/${blog.category.slug}/${blog.slug}`, lastmod: iso(blog.updatedAt), changefreq: 'monthly', priority: '0.6' });
    }
  }

  for (const page of pages) {
    if (isContentSlug(page.slug)) {
      urls.push({ path: `/${page.slug}`, lastmod: iso(page.updatedAt), changefreq: 'yearly', priority: '0.3' });
    }
  }

  const seen = new Set<string>();
  const result = urls.filter((url) => {
    if (excluded.has(url.path) || seen.has(url.path)) return false;
    seen.add(url.path);
    return true;
  });
  setSitemapCache(key, result);
  return result;
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async robots(ctx: any) {
    const settings = await getSettings(strapi, ctx);
    const origin = cleanOrigin(ctx.query.origin, settings.siteUrl);
    let body = (String(settings.robotsTxt ?? '').trim() || DEFAULT_ROBOTS.trim()).split(PLACEHOLDER_ORIGIN).join(origin);
    if (!/^sitemap:/im.test(body)) body += `\n\nSitemap: ${origin}/sitemap.xml`;
    ctx.set('Cache-Control', 'public, max-age=300');
    ctx.type = 'text/plain; charset=utf-8';
    ctx.body = `${body}\n`;
  },

  async llms(ctx: any) {
    const settings = await getSettings(strapi, ctx);
    const origin = cleanOrigin(ctx.query.origin, settings.siteUrl);
    let body = String(settings.llmsTxt ?? '').trim();
    if (!body) {
      const categories = (await strapi.documents('api::category.category' as any).findMany({
        status: 'published', filters: { isActive: true, parent: { id: { $null: true } } }, sort: 'sortOrder:asc', limit: -1,
      })) as Entry[];
      body = [
        `# ${settings.siteName || 'Boutique'}`,
        settings.tagline || settings.metaDescription ? `\n> ${settings.tagline || settings.metaDescription}` : '',
        '\n## Pages principales',
        `- [Boutique](${origin}/boutique): catalogue des produits`,
        `- [Blog](${origin}/blog): articles et conseils`,
        `- [Contact](${origin}/contact): nous écrire`,
        categories.length ? '\n## Catégories' : '',
        ...categories.filter((category) => category.slug).map((category) => `- [${category.name}](${origin}/boutique/${category.slug})`),
      ].filter((line) => line !== '').join('\n');
    }
    ctx.set('Cache-Control', 'public, max-age=300');
    ctx.type = 'text/plain; charset=utf-8';
    ctx.body = `${body.split(PLACEHOLDER_ORIGIN).join(origin)}\n`;
  },

  async sitemap(ctx: any) {
    const origin = cleanOrigin(ctx.query.origin,     (await getSettings(strapi, ctx)).siteUrl);
        const urls = await collect(strapi, ctx);
    const items = urls.map((url) => [
      '  <url>',
      `    <loc>${escapeXml(origin + url.path)}</loc>`,
      url.lastmod ? `    <lastmod>${url.lastmod}</lastmod>` : '',
      `    <changefreq>${url.changefreq}</changefreq>`,
      `    <priority>${url.priority}</priority>`,
      '  </url>',
    ].filter(Boolean).join('\n'));
    ctx.set('Cache-Control', 'public, max-age=300');
    ctx.type = 'application/xml; charset=utf-8';
    ctx.body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</urlset>\n`;
  },

  async urls(ctx: any) {
    ctx.body = { data: await collect(strapi, ctx) };
  },
});

