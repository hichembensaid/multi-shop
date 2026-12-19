import type { Entry, ResourceKey } from '../api';
import { imageUrls, type FieldValue } from './formFields';
import { categoryParentId, relationDocumentIds } from './resourceUtils';
import { blocksToText, htmlToBlocks, looksLikeHtml, textToBlocks } from './blogContent';
import { newSectionId, parseSections } from './pageBuilder/types';

function descriptionToJson(description: unknown) {
  return JSON.stringify(Array.isArray(description) ? description
    : typeof description === 'string'
      ? (looksLikeHtml(description) ? htmlToBlocks(description) : textToBlocks(description)) : []);
}

export function initialFormValues(resource: ResourceKey, entry?: Entry): Record<string, FieldValue> {
  const data: Partial<Entry> = entry ?? {};
  const value = (key: string) => data[key] == null ? '' : String(data[key]);

  if (resource === 'products') return {
    title: value('title'), slug: value('slug'), externalId: value('externalId'),
    price: centsToEuros(data.priceCents), originalPrice: centsToEuros(data.originalPriceCents),
    discount: String(data.discountPercent ?? 0), discountEndDate: toDatetimeLocal(data.discountEndDate),
    stockStatus: value('stockStatus') || 'in_stock', stockQuantity: value('stockQuantity'),
    isActive: data.isActive !== false, image: value('image'),
    images: Array.isArray(data.images) ? data.images.join('\n') : '',
    tags: Array.isArray(data.tags) ? data.tags.join(', ') : '',
    description: descriptionToJson(data.description),
    metaTitle: value('metaTitle'), metaDescription: value('metaDescription'),
  };

  if (resource === 'blogs') return {
    title: value('title'), slug: value('slug'), externalId: value('externalId'),
    category: relationDocumentIds(data.category)[0] ?? '', authorName: value('authorName'),
    publishedDate: toDatetimeLocal(data.publishedDate), readingTime: value('readingTime'),
    isFeatured: data.isFeatured === true, tags: Array.isArray(data.tags) ? data.tags.join(', ') : '',
    excerpt: value('excerpt'), content: blocksToText(data.content), contentInitial: blocksToText(data.content),
    image: value('image'), images: Array.isArray(data.images) ? data.images.join('\n') : '',
    metaTitle: value('metaTitle'), metaDescription: value('metaDescription'),
  };

  if (resource === 'pages') {
    const stored = parseSections(data.sections);
    const content = Array.isArray(data.content) ? data.content : [];
    // Une page ancienne (contenu seul) est convertie en un bloc texte enrichi à sa première édition.
    const sections = stored.length || !content.length
      ? stored
      : [{ id: newSectionId(), type: 'richtext', data: { content } }];
    return {
      title: value('title'), slug: value('slug'),
      sections: JSON.stringify(sections), sectionsInitial: JSON.stringify(stored),
      isActive: data.isActive !== false,
      metaTitle: value('metaTitle'), metaDescription: value('metaDescription'),
    };
  }

  if (resource === 'blog-categories') return {
    name: value('name'), slug: value('slug'), externalId: value('externalId'),
    sortOrder: value('sortOrder') || '0', image: value('image'), description: value('description'),
    isActive: data.isActive !== false, metaTitle: value('metaTitle'), metaDescription: value('metaDescription'),
  };

  if (resource === 'categories') return {
    name: value('name'), slug: value('slug'),
    parent: categoryParentId(data), externalId: value('externalId'), sortOrder: value('sortOrder') || '0',
    image: value('image'), icon: value('icon'), description: descriptionToJson(data.description), isActive: data.isActive !== false,
    metaTitle: value('metaTitle'), metaDescription: value('metaDescription'),
  };

  return {
    externalId: value('externalId'), orderStatus: value('orderStatus') || 'pending',
    fiscalId: value('fiscalId'), cin: value('cin'),
    paymentMethod: value('paymentMethod'), subtotal: centsToEuros(data.subtotalCents),
    total: centsToEuros(data.totalCents), customer: jsonText(data.customer, {}),
    shipping: jsonText(data.shipping, {}), items: jsonText(data.items, []),
  };
}

