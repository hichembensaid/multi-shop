import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_CONFIG } from '../api/api-config';
import { mapCategories, mapProduct } from '../api/strapi-mappers';
import { StrapiClient } from '../api/strapi-client';
import { Page, StrapiCategory, StrapiProduct } from '../api/strapi.types';
import { Category } from '../models/category';
import { Product } from '../models/product';

export interface ProductSearch {
  page?: number;
  pageSize?: number;
  search?: string;
  /** documentId Strapi de la catégorie (voir `CatalogApi.categoryId`). */
  categoryDocumentId?: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly client = inject(StrapiClient);
  private readonly origin = inject(API_CONFIG).mediaUrl;

  products(search: ProductSearch = {}): Observable<Page<Product>> {
    return this.client
      .list<StrapiProduct>('products', {
        page: search.page,
        pageSize: search.pageSize ?? 12,
        search: search.search,
        extra: { categoryDocumentId: search.categoryDocumentId },
      })
      .pipe(map((page) => ({ ...page, items: page.items.filter((p) => p.isActive !== false).map((p) => mapProduct(p, this.origin)) })));
  }

  /** `slug` du produit (la route Strapi accepte slug ou id numérique). */
  product(slug: string): Observable<Product> {
    return this.client.one<StrapiProduct>(`products/${slug}`).pipe(map((p) => mapProduct(p, this.origin)));
  }

  categories(): Observable<Category[]> {
    return this.client.one<StrapiCategory[]>('storefront/categories').pipe(map(mapCategories));
  }
}
