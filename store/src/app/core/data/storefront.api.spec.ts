import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StrapiCategory, StrapiProduct } from '../api/strapi.types';
import { categoryPath, productPath } from '../storefront-paths';
import { storefrontHeader } from '../storefront-resolver';
import { mapStorefrontProduct, StorefrontApi, StorefrontContent } from './storefront.api';

const parent: StrapiCategory = { id: 1, documentId: 'root', slug: 'bureaux', name: 'Bureaux' };
const child: StrapiCategory = { id: 2, documentId: 'child', slug: 'direction', name: 'Direction', parent };
const product: StrapiProduct = {
  id: 1, documentId: 'product', slug: 'bureau-bois', title: 'Bureau bois', priceCents: 150000,
  image: '/uploads/bureau.jpg', images: ['/uploads/bureau.jpg', '/uploads/detail.jpg'],
  categories: [child], stockStatus: 'in_stock', stockQuantity: 3, description: '<p>Bois massif</p>',
};

describe('StorefrontApi', () => {
  let api: StorefrontApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(StorefrontApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('builds hierarchical router paths without pre-encoding their segments', () => {
    expect(categoryPath('bureaux')).toBe('/boutique/bureaux');
    expect(categoryPath('bureaux', 'direction')).toBe('/boutique/bureaux/direction');
    expect(productPath('bureaux', 'bureau bois', 'direction')).toBe('/boutique/bureaux/direction/bureau bois');
    expect(productPath('bureaux', 'bureau-bois')).toBe('/boutique/bureaux/bureau-bois');
  });

  it('preserves numeric prices and creates product links using the visible category context', () => {
    expect(mapStorefrontProduct(product, parent, parent, '')).toMatchObject({
      url: '/boutique/bureaux/direction/bureau-bois', priceCents: 150000, available: true,
    });
    expect(mapStorefrontProduct({ ...product, categories: [parent] }, parent, parent, '')).toMatchObject({
      url: '/boutique/bureaux/bureau-bois', subcategory: undefined,
    });
    expect(mapStorefrontProduct({ ...product, stockQuantity: 0 }, parent, child, '').available).toBe(false);
  });

  it('requests filtered paginated category data without admin credentials', () => {
    let result: StorefrontContent | undefined;
    api.resolve(['bureaux'], { page: '2', q: 'bois', min: '10', sort: 'price-asc', sub: ['direction', 'operateur'] })
      .subscribe((value) => result = value);
    const request = http.expectOne((req) => req.url === '/api/storefront/catalog/bureaux');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('search')).toBe('bois');
    expect(request.request.params.get('sub')).toBe('direction,operateur');
    expect(request.request.params.get('sort')).toBe('price-asc');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: {
      kind: 'category', parent, category: parent, subcategories: [child], products: [product],
      pagination: { page: 2, pageSize: 12, total: 14, pageCount: 2 },
    } });
    expect(result?.kind).toBe('category');
    if (result?.kind !== 'category') throw new Error('Expected category content');
    expect(result.products[0].url).toBe('/boutique/bureaux/direction/bureau-bois');
    expect(result.pagination.total).toBe(14);
    expect(storefrontHeader(result).crumbs).toEqual([
      { label: 'Accueil', link: '/' }, { label: 'Boutique', link: '/boutique' }, { label: 'Bureaux', link: '' },
    ]);
  });

  it('maps a product gallery, stock, related product URLs and breadcrumbs', () => {
    let result: StorefrontContent | undefined;
    api.resolve(['bureaux', 'direction', 'bureau-bois']).subscribe((value) => result = value);
    http.expectOne('/api/storefront/catalog/bureaux/direction/bureau-bois').flush({ data: {
      kind: 'product', parent, category: child,
      product: { ...product, relatedProducts: [{ ...product, slug: 'autre-bureau' }] },
    } });
    if (result?.kind !== 'product') throw new Error('Expected product content');
    expect(result.product.gallery).toEqual(['/uploads/bureau.jpg', '/uploads/detail.jpg']);
    expect(result.product.stockQuantity).toBe(3);
    expect(result.product.related[0].url).toBe('/boutique/bureaux/direction/autre-bureau');
    expect(storefrontHeader(result)).toMatchObject({
      back: '/boutique/bureaux/direction',
      crumbs: [
        { label: 'Accueil', link: '/' }, { label: 'Boutique', link: '/boutique' },
        { label: 'Bureaux', link: '/boutique/bureaux' },
        { label: 'Direction', link: '/boutique/bureaux/direction' }, { label: 'Bureau bois', link: '' },
      ],
    });
  });

  it('requests shop filters and pagination without credentials, preserving server order', () => {
    let result: StorefrontContent | undefined;
    const query = {
      page: '2', q: 'bois', sort: 'price-asc', cat: 'bureaux',
      sub: ['direction', 'operateur'], min: '10.5', max: '2000', rating: '4',
    };
    api.shop(query).subscribe((value) => result = value);
    const request = http.expectOne((req) => req.url === '/api/storefront/catalog');
    expect(request.request.params.keys().sort()).toEqual(['cat', 'max', 'min', 'page', 'search', 'sort', 'sub']);
    for (const [key, value] of Object.entries({
      page: '2', search: 'bois', cat: 'bureaux', sort: 'price-asc',
      sub: 'direction,operateur', min: '10.5', max: '2000',
    })) expect(request.request.params.get(key)).toBe(value);
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: {
      kind: 'shop', categories: [parent], subcategories: [child],
      products: [product, { ...product, slug: 'racine', categories: [parent], image: null, images: [] }],
      pagination: { page: 2, pageSize: 12, total: 14, pageCount: 2 },
    } });
    if (result?.kind !== 'shop') throw new Error('Expected shop content');
    expect(result.categories).toEqual([parent]);
    expect(result.subcategories).toEqual([child]);
    expect(result.products.map((entry) => entry.url)).toEqual([
      '/boutique/bureaux/direction/bureau-bois', '/boutique/bureaux/racine',
    ]);
    expect(result.products[1].image).toBe('assets/img/core-img/logo_medium.png');
    expect(result.pagination.total).toBe(14);
    expect(storefrontHeader(result)).toMatchObject({ title: 'Boutique', filter: true, back: '/' });
  });

  it('requests server-filtered promotions with real prices and product links', () => {
    let result: StorefrontContent | undefined;
    api.shop({ promotions: 'true', page: '2', q: 'bois', sort: 'price-asc' }).subscribe(value => result = value);
    const request = http.expectOne(req => req.url === '/api/storefront/catalog');
    expect(request.request.params.get('promotions')).toBe('true');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('search')).toBe('bois');
    expect(request.request.params.get('sort')).toBe('price-asc');
    expect(request.request.withCredentials).toBe(false);
    request.flush({ data: {
      kind: 'shop', categories: [parent], subcategories: [child],
      products: [{ ...product, originalPriceCents: 200000, discountPercent: 25, discountEndDate: '2099-01-01T00:00:00Z' }],
      pagination: { page: 2, pageSize: 12, total: 14, pageCount: 2 },
    } });
    if (result?.kind !== 'shop') throw new Error('Expected shop content');
    expect(result.products[0]).toMatchObject({
      price: '1500 DT', originalPrice: '2000 DT', badge: '-25%',
      url: '/boutique/bureaux/direction/bureau-bois',
    });
    expect(result.products[0].countdown).toBeTruthy();
  });

  it('does not forward legacy rating filters or rating sorting', () => {
    api.shop({ rating: '5', sort: 'rating' }).subscribe();
    const request = http.expectOne(req => req.url === '/api/storefront/catalog');
    expect(request.request.params.has('rating')).toBe(false);
    expect(request.request.params.has('sort')).toBe(false);
    request.flush({ data: {
      kind: 'shop', categories: [], subcategories: [], products: [],
      pagination: { page: 1, pageSize: 12, total: 0, pageCount: 0 },
    } });
  });

  it('surfaces a malformed public product instead of silently omitting it', () => {
    let error: unknown;
    api.shop().subscribe({ error: (value: unknown) => error = value });
    http.expectOne('/api/storefront/catalog').flush({ data: {
      kind: 'shop', categories: [parent], subcategories: [child], products: [{ ...product, categories: [] }],
      pagination: { page: 1, pageSize: 12, total: 1, pageCount: 1 },
    } });
    expect(error).toBeInstanceOf(Error);
  });
});
