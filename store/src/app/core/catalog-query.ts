import { Category } from './models/category';
import { Product } from './models/product';

export const PER_PAGE = 12;

export type SortKey = '' | 'price-asc' | 'price-desc';

export interface CatalogQuery {
  cat: string;
  sub: string[];
  min: number | null;
  max: number | null;
  rating: 0 | 4 | 5;
  q: string;
  sort: SortKey;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? '';
const list = (value: string | string[] | undefined): string[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

function amount(value: string): number | null {
  const parsed = Number(value);
  return value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Prix en dinars à partir des libellés statiques ("74 DT", "14 .7", "7.99 DT"). */
export function priceValue(price: string): number {
  return Number.parseFloat(price.replace(/DT/gi, '').replace(/\s/g, '')) || 0;
}

/** Normalise les paramètres d'URL (valeurs inconnues ignorées, comme côté PHP). */
export function parseQuery(params: Params, categories: Category[]): CatalogQuery {
  let category = categories.find((c) => c.slug === first(params['cat']));
  const requestedSubs = list(params['sub']);
  if (!category && requestedSubs.length) {
    category = categories.find((c) => c.subs.some((s) => s.slug === requestedSubs[0]));
  }
  const subs = category ? category.subs.filter((s) => requestedSubs.includes(s.slug)).map((s) => s.slug) : [];
  const sort = first(params['sort']);
  const page = Math.floor(Number(first(params['page'])));

  return {
    cat: category?.slug ?? '',
    sub: subs,
    min: amount(first(params['min'])),
    max: amount(first(params['max'])),
    rating: 0,
    q: first(params['q']).trim().slice(0, 100),
    sort: sort === 'price-asc' || sort === 'price-desc' ? sort : 'price-asc',
    page: page >= 1 ? page : 1,
  };
}

/** Paramètres d'URL propres : les valeurs par défaut sont omises. */
export function toParams(query: Partial<CatalogQuery>): Record<string, string | string[] | null> {
  return {
    cat: query.cat || null,
    sub: query.sub?.length ? query.sub : null,
    min: query.min ?? null,
    max: query.max ?? null,
    rating: null,
    q: query.q || null,
    sort: query.sort && query.sort !== 'price-asc' ? query.sort : null,
    page: query.page && query.page > 1 ? String(query.page) : null,
  } as Record<string, string | string[] | null>;
}

export function activeFilterCount(query: CatalogQuery): number {
  return (query.cat ? 1 : 0) + query.sub.length + (query.min !== null || query.max !== null ? 1 : 0);
}

export function filterProducts(products: Product[], query: CatalogQuery): Product[] {
  const needle = query.q.toLowerCase();
  const result = products.filter((product) => {
    const price = priceValue(product.price);
    return (
      (!needle || product.title.toLowerCase().includes(needle)) &&
      (!query.cat || product.category === query.cat) &&
      (!query.sub.length || query.sub.includes(product.subcategory ?? '')) &&
      (query.min === null || price >= query.min) &&
      (query.max === null || price <= query.max)
    );
  });

  switch (query.sort) {
    case 'price-asc':
      return result.sort((a, b) => priceValue(a.price) - priceValue(b.price));
    case 'price-desc':
      return result.sort((a, b) => priceValue(b.price) - priceValue(a.price));
    default:
      return result;
  }
}

/** Numéros affichés : tout si ≤ 7 pages, sinon 1 … p-1 p p+1 … dernière (null = « … »). */
export function pageNumbers(current: number, last: number): (number | null)[] {
  if (last <= 7) {
    return Array.from({ length: last }, (_, i) => i + 1);
  }
  const pages = new Set([1, current - 1, current, current + 1, last].filter((p) => p >= 1 && p <= last));
  const result: (number | null)[] = [];
  let previous = 0;
  for (const page of [...pages].sort((a, b) => a - b)) {
    if (page - previous > 1) {
      result.push(null);
    }
    result.push(page);
    previous = page;
  }
  return result;
}
