import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api-error';
import { buildParams } from './strapi-query';
import { StrapiClient } from './strapi-client';
import { formatPrice, mapBlocks, mapCategories, mapPage, mapProduct, mapSettings, mediaUrl } from './strapi-mappers';
import { StrapiCategory, StrapiProduct } from './strapi.types';
import { ContentApi } from '../data/content.api';

describe('buildParams', () => {
  it('encode pagination, tri, recherche et paramètres du projet', () => {
    const params = buildParams({ page: 2, pageSize: 500, sort: ['title:asc'], search: ' lampe & co ', extra: { categoryDocumentId: 'abc', skip: undefined } });
    expect(params.get('pagination[page]')).toBe('2');
    expect(params.get('pagination[pageSize]')).toBe('100');
    expect(params.get('sort[0]')).toBe('title:asc');
    expect(params.get('_q')).toBe('lampe & co');
    expect(params.get('categoryDocumentId')).toBe('abc');
    expect(params.has('skip')).toBe(false);
  });
});

describe('mappers', () => {
  it('formate les prix et filtre les URL de média', () => {
    expect(formatPrice(7400)).toBe('74 DT');
    expect(formatPrice(799)).toBe('7.99 DT');
    expect(mediaUrl('/uploads/a.png', 'https://cdn.x')).toBe('https://cdn.x/uploads/a.png');
    expect(mediaUrl('javascript:alert(1)')).toBe('');
    expect(mediaUrl('//evil.com/a.png')).toBe('');
  });

  it('mappe un produit remisé avec sa catégorie', () => {
    const parent = { id: 1, documentId: 'p', slug: 'salon', name: 'Salon' } as StrapiCategory;
    const product = {
      id: 1, documentId: 'x', slug: 'sofa', title: 'Sofa', image: '/uploads/s.png', priceCents: 7400, originalPriceCents: 9900,
      discountPercent: 25, discountEndDate: '2030-01-01T10:00:00Z', rating: { stars: 4, average: 4.5, count: 10 },
      categories: [{ id: 2, documentId: 'c', slug: 'canapes', name: 'Canapés', parent }],
    } as StrapiProduct;
    const ui = mapProduct(product, '', 'DT', Date.UTC(2026, 0, 1));
    expect(ui).toMatchObject({ id: 'sofa', price: '74 DT', originalPrice: '99 DT', badge: '-25%', stars: 4, rating: '4.5', reviews: '10', category: 'salon', subcategory: 'canapes' });
    expect(ui.countdown).toBeTruthy();
  });

  it.each([undefined, null, 0, 7000, 7400])('hides a missing, equal or lower initial price: %s', originalPriceCents => {
    const product: StrapiProduct = {
      id: 1, documentId: 'x', slug: 'sofa', title: 'Sofa', priceCents: 7400, originalPriceCents,
    };
    expect(mapProduct(product)).toMatchObject({ price: '74 DT', originalPrice: '' });
  });

  it('preserves a genuine reduction to a zero final price', () => {
    const product: StrapiProduct = {
      id: 1, documentId: 'x', slug: 'sofa', title: 'Sofa', priceCents: 0, originalPriceCents: 7400,
    };
    expect(mapProduct(product)).toMatchObject({ price: '0 DT', originalPrice: '74 DT' });
    expect(mapProduct({ ...product, originalPriceCents: 0 }).originalPrice).toBe('');
    expect(mapProduct({ ...product, priceCents: null }).originalPrice).toBe('');
  });

  it('construit l\'arbre de catégories actives', () => {
    const root = { id: 1, documentId: 'r', slug: 'salon', name: 'Salon', sortOrder: 1 } as StrapiCategory;
    const child = { id: 2, documentId: 'c', slug: 'canapes', name: 'Canapés', parent: root } as StrapiCategory;
    const hidden = { id: 3, documentId: 'h', slug: 'x', name: 'X', isActive: false } as StrapiCategory;
    const tree = mapCategories([child, hidden, root]);
    expect(tree).toHaveLength(1);
    expect(tree[0].subs.map((s) => s.slug)).toEqual(['canapes']);
  });

  it('convertit les blocs Strapi en texte brut', () => {
    const blocks = mapBlocks([
      { type: 'heading', level: 2, children: [{ type: 'text', text: 'Titre' }] },
      { type: 'paragraph', children: [{ type: 'text', text: '<b>x</b>' }] },
      { type: 'list', children: [{ type: 'list-item', children: [{ type: 'text', text: 'a' }] }] },
    ]);
    expect(blocks).toEqual([{ type: 'heading', text: 'Titre' }, { type: 'paragraph', text: '<b>x</b>' }, { type: 'list', items: ['a'] }]);
  });

  it('ignore les liens sociaux non http(s)', () => {
    const settings = mapSettings({ id: 1, documentId: 's', facebookUrl: 'javascript:alert(1)', instagramUrl: 'https://instagram.com/x' });
    expect(settings.socials).toEqual([{ label: 'Instagram', url: 'https://instagram.com/x' }]);
  });

  it('uses configured coordinates for the map link only when no map URL is provided', () => {
    const entry = { id: 1, documentId: 'settings', latitude: '36.8', longitude: 10.2 };
    expect(mapSettings(entry).mapUrl).toBe('https://maps.google.com/?q=36.8,10.2');
    expect(mapSettings({ ...entry, mapUrl: 'https://example.com/map' }).mapUrl).toBe('https://example.com/map');
    expect(mapSettings({ ...entry, latitude: 91 }).mapUrl).toBe('');
    expect(mapSettings({ ...entry, longitude: null }).mapUrl).toBe('');
  });

  it('conserve les blocs des pages sans perdre la mise en forme', () => {
    const content = [{ type: 'heading', level: 2, children: [{ type: 'text', text: 'Titre', bold: true }] }];
    expect(mapPage({ id: 1, documentId: 'p', slug: 'a-propos', title: 'A propos', content }).content).toBe(content);
    expect(mapPage({ id: 1, documentId: 'p', slug: 'vide', title: 'Vide' }).content).toEqual([]);
  });

  it('ne garde que les sections de page bien formées', () => {
    const valid = { id: 'a', type: 'richtext', data: { content: [] } };
    const page = mapPage({ id: 1, documentId: 'p', slug: 's', title: 'S', sections: [valid, { type: 'hero' }, null as never, { id: 'b', type: 'hero', data: null }] });
    expect(page.sections).toEqual([valid]);
    expect(mapPage({ id: 1, documentId: 'p', slug: 'v', title: 'V' }).sections).toEqual([]);
  });
});

