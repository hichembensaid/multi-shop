import type { Entry, ResourceKey } from '../api';

export function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function relationDocumentIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(relationDocumentIds);
  if (!value || typeof value !== 'object') return [];
  const relation = value as { documentId?: unknown; id?: unknown; data?: unknown };
  if (relation.documentId != null) return [String(relation.documentId)];
  if (relation.id != null) return [String(relation.id)];
  return relationDocumentIds(relation.data);
}

export function relationRecords(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(relationRecords);
  if (!value || typeof value !== 'object') return [];

  const record = value as Record<string, unknown>;
  if ('data' in record) return relationRecords(record.data);

  const attributes = record.attributes;
  return attributes && typeof attributes === 'object'
    ? [{ ...(attributes as Record<string, unknown>), id: record.id, documentId: record.documentId }]
    : [record];
}

export function recordString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

export function categoryParentId(category: Partial<Entry>) {
  const parent = relationRecords(category.parent)[0];
  if (!parent) return '';
  const id = parent.documentId ?? parent.id;
  return id == null ? '' : String(id);
}

export function getCategoryBranchIds(parentId: string, categories: Entry[]): string {
  const ids = new Set<string>([parentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      const id = String(category.documentId ?? category.id);
      if (!ids.has(id) && ids.has(categoryParentId(category))) {
        ids.add(id);
        changed = true;
      }
    }
  }
  return [...ids].join(',');
}

export function orderedCategories(categories: Entry[]) {
  const ids = new Set(categories.map((category) => String(category.documentId ?? category.id)));
  const childrenByParent = new Map<string, Entry[]>();
  for (const category of categories) {
    const parentId = categoryParentId(category);
    const children = childrenByParent.get(parentId) ?? [];
    children.push(category);
    childrenByParent.set(parentId, children);
  }

  const ordered: { category: Entry; depth: number }[] = [];
  const visited = new Set<string>();
  function append(category: Entry, depth: number) {
    const id = String(category.documentId ?? category.id);
    if (visited.has(id)) return;
    visited.add(id);
    ordered.push({ category, depth });
    for (const child of childrenByParent.get(id) ?? []) append(child, depth + 1);
  }

  for (const category of categories) {
    const parentId = categoryParentId(category);
    if (!ids.has(parentId)) append(category, parentId ? 1 : 0);
  }
  for (const category of categories) append(category, 0);
  return ordered;
}

export function productCategoryNames(value: unknown) {
  const categories = relationRecords(value);
  const parents = new Set<string>();
  const subcategories = new Set<string>();

  for (const category of categories) {
    const name = recordString(category.name);
    if (!name) continue;

    const parent = relationRecords(category.parent)[0];
    const parentName = parent && recordString(parent.name);
    if (parentName) {
      parents.add(parentName);
      subcategories.add(name);
    } else {
      parents.add(name);
    }
  }

  return { categories: [...parents], subcategories: [...subcategories] };
}

export function displayName(entry: Entry, resource: ResourceKey) {
  if (resource === 'products') return entry.title ?? 'Produit sans nom';
  if (resource === 'categories') return entry.name ?? 'Catégorie sans nom';
  if (resource === 'blogs') return entry.title ?? 'Article sans titre';
  if (resource === 'blog-categories') return entry.name ?? 'Catégorie sans nom';
  if (resource === 'pages') return entry.title ?? 'Page sans titre';
  if (resource === 'orders') return String(entry.externalId ?? `Commande ${entry.id}`);
  return String(entry.aboutTitle ?? entry.productId ?? `Détail ${entry.id}`);
}

export function resolveImage(image: string) {
  if (image.startsWith('http://') || image.startsWith('https://')) return image;
  const path = image.startsWith('/') ? image : `/${image}`;
  // Les médias sont servis par l'API Strapi (domaine différent de l'admin en production).
  const apiUrl = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '');
  return path.startsWith('/uploads/') ? `${apiUrl}${path}` : path;
}

export function formatPrice(cents?: number) {
  if (typeof cents !== 'number') return '—';
  const dinars = cents / 100;
  const hasFraction = cents % 100 !== 0;
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(dinars)} DT`;
}

export function formatDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date);
}

export function isOnPromotion(entry: Entry) {
  return typeof entry.priceCents === 'number'
    && typeof entry.originalPriceCents === 'number'
    && entry.priceCents < entry.originalPriceCents;
}

export function compareOrdersNewestFirst(a: Entry, b: Entry) {
  const timestamp = (entry: Entry) => {
    const value = entry.createdAt ?? entry.updatedAt;
    const date = typeof value === 'string' ? new Date(value).getTime() : 0;
    return Number.isNaN(date) ? 0 : date;
  };
  const timeDifference = timestamp(b) - timestamp(a);
  if (timeDifference !== 0) return timeDifference;
  const idOf = (entry: Entry) => typeof entry.documentId === 'string'
    ? entry.documentId
    : String(entry.id ?? '');
  return idOf(b).localeCompare(idOf(a), undefined, { numeric: true });
}

export function stockLabel(value?: string) {
  if (value === 'out_of_stock') return 'Épuisé';
  if (value === 'pre_order') return 'Précommande';
  return value === 'in_stock' ? 'En stock' : 'Non renseigné';
}
