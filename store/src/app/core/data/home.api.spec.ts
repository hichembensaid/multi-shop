import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CONFIG } from '../api/api-config';
import { StrapiHome } from '../api/strapi-home.types';
import { HomeContent } from '../models/home';
import { Home } from '../../pages/home/home';
import { SwiperDirective } from '../../shared/swiper.directive';
import { HomeApi, mapHome } from './home.api';

vi.mock('swiper', () => ({
  default: class {
    on() {}
    destroy() {}
  },
}));

function content(): StrapiHome {
  const button = { label: 'Explorer', link: '/boutique?cat=salons' };
  const media = { url: '/uploads/salon.jpg', width: 1200, height: 800 };
  const editorial = { eyebrow: 'Mobilier', title: 'Votre interieur', description: 'Le texte du CMS.' };
  const product = {
    id: 2, documentId: 'canape', slug: 'canape', title: 'Canape CMS', image: '/uploads/canape.jpg',
    priceCents: 150000, stockStatus: 'in_stock' as const, stockQuantity: 2,
    categories: [{
      id: 3, documentId: 'child', slug: 'canapes', name: 'Canapes',
      parent: { id: 4, documentId: 'root', slug: 'salons', name: 'Salons' },
    }],
  };
  return {
    id: 1, documentId: 'home',
    categories: [
      { id: 4, documentId: 'root', slug: 'salons', name: 'Salons', icon: 'ti-sofa' },
      { id: 3, documentId: 'child', slug: 'canapes', name: 'Canapes', parent: { id: 4, documentId: 'root', slug: 'salons', name: 'Salons' } },
    ],
    homeIntro: {
      ...editorial, primaryButton: button,
      secondaryButton: { label: 'Notre partenaire', link: 'https://example.com/contact' },
    },
    heroSlides: [
      { tone: 'sand', eyebrow: 'Salons', title: 'Le salon CMS', text: 'Du confort.', button, image: media, alt: 'Un salon', width: 500, height: 375, priority: true },
      { tone: 'clay', eyebrow: 'Chaises', title: 'La chaise CMS', text: 'Du design.', button: { label: 'En savoir plus', link: 'https://example.com/collection' }, image: media, alt: 'Une chaise', width: 300, height: 300, priority: false },
    ],
    reassuranceItems: [{ icon: 'ti-tools', title: 'Montage CMS', text: 'Chez vous.' }],
    banner: { ...editorial, button, image: media, alt: null },
    flashProducts: [product], popularProducts: [product], bestSellers: [product], featuredProducts: [product],
  };
}

