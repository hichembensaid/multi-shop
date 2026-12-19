import { Category } from '../models/category';
import { BlogArticle, BlogBlock } from '../models/blog';
import { Product } from '../models/product';
import {
  StrapiBlockNode,
  StrapiBlog,
  StrapiCategory,
  StrapiPageEntry,
  StrapiProduct,
  StrapiSetting,
} from './strapi.types';

export interface PageSection {
  id: string;
  type: string;
  data: Record<string, unknown>;
}

export interface StaticPage {
  slug: string;
  title: string;
  content: StrapiBlockNode[];
  sections: PageSection[];
  metaTitle?: string;
  metaDescription?: string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  footerText?: string;
  logo: string;
  favicon: string;
  email: string;
  phone: string;
  phoneSecondary: string;
  whatsapp: string;
  address: string;
  openingHours: string;
  mapUrl: string;
  mapEmbedUrl: string;
  socials: { label: string; url: string }[];
  currency: string;
  shippingInfo: string;
  copyright: string;
  /** URL publique définie dans l'admin (sans slash final) ; vide = origine du serveur. */
  siteUrl?: string;
  metaTitle: string;
  metaDescription: string;
  blogEnabled: boolean;
  catalogEnabled: boolean;
  reservationEnabled: boolean;
}

/** Les médias Strapi sont des chemins (`/uploads/...`) : on n'accepte que chemin relatif ou http(s). */
export function mediaUrl(path: string | null | undefined, origin = ''): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  if (!path.startsWith('/') || path.startsWith('//')) return '';
  return `${origin}${path}`;
}

/** Ne garde que les liens http(s) (évite `javascript:` venant du contenu). */
export function safeUrl(url: string | null | undefined): string {
  return url && /^https?:\/\//i.test(url) ? url : '';
}

