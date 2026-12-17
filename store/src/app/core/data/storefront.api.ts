import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_CONFIG } from '../api/api-config';
import { descriptionHtml, mapProduct, mediaUrl } from '../api/strapi-mappers';
import { StrapiClient } from '../api/strapi-client';
import { StrapiCategory, StrapiPagination, StrapiProduct } from '../api/strapi.types';
import { Product } from '../models/product';
import { productPath } from '../storefront-paths';

export interface CategoryContent {
  kind: 'category';
  parent: StrapiCategory;
  category: StrapiCategory;
  subcategories: StrapiCategory[];
  products: Product[];
  pagination: StrapiPagination;
}

export interface ShopContent {
  kind: 'shop';
  categories: StrapiCategory[];
  subcategories: StrapiCategory[];
  products: Product[];
  pagination: StrapiPagination;
}

export interface ProductDetail extends Product {
  description: string;
  gallery: string[];
  categoryLabel: string;
  stockStatus: StrapiProduct['stockStatus'];
  stockQuantity: number | null;
  related: Product[];
  metaTitle: string;
  metaDescription: string;
}

export interface ProductContent {
  kind: 'product';
  parent: StrapiCategory;
  category: StrapiCategory;
  product: ProductDetail;
}

export type StorefrontContent = CategoryContent | ProductContent | ShopContent;
export type StorefrontResponse =
  | Omit<CategoryContent, 'products'> & { products: StrapiProduct[] }
  | Omit<ProductContent, 'product'> & { product: StrapiProduct };

type ShopResponse = Omit<ShopContent, 'products'> & { products: StrapiProduct[] };

export interface StorefrontQuery {
  promotions?: string;
  cat?: string;
  page?: string;
  q?: string;
  min?: string;
  max?: string;
  rating?: string;
  sort?: string;
  sub?: string | string[];
}

function catalogParams(query: StorefrontQuery) {
  return {
    page: query.page,
    search: query.q,
    min: query.min,
    max: query.max,
    sort: query.sort === 'rating' ? undefined : query.sort || 'price-asc',
    sub: Array.isArray(query.sub) ? query.sub.join(',') : query.sub,
  };
}

const PLACEHOLDER = 'assets/img/core-img/logo_medium.png';

/** Utilise le format généré par Strapi (small_, large_…) pour les images /uploads/product/. */
export function imageVariant(path: string | null | undefined, format: 'small' | 'large'): string | null | undefined {
  return path?.replace(/^(.*\/uploads\/(?:[^/]+\/)?product\/)(?!(?:thumbnail|small|medium|large)_)([^/]+)$/, `$1${format}_$2`);
}

export function mapStorefrontProduct(
  product: StrapiProduct,
  parent: StrapiCategory,
  category: StrapiCategory,
  origin: string,
): Product {
  const child = category.documentId !== parent.documentId
    ? category
    : product.categories?.find((entry) => entry.parent?.documentId === parent.documentId);
  return {
    ...mapProduct(product, origin),
    image: mediaUrl(imageVariant(product.image || product.images?.[0], 'small'), origin) || PLACEHOLDER,
    category: parent.slug,
    subcategory: child?.slug,
    url: productPath(parent.slug, product.slug, child?.slug),
    priceCents: product.priceCents ?? null,
    available: product.stockStatus !== 'out_of_stock'
      && (product.stockStatus === 'pre_order' || product.stockQuantity == null || product.stockQuantity > 0),
  };
}

export function mapCategorizedProduct(product: StrapiProduct, origin: string): Product {
  const child = product.categories?.find((category) => category.parent);
  const root = child?.parent ?? product.categories?.[0];
  if (!root) throw new Error('Un produit public doit appartenir à une catégorie visible.');
  return mapStorefrontProduct(product, root, child ?? root, origin);
}

@Injectable({ providedIn: 'root' })
export class StorefrontApi {
  private readonly client = inject(StrapiClient);
  private readonly origin = inject(API_CONFIG).mediaUrl;

  shop(query: StorefrontQuery = {}): Observable<ShopContent> {
    return this.client.one<ShopResponse>('storefront/catalog', { extra: { ...catalogParams(query), cat: query.cat, promotions: query.promotions } }).pipe(
      map((response) => ({
        ...response,
        products: response.products.map((product) => mapCategorizedProduct(product, this.origin)),
      })),
    );
  }

  resolve(segments: string[], query: StorefrontQuery = {}): Observable<StorefrontContent> {
    return this.client.one<StorefrontResponse>(`storefront/catalog/${segments.join('/')}`, {
      extra: catalogParams(query),
    }).pipe(map((response): StorefrontContent => {
      const { parent, category } = response;
      if (response.kind === 'category') {
        return {
          ...response,
          products: response.products.map((entry) => mapStorefrontProduct(entry, parent, category, this.origin)),
        };
      }
      const product = response.product;
      const gallery = [...new Set([product.image, ...(product.images ?? [])])]
        .map((path) => mediaUrl(imageVariant(path, 'large'), this.origin)).filter(Boolean);
      return {
        ...response,
        product: {
          ...mapStorefrontProduct(product, parent, category, this.origin),
          description: descriptionHtml(product.description),
          gallery: gallery.length ? gallery : [PLACEHOLDER],
          categoryLabel: category.name,
          stockStatus: product.stockStatus,
          stockQuantity: product.stockQuantity ?? null,
          related: (product.relatedProducts ?? []).map((entry) => mapCategorizedProduct(entry, this.origin)),
          metaTitle: product.metaTitle ?? '',
          metaDescription: product.metaDescription ?? '',
        },
      };
    }));
  }
}
