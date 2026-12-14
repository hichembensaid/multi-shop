import { BlogEntry } from './data/blog.api';
import { StorefrontContent } from './data/storefront.api';

type Absolute = (url: string) => string;
type Crumb = { label: string; link?: string };

export type JsonLd = Record<string, unknown>;

/** Code ISO 4217 attendu par schema.org (« DT » → « TND »). */
export function isoCurrency(currency: string | undefined): string {
  const value = (currency ?? '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(value) ? value : 'TND';
}

function plainText(html: string, max = 5000): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function breadcrumbJsonLd(crumbs: Crumb[], currentUrl: string, absolute: Absolute): JsonLd | null {
  if (crumbs.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.label,
      item: absolute(crumb.link || currentUrl),
    })),
  };
}

export function articleJsonLd(
  article: BlogEntry,
  site: { name?: string; logo?: string },
  url: string,
  absolute: Absolute,
): JsonLd {
  const image = absolute(article.image);
  const logo = absolute(site.logo ?? '');
  const description = article.excerpt || plainText(article.content.map(block =>
    block.type === 'list' ? block.items.join(' ') : block.text).join(' '), 200);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title.slice(0, 110),
    ...(description ? { description } : {}),
    ...(image ? { image: [image] } : {}),
    ...(article.publishedIso ? { datePublished: article.publishedIso, dateModified: article.publishedIso } : {}),
    ...(article.author ? { author: { '@type': 'Person', name: article.author } } : {}),
    ...(site.name ? {
      publisher: { '@type': 'Organization', name: site.name, ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) },
    } : {}),
    ...(article.category ? { articleSection: article.category } : {}),
    ...(article.tags.length ? { keywords: article.tags.join(', ') } : {}),
    inLanguage: 'fr',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
  };
}

export function productJsonLd(
  content: Extract<StorefrontContent, { kind: 'product' }>,
  currency: string | undefined,
  url: string,
  absolute: Absolute,
): JsonLd {
  const { product, parent } = content;
  const images = product.gallery.map(absolute).filter(Boolean);
  const cents = product.priceCents;
  const availability = product.stockStatus === 'pre_order'
    ? 'https://schema.org/PreOrder'
    : product.available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
  const description = plainText(product.description) || product.metaDescription || undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    sku: product.id,
    url,
    ...(images.length ? { image: images } : {}),
    ...(description ? { description } : {}),
    category: product.categoryLabel || parent.name,
    // Une offre n'est publiée que si le prix est connu (évite les prix à 0 dans les résultats enrichis).
    ...(typeof cents === 'number' && cents > 0 ? {
      offers: {
        '@type': 'Offer',
        url,
        price: (cents / 100).toFixed(2),
        priceCurrency: isoCurrency(currency),
        availability,
        itemCondition: 'https://schema.org/NewCondition',
      },
    } : {}),
  };
}