export function formatPrice(cents: number | null | undefined, currency = 'DT'): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
  return `${Number((cents / 100).toFixed(2))} ${currency}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Classes CSS issues de Strapi : caractères de classe uniquement. */
const cssClass = (value: string | null | undefined): string | undefined => (value && /^[\w -]{1,80}$/.test(value) ? value : undefined);

/** Format attendu par le composant Countdown : `YYYY/MM/DD HH:mm:ss`. */
function countdown(iso: string | null | undefined, now: number): string | undefined {
  const end = iso ? new Date(iso) : null;
  if (!end || Number.isNaN(end.getTime()) || end.getTime() <= now) return undefined;
  return `${end.getFullYear()}/${pad(end.getMonth() + 1)}/${pad(end.getDate())} ${pad(end.getHours())}:${pad(end.getMinutes())}:${pad(end.getSeconds())}`;
}

export function mapProduct(product: StrapiProduct, origin = '', currency = 'DT', now = Date.now()): Product {
  const categories = product.categories ?? [];
  const child = categories.find((c) => c.parent) ?? undefined;
  const root = child?.parent ?? categories[0];
  const discount = product.discountPercent ?? 0;
  const badge = product.promotion?.badge || (discount > 0 ? `-${discount}%` : undefined);
  const badgeClass = badge ? cssClass(product.promotion?.badgeClass) ?? 'badge rounded-pill badge-danger' : undefined;
  const rating = product.rating;
  const sold = product.stock?.soldPercent;
  return {
    id: product.slug,
    title: product.title,
    image: mediaUrl(product.image ?? product.images?.[0], origin),
    price: formatPrice(product.priceCents, currency),
    originalPrice: typeof product.priceCents === 'number' && typeof product.originalPriceCents === 'number'
      && product.originalPriceCents > product.priceCents
      ? formatPrice(product.originalPriceCents, currency) : '',
    badge,
    badgeClass,
    countdown: discount > 0 ? countdown(product.discountEndDate, now) : undefined,
    stars: rating?.stars ?? undefined,
    rating: rating?.average != null ? String(rating.average) : undefined,
    reviews: rating?.count != null ? String(rating.count) : undefined,
    sold: typeof sold === 'number' ? `${sold}% vendus` : undefined,
    progress: typeof sold === 'number' ? sold : undefined,
    progressClass: typeof sold === 'number' ? cssClass(product.stock?.progressClass) : undefined,
    category: root?.slug,
    subcategory: child?.slug,
  };
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inlineHtml(node: StrapiBlockNode): string {
  if (node.type === 'link') {
    const href = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(node.url ?? '') ? node.url : undefined;
    const inner = (node.children ?? []).map(inlineHtml).join('');
    return href ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner;
  }
  if (node.type !== 'text') return (node.children ?? []).map(inlineHtml).join('');
  let html = escapeHtml(node.text ?? '').replace(/\n/g, '<br>');
  if (node.code) html = `<code>${html}</code>`;
  if (node.bold) html = `<strong>${html}</strong>`;
  if (node.italic) html = `<em>${html}</em>`;
  if (node.underline) html = `<u>${html}</u>`;
  if (node.strikethrough) html = `<s>${html}</s>`;
  return html;
}

function blockHtml(node: StrapiBlockNode): string {
  const inner = (node.children ?? []).map(inlineHtml).join('');
  switch (node.type) {
    case 'heading': { const level = Math.min(6, Math.max(1, node.level ?? 2)); return `<h${level}>${inner}</h${level}>`; }
    case 'quote': return `<blockquote>${inner}</blockquote>`;
    case 'code': return `<pre><code>${inner}</code></pre>`;
    case 'list': {
      const tag = node.format === 'ordered' ? 'ol' : 'ul';
      return `<${tag}>${(node.children ?? []).map((item) => `<li>${(item.children ?? []).map(inlineHtml).join('')}</li>`).join('')}</${tag}>`;
    }
    case 'paragraph': return inner.trim() ? `<p>${inner}</p>` : '';
    default: return '';
  }
}

/** Description Strapi (blocs, ou ancienne chaîne HTML) → HTML sûr pour `visiblePageHtml`. */
export function descriptionHtml(value: string | StrapiBlockNode[] | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.map(blockHtml).join('');
}

/** Reconstruit l'arbre catégorie → sous-catégories à partir de la liste à plat de Strapi. */
export function mapCategories(entries: StrapiCategory[]): Category[] {
  const active = entries.filter((c) => c.isActive !== false);
  const bySort = (a: StrapiCategory, b: StrapiCategory) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  return active
    .filter((c) => !c.parent)
    .sort(bySort)
    .map((root) => ({
      slug: root.slug,
      label: root.name,
      icon: root.icon || 'ti-layout-grid',
      description: descriptionHtml(root.description),
      subs: active
        .filter((c) => c.parent?.documentId === root.documentId)
        .sort(bySort)
        .map((c) => ({ slug: c.slug, label: c.name, description: descriptionHtml(c.description) })),
    }));
}

const text = (node: StrapiBlockNode): string =>
  node.type === 'text' ? (node.text ?? '') : (node.children ?? []).map(text).join('');

/** Blocs Strapi → blocs d'affichage (texte brut uniquement, échappé par Angular). */
export function mapBlocks(nodes: StrapiBlockNode[] | null | undefined): BlogBlock[] {
  const blocks: BlogBlock[] = [];
  for (const node of nodes ?? []) {
    const value = text(node).trim();
    if (node.type === 'heading' && value) blocks.push({ type: 'heading', text: value });
    else if (node.type === 'quote' && value) blocks.push({ type: 'quote', text: value });
    else if (node.type === 'list') {
      const items = (node.children ?? []).map((item) => text(item).trim()).filter(Boolean);
      if (items.length) blocks.push({ type: 'list', items });
    } else if (node.type === 'paragraph' && value) blocks.push({ type: 'paragraph', text: value });
  }
  return blocks;
}

export function mapBlog(entry: StrapiBlog, origin = ''): BlogArticle & { slug: string } {
  const published = entry.publishedDate ?? '';
  const date = published ? new Date(published) : null;
  return {
    slug: entry.slug,
    category: entry.category?.name ?? '',
    title: entry.title,
    excerpt: entry.excerpt ?? '',
    author: entry.authorName ?? '',
    publishedIso: date && !Number.isNaN(date.getTime()) ? date.toISOString() : '',
    publishedLabel: date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
    minutes: entry.readingTime ?? 0,
    image: mediaUrl(entry.image, origin),
    content: mapBlocks(entry.content),
    tags: entry.tags ?? [],
  };
}

export function mapPage(entry: StrapiPageEntry): StaticPage {
  const sections = (Array.isArray(entry.sections) ? entry.sections : []).filter((section): section is PageSection =>
    !!section && typeof section === 'object' && typeof section.id === 'string' && typeof section.type === 'string'
    && !!section.data && typeof section.data === 'object');
  return {
    slug: entry.slug, title: entry.title, content: entry.content ?? [], sections,
    metaTitle: entry.metaTitle ?? undefined, metaDescription: entry.metaDescription ?? undefined,
  };
}

export function mapSettings(entry: StrapiSetting, origin = ''): SiteSettings {
  const address = [entry.addressLine, [entry.postalCode, entry.city].filter(Boolean).join(' '), entry.country].filter(Boolean).join(', ');
  const coordinates = [entry.latitude, entry.longitude];
  const coordinateUrl = coordinates.every(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)))
    && Math.abs(Number(entry.latitude)) <= 90 && Math.abs(Number(entry.longitude)) <= 180
    ? `https://maps.google.com/?q=${Number(entry.latitude)},${Number(entry.longitude)}` : '';
  const socials = [
    { label: 'Facebook', url: safeUrl(entry.facebookUrl) },
    { label: 'Instagram', url: safeUrl(entry.instagramUrl) },
    { label: 'TikTok', url: safeUrl(entry.tiktokUrl) },
    { label: 'YouTube', url: safeUrl(entry.youtubeUrl) },
  ].filter((s) => s.url);
  return {
    siteName: entry.siteName ?? '',
    tagline: entry.tagline ?? '',
    footerText: entry.footerText?.trim() ?? '',
    logo: mediaUrl(entry.logo, origin),
    favicon: mediaUrl(entry.favicon, origin),
    email: entry.email ?? '',
    phone: entry.phone ?? '',
    phoneSecondary: entry.phoneSecondary ?? '',
    whatsapp: entry.whatsapp ?? '',
    address,
    openingHours: entry.openingHours ?? '',
    mapUrl: safeUrl(entry.mapUrl) || (!entry.mapUrl ? coordinateUrl : ''),
    mapEmbedUrl: safeUrl(entry.mapEmbedUrl),
    socials,
    currency: entry.currency || 'DT',
    shippingInfo: entry.shippingInfo ?? '',
    copyright: entry.copyright ?? '',
    siteUrl: safeUrl(entry.siteUrl).replace(/\/+$/, ''),
    metaTitle: entry.metaTitle ?? '',
    metaDescription: entry.metaDescription ?? '',
    blogEnabled: entry.moduleBlog !== false,
    catalogEnabled: entry.moduleCatalog !== false,
    reservationEnabled: entry.moduleReservation === true,
  };
}
