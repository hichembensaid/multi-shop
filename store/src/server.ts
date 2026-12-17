import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express from 'express';
import compression from 'compression';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(compression());
/** Hôtes autorisés (anti-SSRF). Production : SSR_ALLOWED_HOSTS="monsite.com,www.monsite.com". */
const allowedHosts = (process.env['SSR_ALLOWED_HOSTS'] ?? 'localhost,127.0.0.1')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);
const angularApp = new AngularNodeAppEngine({ allowedHosts });

/** robots.txt, sitemap.xml et llms.txt sont gérés depuis l'admin et générés par Strapi. */
const apiOrigin = (process.env['API_ORIGIN'] || 'http://localhost:1337').replace(/\/+$/, '');
const siteUrl = process.env['SITE_URL']?.replace(/\/+$/, '');
const seoFiles: Record<string, string> = {
  '/robots.txt': 'robots.txt',
  '/sitemap.xml': 'sitemap.xml',
  '/llms.txt': 'llms.txt',
};
app.get(Object.keys(seoFiles), async (req, res) => {
  try {
    // Sans SITE_URL (dev), on reprend l'adresse utilisée par le visiteur (ex. http://localhost:4200).
    const origin = siteUrl || `${req.protocol}://${req.get('host')}`;
    const upstream = await fetch(`${apiOrigin}/api/seo/${seoFiles[req.path]}?origin=${encodeURIComponent(origin)}`, {
      headers: { 'x-forwarded-host': req.get('host') ?? '', 'x-internal-key': process.env['INTERNAL_API_KEY'] ?? '' },
    });
    if (!upstream.ok) {
      res.status(upstream.status === 404 ? 404 : 502).type('text/plain').send('Indisponible');
      return;
    }
    res
      .status(200)
      .type(upstream.headers.get('content-type') ?? 'text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=300')
      .send(await upstream.text());
  } catch {
    res.status(502).type('text/plain').send('Indisponible');
  }
});

/** Réglages de la boutique de l'hôte courant (nom, logo…), lus depuis Strapi. */
async function shopSettings(host: string): Promise<{ siteName?: string; tagline?: string; metaDescription?: string; favicon?: string; logo?: string } | null> {
  try {
    const upstream = await fetch(`${apiOrigin}/api/setting`, {
      headers: { 'x-forwarded-host': host, 'x-internal-key': process.env['INTERNAL_API_KEY'] ?? '' },
    });
    if (!upstream.ok) return null;
    const body = (await upstream.json()) as { data?: Record<string, string> };
    return body.data ?? null;
  } catch {
    return null;
  }
}

/** Manifeste PWA propre à chaque boutique (nom issu des paramètres Strapi). */
app.get(['/site.webmanifest', '/assets/img/icons/site.webmanifest'], async (req, res) => {
  const settings = await shopSettings(req.get('host') ?? '');
  const name = settings?.siteName || 'Boutique';
  const icon = (size: number) => ({ src: `/assets/img/icons/web-app-manifest-${size}x${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'maskable' });
  res
    .status(200)
    .type('application/manifest+json; charset=utf-8')
    .set('Cache-Control', 'public, max-age=300')
    .send({ name, short_name: name, icons: [icon(192), icon(512)], theme_color: '#ffffff', background_color: '#ffffff', display: 'standalone' });
});

/** Catalogue de ressources pour agents IA (découverte ARD / AI Catalog). */
app.get(['/.well-known/ai-catalog.json', '/ai-catalog.json'], async (req, res) => {
  const origin = siteUrl || `${req.protocol}://${req.get('host')}`;
  const settings = await shopSettings(req.get('host') ?? '');
  const name = settings?.siteName || 'la boutique';
  const publisher = (settings?.siteName || req.hostname).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shop';
  res
    .status(200)
    .type('application/json; charset=utf-8')
    .set('Cache-Control', 'public, max-age=300')
    .send({
      specVersion: '1.0',
      host: { displayName: name, identifier: `urn:air:${publisher}:site:host`, documentationUrl: origin },
      entries: [
        {
          identifier: `urn:air:${publisher}:site:llms-txt`,
          displayName: 'llms.txt',
          description: 'Description du site et des ressources principales pour les modèles de langage',
          version: '1.0',
          type: 'text/plain',
          url: `${origin}/llms.txt`,
          representativeQueries: [
            `Que vend ${name} ?`,
            `Quelles catégories sont proposées par ${name} ?`,
            `Comment contacter la boutique ${name} ?`,
          ],
        },
        {
          identifier: `urn:air:${publisher}:site:sitemap`,
          displayName: 'Sitemap',
          description: 'Plan du site : produits, catégories, articles de blog et pages d\'information',
          version: '1.0',
          type: 'application/xml',
          url: `${origin}/sitemap.xml`,
          representativeQueries: [
            `Liste des pages et produits du site ${name}`,
            'Où trouver les catégories du site ?',
            'Quelles sont les URL des produits disponibles ?',
          ],
        },
      ],
    });
});

/** Vérification Google Search Console : le contenu du fichier est dérivé de son nom. */
app.get(/^\/(google[a-z0-9]+\.html)$/i, (req, res) => {
  res
    .status(200)
    .type('text/html; charset=utf-8')
    .set('Cache-Control', 'public, max-age=300')
    .send(`google-site-verification: ${req.params[0]}`);
});

/**
 * Anciennes URLs PrestaShop → nouvelles URLs, en 301 (Angular SSR répondrait en 302).
 *   /48-salons-massif                      → /boutique/salons-massif
 *   /chambres-d-enfant/401-garde-robe.html → /boutique/chambres-d-enfant/garde-robe
 */
app.get(/^\/(?!boutique\/|api\/|assets\/)([^/?]+)(?:\/([^/?]+))?\/?$/, (req, res, next) => {
  const [first, second] = [req.params[0], req.params[1]] as [string, string | undefined];
  const html = (value: string) => /\.html$/i.test(value);
  const legacyCategory = !second && /^\d+-[a-z0-9-]+$/i.test(first);
  const legacyProduct = !!second && html(second) && /^\d+-[a-z0-9-]+\.html$/i.test(second);
  if (!legacyCategory && !legacyProduct) return next();
  const path = legacyCategory
    ? first.replace(/^\d+-/, '')
    : `${first}/${second!.replace(/\.html$/i, '').replace(/^\d+-/, '')}`;
  const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  res.redirect(301, `/boutique/${path}${query}`);
});

/** Fichiers statiques du build navigateur (cache long : les noms sont hachés). */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/** Toutes les autres requêtes sont rendues par Angular. */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error?: Error) => {
    if (error) throw error;
    console.log(`Serveur SSR Angular sur http://localhost:${port}`);
  });
}

/** Handler utilisé par la CLI (dev-server) et les fonctions serverless. */
export const reqHandler = createNodeRequestHandler(app);
