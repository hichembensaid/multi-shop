import { HttpParams } from '@angular/common/http';

export const MAX_PAGE_SIZE = 100;

export interface StrapiQuery {
  page?: number;
  pageSize?: number;
  /** Ex. `['publishedDate:desc']`. */
  sort?: string[];
  /** Recherche plein texte (`_q`). */
  search?: string;
  /** Paramètres propres à l'API du projet (ex. `categoryDocumentId`, `isFeatured`). */
  extra?: Record<string, string | number | boolean | undefined>;
}

/** Construit les paramètres via HttpParams (encodage automatique, aucune concaténation). */
export function buildParams(query: StrapiQuery = {}): HttpParams {
  let params = new HttpParams();
  if (query.page !== undefined) params = params.set('pagination[page]', String(Math.max(1, Math.floor(query.page))));
  if (query.pageSize !== undefined) {
    params = params.set('pagination[pageSize]', String(Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(query.pageSize)))));
  }
  (query.sort ?? []).forEach((value, index) => (params = params.set(`sort[${index}]`, value)));
  const search = query.search?.trim();
  if (search) params = params.set('_q', search.slice(0, 100));
  for (const [key, value] of Object.entries(query.extra ?? {})) {
    if (value !== undefined && value !== '') params = params.set(key, String(value));
  }
  return params;
}
