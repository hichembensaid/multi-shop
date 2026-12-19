import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import { ApiError } from '../../core/api/api-error';
import { StrapiCategory } from '../../core/api/strapi.types';
import { CartService } from '../../core/cart.service';
import { CategoryContent, ProductContent, ShopContent, StorefrontApi, StorefrontContent } from '../../core/data/storefront.api';
import { FilterPanel } from '../../core/filter-panel';
import { ContentApi } from '../../core/data/content.api';
import { mapSettings } from '../../core/api/strapi-mappers';
import { CONTENT_PAGES } from '../../core/content-pages';
import { Storefront } from './storefront';

const parent: StrapiCategory = { id: 1, documentId: 'root', slug: 'bureaux', name: 'Bureaux' };
const child: StrapiCategory = { id: 2, documentId: 'child', slug: 'direction', name: 'Direction' };
const categoryContent = (category = parent): CategoryContent => ({
  kind: 'category', parent, category, subcategories: category === parent ? [child] : [],
  products: [{ id: 'bureau-bois', title: 'Bureau bois', price: '1500 DT', originalPrice: '1500 DT',
    image: '/uploads/bureau.jpg', priceCents: 150000, url: '/boutique/bureaux/direction/bureau-bois' }],
  pagination: { page: 1, pageSize: 12, total: 1, pageCount: 1 },
});
const productContent = (category = parent): ProductContent => ({
  kind: 'product', parent, category,
  product: { id: 'bureau-bois', title: 'Bureau bois', price: '1500 DT', originalPrice: '1500 DT',
    priceCents: 150000, image: '/uploads/bureau.jpg', gallery: ['/uploads/bureau.jpg'],
    description: '<p>Du bois massif</p>', stockQuantity: 3, stockStatus: 'in_stock', available: true,
    categoryLabel: category.name, related: [], metaTitle: '', metaDescription: '' },
});