describe('StrapiClient', () => {
  const setup = () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { client: TestBed.inject(StrapiClient), http: TestBed.inject(HttpTestingController) };
  };

  it('charge les slugs de navigation sans contenu ni authentification', () => {
    const { http } = setup();
    let result: unknown;
    TestBed.inject(ContentApi).pageSlugs().subscribe(slugs => result = slugs);
    const request = http.expectOne('/api/pages/navigation');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: ['a-propos', 'cgv'] });
    expect(result).toEqual(['a-propos', 'cgv']);
  });

  it('charge une page et ses blocs par slug depuis la lecture publique', () => {
    const { http } = setup();
    let result: unknown;
    TestBed.inject(ContentApi).page('a-propos').subscribe(page => result = page);
    const request = http.expectOne('/api/pages/a-propos');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    const content = [{ type: 'paragraph', children: [{ type: 'text', text: 'Texte API', bold: true }] }];
    request.flush({ data: {
      id: 1, documentId: 'page', slug: 'a-propos', title: 'À propos', content,
      metaTitle: 'Titre SEO', metaDescription: 'Description SEO',
    } });
    expect(result).toEqual({ slug: 'a-propos', title: 'À propos', content, sections: [], metaTitle: 'Titre SEO', metaDescription: 'Description SEO' });
  });

  it('renvoie une page et n\'envoie ni cookie ni Authorization', () => {
    const { client, http } = setup();
    let result: unknown;
    client.list('products', { page: 1 }).subscribe((r) => (result = r));
    const req = http.expectOne((r) => r.url === '/api/products');
    expect(req.request.withCredentials).toBe(false);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ data: [{ id: 1 }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } });
    expect(result).toMatchObject({ items: [{ id: 1 }], pagination: { total: 1 } });
  });

  it('normalise une 404 sans réessayer', () => {
    const { client, http } = setup();
    let error: ApiError | undefined;
    client.one('products/inconnu').subscribe({ error: (e: ApiError) => (error = e) });
    http.expectOne('/api/products/inconnu').flush({}, { status: 404, statusText: 'Not Found' });
    http.verify();
    expect(error?.kind).toBe('not-found');
  });

  it('réessaie une fois sur erreur serveur', () => {
    const { client, http } = setup();
    let error: ApiError | undefined;
    client.one('setting').subscribe({ error: (e: ApiError) => (error = e) });
    http.expectOne('/api/setting').flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne('/api/setting').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(error?.kind).toBe('server');
  });
});