describe('Home API and page', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: API_CONFIG, useValue: { apiUrl: '/api', mediaUrl: 'https://cms.example.com' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('fetches populated Home without credentials and maps media, CTA and real product links', () => {
    let result: HomeContent | undefined;
    TestBed.inject(HomeApi).home().subscribe(home => result = home);
    const request = http.expectOne('/api/home');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: content() });
    expect(result?.heroSlides[0]).toMatchObject({
      cta: 'Explorer', ctaLink: '/boutique?cat=salons', image: 'https://cms.example.com/uploads/salon.jpg',
      width: 500, height: 375, priority: true,
    });
    expect(result?.banner).toMatchObject({ alt: '', width: 1200, height: 800 });
    expect(result?.categories).toEqual([
      { id: 'root', label: 'Salons', icon: 'ti-sofa', url: '/boutique/salons' },
      { id: 'child', label: 'Canapes', icon: 'ti-layout-grid', url: '/boutique/salons/canapes' },
    ]);
    for (const products of [result?.flashProducts, result?.popularProducts, result?.bestSellers, result?.featuredProducts])
      expect(products?.[0]).toMatchObject({
        id: 'canape', url: '/boutique/salons/canapes/canape', priceCents: 150000, available: true,
      });
  });

  it('preserves editorial ordering and empty selections, and excludes inactive products', () => {
    const data = content();
    data.popularProducts[0].isActive = false;
    data.bestSellers = [];
    data.featuredProducts = [];
    const result = mapHome(data);
    expect(result.heroSlides.map(slide => slide.tone)).toEqual(['sand', 'clay']);
    expect(result.flashProducts).toEqual([]);
    expect(result.popularProducts).toEqual([]);
    expect(result.bestSellers).toEqual([]);
    expect(result.featuredProducts).toEqual([]);
  });

  it('surfaces missing content, unsafe links and missing media instead of demo fallbacks', () => {
    expect(() => mapHome({ ...content(), heroSlides: [] })).toThrow('incomplet');
    const invalidButton = content();
    invalidButton.banner.button.link = '//example.com';
    expect(() => mapHome(invalidButton)).toThrow('bouton');
    const invalidImage = content();
    invalidImage.heroSlides[0].image.url = 'javascript:alert(1)';
    expect(() => mapHome(invalidImage)).toThrow('image');
    const uncategorized = content();
    uncategorized.popularProducts[0].categories = [];
    expect(() => mapHome(uncategorized)).toThrow('catégorie visible');
    expect(() => mapHome({ ...content(), popularTerms: [{ label: 'Unsafe', link: 'javascript:alert(1)' }] })).toThrow('bouton');
  });

  it('renders editable popular terms under search in order, preserving queries, fragments and external links', async () => {
    const data = content();
    data.popularTerms = [
      { label: 'Canapes', link: '/boutique?cat=salon&sub=canapes#collection' },
      { label: 'Chaises', link: '/boutique?cat=salle-a-manger&sub=chaises' },
      { label: 'Canapes', link: 'https://example.com/collection' },
    ];
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.store-search-tags-label')?.textContent).toBe('Populaire :');
    expect(Array.from(element.querySelectorAll('.store-search-tags a'), link => [link.textContent, link.getAttribute('href')])).toEqual(
      data.popularTerms.map(term => [term.label, term.link]),
    );
    const form = element.querySelector<HTMLFormElement>('form[role="search"]')!;
    form.querySelector<HTMLInputElement>('input')!.value = '  canape  ';
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith(['/boutique'], { queryParams: { q: 'canape' } });
    navigate.mockRestore();
    fixture.destroy();
  });

  it('keeps missing and null popular terms readable and hides empty tags without removing search', async () => {
    const data = content();
    expect(mapHome(data).popularTerms).toEqual([]);
    data.popularTerms = null;
    expect(mapHome(data).popularTerms).toEqual([]);
    data.popularTerms = [];
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.store-search-tags')).toBeNull();
    expect(fixture.nativeElement.querySelector('form[role="search"]')).not.toBeNull();
    fixture.destroy();
  });

  it('renders CMS editorial sections, internal/external buttons and priority images', async () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data: content() });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')?.textContent).toBe('Votre interieur');
    expect(element.querySelector('.home-intro-actions a')?.getAttribute('href')).toBe('/boutique?cat=salons');
    expect(element.querySelector('.home-intro-actions a:last-child')?.getAttribute('href')).toBe('https://example.com/contact');
    expect(element.querySelector('.hero-visual img')?.getAttribute('fetchpriority')).toBe('high');
    expect(element.querySelector('.hero-visual img')?.getAttribute('loading')).toBe('eager');
    expect(element.querySelectorAll('.hero-visual img')[1].getAttribute('loading')).toBe('lazy');
    expect(element.querySelectorAll('.slide-text a')[1].getAttribute('href')).toBe('https://example.com/collection');
    expect(element.querySelector('.reassurance-list')?.textContent).toContain('Montage CMS');
    expect(element.querySelector('.lart-cta img')?.getAttribute('src')).toBe('https://cms.example.com/uploads/salon.jpg');
    expect(element.querySelector('.top-products-area .product-title')?.getAttribute('href')).toBe('/boutique/salons/canapes/canape');
    expect(element.querySelector('.flash-sale-wrapper .product-title')?.textContent).toBe('Canape CMS');
    expect(element.querySelector('.flash-sale-wrapper a')?.getAttribute('href')).toBe('/boutique/salons/canapes/canape');
    expect(element.querySelectorAll('.flash-sale-wrapper app-product-card-flash')).toHaveLength(1);
    const flashSwiper = fixture.debugElement.query(By.css('.flash-sale-slide')).injector.get(SwiperDirective);
    expect(flashSwiper.appSwiper().loop).toBe(false);
    expect(element.querySelector('.weekly-best-seller-area')?.textContent).toContain('Canape CMS');
    expect(element.querySelector('.featured-products-wrapper')?.textContent).toContain('Canape CMS');
    const categoryLinks = element.querySelectorAll('.product-catagories-wrapper .catagory-card a');
    expect(Array.from(categoryLinks, link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Salons', '/boutique/salons'], ['Canapes', '/boutique/salons/canapes'], ['Promotions', '/promotions'],
    ]);
    fixture.destroy();
  });

  it('hides optional empty sections rather than injecting demonstration selections', async () => {
    const data = content();
    data.categories = [];
    data.reassuranceItems = [];
    data.flashProducts = [];
    data.popularProducts = [];
    data.bestSellers = [];
    data.featuredProducts = [];
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    for (const selector of ['.product-catagories-wrapper', '.flash-sale-wrapper', '.home-reassurance', '.top-products-area', '.weekly-best-seller-area', '.featured-products-wrapper'])
      expect(element.querySelector(selector)).toBeNull();
    expect(element.querySelector('.lart-cta')).not.toBeNull();
    fixture.destroy();
  });

  it('keeps an older Home without special offers readable without demo products', () => {
    const data = content();
    delete data.flashProducts;
    expect(mapHome(data).flashProducts).toEqual([]);
  });

  it('keeps an older Home without categories readable and excludes inactive category selections', () => {
    const data = content();
    delete data.categories;
    expect(mapHome(data).categories).toEqual([]);
    data.categories = [
      { id: 1, documentId: 'hidden', name: 'Inactive', slug: 'hidden', isActive: false },
      { id: 2, documentId: 'child', name: 'Hidden child', slug: 'child', parent: { id: 1, documentId: 'hidden', name: 'Inactive', slug: 'hidden', isActive: false } },
    ];
    expect(mapHome(data).categories).toEqual([]);
  });

  it('hides the category block and Promotions when no selected category is visible', async () => {
    const data = content();
    data.categories = [{ id: 1, documentId: 'hidden', name: 'Inactive', slug: 'hidden', isActive: false }];
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.product-catagories-wrapper')).toBeNull();
    fixture.destroy();
  });

  it('preserves special-offer selection order and enables looping only with enough cards', async () => {
    const data = content();
    const product = data.popularProducts[0];
    data.flashProducts = Array.from({ length: 5 }, (_, index) => ({
      ...product, id: index + 10, documentId: `offer-${index}`, slug: `offer-${index}`, title: `Offre ${index}`,
    }));
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(Array.from(element.querySelectorAll('.flash-sale-wrapper .product-title'), item => item.textContent))
      .toEqual(['Offre 0', 'Offre 1', 'Offre 2', 'Offre 3', 'Offre 4']);
    const swiper = fixture.debugElement.query(By.css('.flash-sale-slide')).injector.get(SwiperDirective);
    expect(swiper.appSwiper().loop).toBe(true);
    fixture.destroy();
  });

  it('supports one slide without enabling the carousel loop', async () => {
    const data = content();
    data.heroSlides = data.heroSlides.slice(0, 1);
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/home').flush({ data });
    await fixture.whenStable();
    const swiper = fixture.debugElement.query(By.css('.hero-slides')).injector.get(SwiperDirective);
    expect(swiper.appSwiper().loop).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('.single-hero-slide')).toHaveLength(1);
    fixture.destroy();
  });

  it('shows loading, an unpublished Home error and a working retry', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Chargement');
    http.expectOne('/api/home').flush({}, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("n'est pas encore publiée");
    expect(fixture.nativeElement.querySelector('.home-intro')).toBeNull();
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    http.expectOne('/api/home').flush({ data: content() });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Votre interieur');
    fixture.destroy();
  });
});