describe('Hierarchical storefront routes', () => {
  const resolve = vi.fn<(segments: string[]) => ReturnType<StorefrontApi['resolve']>>();
  const shop = vi.fn<StorefrontApi['shop']>();
  const pageSlugs = vi.fn<ContentApi['pageSlugs']>();
  const shopContent = (): ShopContent => ({
    kind: 'shop', categories: [parent], subcategories: [{ ...child, parent }],
    products: categoryContent().products,
    pagination: { page: 1, pageSize: 12, total: 14, pageCount: 2 },
  });
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('hbsbase-cart-v1', '[]');
    resolve.mockReset();
    shop.mockReset();
    pageSlugs.mockReset().mockReturnValue(of(CONTENT_PAGES.map(page => page.slug)));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes), { provide: StorefrontApi, useValue: { resolve, shop } },
        { provide: ContentApi, useValue: {
          page: () => of({ slug: 'a-propos', title: 'À propos', content: [], sections: [] }),
          pageSlugs,
          settings: () => of(mapSettings({ id: 1, documentId: 'settings' })),
        } },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it.each(['category', 'product'])('filters CMS links in the API %s HTML description', async kind => {
    const visibility = new Subject<string[]>();
    pageSlugs.mockReturnValue(visibility);
    const description = '<p><a href="/garantie"><strong>Garantie</strong></a> et <a href="/contact">Contact</a></p>';
    const content = kind === 'category' ? categoryContent({ ...parent, description }) : productContent();
    if (content.kind === 'product') content.product.description = description;
    resolve.mockReturnValue(of(content));
    await harness.navigateByUrl(kind === 'category' ? '/bureaux' : '/bureaux/bureau-bois', Storefront);
    visibility.next(['garantie']);
    harness.detectChanges();
    const descriptionElement = harness.routeNativeElement?.querySelector('.category-hero-text, .commerce-product-lead');
    expect(descriptionElement?.querySelector('a[href="/garantie"] strong')?.textContent).toBe('Garantie');
    visibility.next([]);
    harness.detectChanges();
    expect(descriptionElement?.querySelector('a[href="/garantie"]')).toBeNull();
    expect(descriptionElement?.querySelector('p > strong')?.textContent).toBe('Garantie');
    expect(descriptionElement?.querySelector('a[href="/contact"]')).not.toBeNull();
  });

  it.each([
    ['/boutique/bureaux', ['bureaux'], categoryContent(), 'Bureaux'],
    ['/boutique/bureaux/direction', ['bureaux', 'direction'], categoryContent(child), 'Direction'],
    ['/boutique/bureaux/bureau-bois', ['bureaux', 'bureau-bois'], productContent(), 'Bureau bois'],
    ['/boutique/bureaux/direction/bureau-bois', ['bureaux', 'direction', 'bureau-bois'], productContent(child), 'Bureau bois'],
  ] satisfies [string, string[], StorefrontContent, string][])('renders %s with resolved Strapi data', async (url, segments, content, title) => {
    resolve.mockReturnValue(of(content));
    await harness.navigateByUrl(url, Storefront);
    expect(resolve).toHaveBeenCalledWith(segments, {});
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(title);
    expect(TestBed.inject(Title).getTitle()).toBe(title);
    if (content.kind === 'category') {
      expect(harness.routeNativeElement?.querySelector('.product-title')?.getAttribute('href'))
        .toBe('/boutique/bureaux/direction/bureau-bois');
    } else {
      expect(harness.routeNativeElement?.querySelector('app-product-highlight')?.textContent)
        .toBe('');
      expect(harness.routeNativeElement?.querySelector('a[href*="product-reviews"]')).toBeNull();
      expect(harness.routeNativeElement?.textContent).not.toContain('Aucun avis');
      expect(harness.routeNativeElement?.textContent).toContain('Du bois massif');
      harness.routeNativeElement?.querySelector<HTMLButtonElement>('.cart-form button[type="submit"]')?.click();
      expect(TestBed.inject(CartService).items()).toEqual([expect.objectContaining({ id: 'bureau-bois', price: 150000 })]);
    }
  });

  it('re-resolves on parameter and pagination changes without keeping the previous category', async () => {
    resolve.mockReturnValue(of(categoryContent()));
    await harness.navigateByUrl('/boutique/bureaux', Storefront);
    resolve.mockReturnValue(of(categoryContent(child)));
    await harness.navigateByUrl('/boutique/bureaux/direction?page=2', Storefront);
    expect(resolve).toHaveBeenLastCalledWith(['bureaux', 'direction'], { page: '2' });
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Direction');
  });

  it.each([
    ['/bureaux', categoryContent()],
    ['/bureaux/direction', categoryContent(child)],
    ['/bureaux/bureau-bois', productContent()],
    ['/bureaux/direction/bureau-bois', productContent(child)],
  ] as const)('redirects legacy %s while preserving query and fragment', async (url, content) => {
    resolve.mockReturnValue(of(content));
    await harness.navigateByUrl(`${url}?page=2&q=bois#details`, Storefront);
    expect(TestBed.inject(Router).url).toBe(`/boutique${url}?page=2&q=bois#details`);
    expect(resolve).toHaveBeenCalledWith(url.slice(1).split('/'), { page: '2', q: 'bois' });
  });

  it('shows a real not-found view for an invalid hierarchy', async () => {
    resolve.mockReturnValue(throwError(() => new ApiError('not-found', 404, 'Contenu introuvable.')));
    await harness.navigateByUrl('/bureaux/autre-categorie/bureau-bois', Storefront);
    expect(harness.routeNativeElement?.textContent).toContain('introuvable');
    expect(harness.routeNativeElement?.querySelector('#product-title')).toBeNull();
  });

  it('surfaces API errors and can retry the same URL', async () => {
    resolve.mockReturnValue(throwError(() => new ApiError('server', 503, 'Service indisponible')));
    await harness.navigateByUrl('/boutique/bureaux', Storefront);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    resolve.mockReturnValue(of(categoryContent()));
    await TestBed.inject(Router).navigateByUrl('/boutique/bureaux', { onSameUrlNavigation: 'reload' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Bureaux');
  });

  it('preserves static pages and their reserved prefixes', async () => {
    await harness.navigateByUrl('/a-propos');
    expect(resolve).not.toHaveBeenCalled();
    await harness.navigateByUrl('/contact/unknown');
    expect(resolve).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.textContent).toContain('introuvable');
  });

  it('renders real shop links, the category tree, filters and newest-first sorting', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/boutique', Storefront);
    expect(shop).toHaveBeenCalledWith({});
    expect(resolve).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.querySelectorAll('.category-sub-card')).toHaveLength(1);
    expect(harness.routeNativeElement?.querySelector('.category-sub-card')?.getAttribute('href')).toBe('/boutique/bureaux');
    expect(harness.routeNativeElement?.querySelector('.product-title')?.getAttribute('href'))
      .toBe('/boutique/bureaux/direction/bureau-bois');
    expect(harness.routeNativeElement?.textContent).toContain('Explorer les catégories');
    expect(harness.routeNativeElement?.textContent).toContain('Nouveaux produits');
    expect(harness.routeNativeElement?.querySelector('app-catalog-filters')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('input[name="cat"][value="bureaux"]')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('input[name="sub"][value="direction"]')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('select option[value=""]')?.textContent).toContain('Plus récents');
    expect(TestBed.inject(Title).getTitle()).toBe('Boutique');
    expect(harness.routeNativeElement?.querySelector('a[aria-label="Page 2"]')?.getAttribute('href'))
      .toBe('/boutique?page=2');

    shop.mockReturnValue(of({ ...shopContent(), pagination: { page: 2, pageSize: 12, total: 14, pageCount: 2 } }));
    await harness.navigateByUrl('/boutique?page=2', Storefront);
    expect(shop).toHaveBeenLastCalledWith({ page: '2' });
    expect(harness.routeNativeElement?.textContent).toContain('Produits 13–13 sur 14');
  });

  it('handles an empty shop and an out-of-range page without fake products', async () => {
    shop.mockReturnValue(of({
      kind: 'shop', categories: [], subcategories: [], products: [],
      pagination: { page: 1, pageSize: 12, total: 0, pageCount: 0 },
    }));
    await harness.navigateByUrl('/boutique', Storefront);
    expect(harness.routeNativeElement?.textContent).toContain('Aucune catégorie disponible');
    expect(harness.routeNativeElement?.textContent).toContain('Aucun produit disponible');
    expect(harness.routeNativeElement?.querySelector('.product-title')).toBeNull();

    shop.mockReturnValue(of({
      ...shopContent(), products: [], pagination: { page: 99, pageSize: 12, total: 14, pageCount: 2 },
    }));
    await harness.navigateByUrl('/boutique?page=99', Storefront);
    expect(harness.routeNativeElement?.textContent).toContain('Cette page de produits est vide');
    expect(harness.routeNativeElement?.textContent).not.toContain('Produits 1177');
  });

  it('restores selected filters from the URL and preserves them in pagination', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/boutique?cat=bureaux&sub=direction&min=100&max=2000&rating=4&q=bois&sort=price-asc', Storefront);
    const element = harness.routeNativeElement!;
    expect(element.querySelector<HTMLInputElement>('input[name="cat"][value="bureaux"]')?.checked).toBe(true);
    expect(element.querySelector<HTMLInputElement>('input[name="sub"][value="direction"]')?.checked).toBe(true);
    expect(element.querySelector<HTMLInputElement>('#filter-price-min')?.value).toBe('100');
    expect(element.querySelector('input[name="rating"]')).toBeNull();
    expect(element.querySelector('select option[value="rating"]')).toBeNull();
    expect(element.querySelector<HTMLSelectElement>('select')?.value).toBe('price-asc');
    const next = new URL(element.querySelector('a[aria-label="Page 2"]')!.getAttribute('href')!, 'http://localhost');
    expect(Object.fromEntries(next.searchParams)).toEqual({
      cat: 'bureaux', sub: 'direction', min: '100', max: '2000', rating: '4', q: 'bois', sort: 'price-asc', page: '2',
    });
    expect(element.textContent).not.toContain('Les filtres de la boutique ne sont pas encore disponibles');
  });

  it('applies category, subcategory and price together, resetting pagination and closing the panel', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/boutique?page=2&q=bois&sort=price-desc', Storefront);
    const panel = TestBed.inject(FilterPanel);
    panel.open.set(true);
    harness.detectChanges();
    const element = harness.routeNativeElement!;
    const change = (selector: string, value?: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      if (value !== undefined) input.value = value;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      harness.detectChanges();
    };
    change('input[name="cat"][value="bureaux"]');
    change('input[name="sub"][value="direction"]');
    change('#filter-price-min', '100');
    change('#filter-price-max', '2000');
    element.querySelector('.catalog-filters')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(shop).toHaveBeenLastCalledWith({
      cat: 'bureaux', sub: ['direction'], min: '100', max: '2000', q: 'bois', sort: 'price-desc',
    });
    expect(panel.open()).toBe(false);
    expect(TestBed.inject(Router).url).not.toContain('page=');
  });

  it('validates price ranges before applying and allows clearing filters', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/boutique?cat=bureaux&min=100&sort=price-asc', Storefront);
    const element = harness.routeNativeElement!;
    const min = element.querySelector<HTMLInputElement>('#filter-price-min')!;
    const max = element.querySelector<HTMLInputElement>('#filter-price-max')!;
    min.value = '900';
    min.dispatchEvent(new Event('change', { bubbles: true }));
    max.value = '100';
    max.dispatchEvent(new Event('change', { bubbles: true }));
    harness.detectChanges();
    const requests = shop.mock.calls.length;
    element.querySelector('.catalog-filters')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenCalledTimes(requests);
    expect(element.textContent).toContain('Le prix minimum ne peut pas dépasser');
    element.querySelector<HTMLAnchorElement>('.catalog-filters-reset')!.click();
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({ sort: 'price-asc' });
  });

  it('applies search and sorting without losing filters or keeping the previous page', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/boutique?cat=bureaux&min=100&page=2', Storefront);
    const element = harness.routeNativeElement!;
    const sort = element.querySelector<HTMLSelectElement>('select')!;
    sort.value = 'price-desc';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(shop).toHaveBeenLastCalledWith({ cat: 'bureaux', min: '100', sort: 'price-desc' });
    const search = element.querySelector<HTMLInputElement>('#shop-search')!;
    search.value = '  bois  ';
    element.querySelector('form[role="search"]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({ cat: 'bureaux', min: '100', sort: 'price-desc', q: 'bois' });
  });

  it('shows a useful empty filtered result and resets every filter', async () => {
    shop.mockReturnValue(of({ ...shopContent(), products: [], pagination: { page: 1, pageSize: 12, total: 0, pageCount: 0 } }));
    await harness.navigateByUrl('/boutique?rating=5&q=absent', Storefront);
    expect(harness.routeNativeElement?.textContent).toContain('Aucun produit ne correspond');
    expect(harness.routeNativeElement?.textContent).not.toContain('Aucun produit disponible pour le moment');
    shop.mockReturnValue(of(shopContent()));
    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('.catalog-empty a')?.click();
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({});
  });

  it('surfaces shop API errors and retries without falling back to demo data', async () => {
    shop.mockReturnValue(throwError(() => new ApiError('server', 503, 'Service indisponible')));
    await harness.navigateByUrl('/boutique', Storefront);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    shop.mockReturnValue(of(shopContent()));
    await TestBed.inject(Router).navigateByUrl('/boutique', { onSameUrlNavigation: 'reload' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Nouveaux produits');
  });

  it('loads real promotions and preserves the promotions route during sorting, search and pagination', async () => {
    shop.mockReturnValue(of(shopContent()));
    await harness.navigateByUrl('/promotions?cat=bureaux', Storefront);
    expect(resolve).not.toHaveBeenCalled();
    expect(shop).toHaveBeenLastCalledWith({ cat: 'bureaux', promotions: 'true' });
    expect(harness.routeNativeElement?.querySelector('app-catalog-filters')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Ventes flash');
    expect(TestBed.inject(Title).getTitle()).toBe('Ventes flash');
    expect(harness.routeNativeElement?.querySelector('.product-title')?.getAttribute('href'))
      .toBe('/boutique/bureaux/direction/bureau-bois');
    expect(harness.routeNativeElement?.querySelector('.category-sub-card')?.getAttribute('href'))
      .toBe('/promotions?cat=bureaux');
    expect(harness.routeNativeElement?.querySelector('a[aria-label="Page 2"]')?.getAttribute('href'))
      .toBe('/promotions?cat=bureaux&page=2');
    const sort = harness.routeNativeElement!.querySelector<HTMLSelectElement>('select')!;
    sort.value = 'price-asc';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({ cat: 'bureaux', sort: 'price-asc', promotions: 'true' });
    expect(TestBed.inject(Router).url).toBe('/promotions?cat=bureaux&sort=price-asc');
    harness.detectChanges();
    const search = harness.routeNativeElement!.querySelector<HTMLInputElement>('#shop-search')!;
    search.value = 'bois';
    harness.routeNativeElement!.querySelector('form[role="search"]')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({ cat: 'bureaux', sort: 'price-asc', q: 'bois', promotions: 'true' });
    await harness.navigateByUrl('/promotions?page=2&promotions=false', Storefront);
    expect(shop).toHaveBeenLastCalledWith({ page: '2', promotions: 'true' });
  });

  it('shows empty promotions without demo products and keeps resets on the promotions route', async () => {
    shop.mockReturnValue(of({ ...shopContent(), products: [], pagination: { page: 1, pageSize: 12, total: 0, pageCount: 0 } }));
    await harness.navigateByUrl('/promotions', Storefront);
    expect(harness.routeNativeElement?.textContent).toContain('Aucune promotion en cours');
    expect(harness.routeNativeElement?.querySelector('.product-title')).toBeNull();
    await harness.navigateByUrl('/promotions?q=absent', Storefront);
    expect(harness.routeNativeElement?.querySelector('.catalog-empty a')?.getAttribute('href')).toBe('/promotions');
    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('.catalog-empty a')?.click();
    await harness.fixture.whenStable();
    expect(shop).toHaveBeenLastCalledWith({ promotions: 'true' });
  });

  it('surfaces promotions API failures and retries the same URL', async () => {
    shop.mockReturnValue(throwError(() => new ApiError('server', 503, 'Service indisponible')));
    await harness.navigateByUrl('/promotions', Storefront);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    shop.mockReturnValue(of(shopContent()));
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(shop).toHaveBeenLastCalledWith({ promotions: 'true' });
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Ventes flash');
  });
});