function toDatetimeLocal(value: unknown) {
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const parseAmount = (value: FieldValue | undefined) => {
  const raw = String(value ?? '').trim().replace(',', '.');
  const amount = raw === '' ? null : Number(raw);
  return amount !== null && Number.isFinite(amount) && amount >= 0 ? amount : null;
};
const formatAmount = (amount: number) => (Math.round(amount * 100) / 100).toFixed(2);

// Une remise n'est active que si sa date de fin est dans le futur.
export function hasActiveDiscountEnd(value: FieldValue | undefined) {
  const raw = String(value ?? '').trim();
  const end = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(end) && end > Date.now();
}

// Règle de tarification de l'admin : prix affiché = prix initial × (100 − remise) / 100 tant que la remise est
// active (date de fin à venir), sinon prix affiché = prix initial. Modifier le prix affiché recalcule la remise.
export function applyPricing(values: Record<string, FieldValue>, changed: 'price' | 'originalPrice' | 'discount' | 'discountEndDate') {
  const next = { ...values };
  const original = parseAmount(values.originalPrice);
  const price = parseAmount(values.price);
  const active = hasActiveDiscountEnd(values.discountEndDate);

  if (changed !== 'price') {
    const typed = String(values.discount ?? '').trim();
    const discount = Math.min(100, Math.max(0, Math.round(Number(typed) || 0)));
    if (changed === 'discount' && typed !== '' && String(discount) !== typed) next.discount = String(discount);
    if (original !== null) next.price = formatAmount(original * (100 - (active ? discount : 0)) / 100);
  } else if (price !== null) {
    if (original === null || price >= original) {
      next.originalPrice = formatAmount(price);
      next.discount = '0';
    } else {
      next.discount = String(Math.round((1 - price / original) * 100));
    }
  }
  return next;
}

function centsToEuros(cents: unknown) {
  return typeof cents === 'number' ? (cents / 100).toFixed(2) : '';
}

function jsonText(value: unknown, fallback: unknown) {
  return JSON.stringify(value ?? fallback, null, 2);
}

export function formData(resource: ResourceKey, values: Record<string, FieldValue>, selectedCategories: string[], relatedProductIds: string[] = []): Record<string, unknown> {
  const optionalString = (name: string) => {
    const value = String(values[name] ?? '').trim();
    return value || null;
  };
  const euros = (name: string) => {
    const raw = String(values[name] ?? '').trim();
    if (!raw) return null;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`Le champ « ${name} » doit être un montant valide.`);
    return Math.round(amount * 100);
  };

  if (resource === 'products') {
    const discountPercent = Math.min(100, Math.max(0, Math.round(Number(values.discount) || 0)));
    if (discountPercent > 0 && !hasActiveDiscountEnd(values.discountEndDate)) {
      throw new Error('Une remise nécessite une date de fin à venir : renseignez-la ou mettez la remise à 0.');
    }
    const discountEnd = String(values.discountEndDate ?? '').trim();
    const quantityRaw = String(values.stockQuantity ?? '').trim();
    const stockQuantity = quantityRaw === '' ? null : Number(quantityRaw);
    if (stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0)) {
      throw new Error('La quantité en stock doit être un nombre entier supérieur ou égal à 0.');
    }
    return {
    title: String(values.title ?? '').trim(),
    slug: optionalString('slug'), externalId: optionalString('externalId'),
    description: JSON.parse(String(values.description || '[]')), metaTitle: optionalString('metaTitle'),
    metaDescription: optionalString('metaDescription'), image: optionalString('image'),
    images: imageUrls(values.images), priceCents: euros('price'),
    originalPriceCents: euros('originalPrice'), stockStatus: values.stockStatus, stockQuantity, isActive: Boolean(values.isActive),
    discountPercent,
    discountEndDate: discountPercent > 0 && discountEnd ? new Date(discountEnd).toISOString() : null,
    tags: String(values.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
    categories: { set: selectedCategories },
    relatedProducts: { set: relatedProductIds },
    };
  }

  if (resource === 'blogs') {
    const publishedDate = String(values.publishedDate ?? '').trim();
    const readingTime = String(values.readingTime ?? '').trim();
    const minutes = readingTime ? Number(readingTime) : null;
    if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0)) throw new Error('Le temps de lecture doit être un nombre de minutes valide.');
    const content = String(values.content ?? '');
    return {
      title: String(values.title ?? '').trim(), slug: optionalString('slug'), externalId: optionalString('externalId'),
      category: optionalString('category'), authorName: optionalString('authorName'),
      excerpt: optionalString('excerpt'), metaTitle: optionalString('metaTitle'),
      metaDescription: optionalString('metaDescription'), image: optionalString('image'),
      images: imageUrls(values.images),
      tags: String(values.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
      publishedDate: publishedDate ? new Date(publishedDate).toISOString() : null,
      readingTime: minutes === null ? null : Math.round(minutes),
      isFeatured: Boolean(values.isFeatured),
      ...(content !== values.contentInitial ? { content: content.trim() ? textToBlocks(content) : null } : {}),
    };
  }

  if (resource === 'pages') return {
    title: String(values.title ?? '').trim(), slug: optionalString('slug'),
    ...(String(values.sections ?? '') !== values.sectionsInitial
      ? { sections: JSON.parse(String(values.sections ?? '[]')) } : {}),
    isActive: Boolean(values.isActive), metaTitle: optionalString('metaTitle'), metaDescription: optionalString('metaDescription'),
  };

  if (resource === 'blog-categories') return {
    name: String(values.name ?? '').trim(), slug: optionalString('slug'), externalId: optionalString('externalId'),
    description: optionalString('description'), metaTitle: optionalString('metaTitle'),
    metaDescription: optionalString('metaDescription'), image: optionalString('image'),
    sortOrder: Number(values.sortOrder || 0), isActive: Boolean(values.isActive),
  };

  if (resource === 'categories') return {
    name: String(values.name ?? '').trim(),
    parent: optionalString('parent'), slug: optionalString('slug'), externalId: optionalString('externalId'),
    description: JSON.parse(String(values.description || '[]')), metaTitle: optionalString('metaTitle'),
    metaDescription: optionalString('metaDescription'), image: optionalString('image'), icon: optionalString('icon'),
    sortOrder: Number(values.sortOrder || 0), isActive: Boolean(values.isActive),
  };

  const fiscalId = optionalString('fiscalId');
  const cin = optionalString('cin');
  if (fiscalId && fiscalId.length > 30) throw new Error('Le matricule fiscal ne doit pas dépasser 30 caractères.');
  if (cin && !/^[0-9]{8}$/.test(cin)) throw new Error('La CIN doit contenir exactement 8 chiffres.');
  return { orderStatus: values.orderStatus, fiscalId, cin };
}
