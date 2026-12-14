import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { ProductCardGrid } from '../product-card-grid/product-card-grid';
import { ProductCardList } from '../product-card-list/product-card-list';
import { ProductHighlight } from './product-highlight';

describe('ProductHighlight', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ProductHighlight, ProductCardGrid, ProductCardList],
      providers: [provideRouter([]), { provide: SiteSettingsService, useValue: { currency: signal('DT') } }],
    });
  });

  it('shows a single decorative star and an editorial message without an opinion or score', async () => {
    const fixture = TestBed.createComponent(ProductHighlight);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toBe('');
    expect(root.querySelectorAll('i')).toHaveLength(1);
    expect(root.querySelector('i')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('a')).toBeNull();
  });

  it.each([ProductCardGrid, ProductCardList])('replaces stored ratings on product cards with the shared message', async component => {
    const fixture = TestBed.createComponent<ProductCardGrid | ProductCardList>(component);
    fixture.componentRef.setInput('product', {
      id: 'bureau', title: 'Bureau', price: '100 DT', originalPrice: '', image: '/uploads/bureau.jpg',
      stars: 5, rating: '4.9', reviews: '100', priceCents: 10000, url: '/boutique/bureaux/bureau',
    });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('app-product-highlight')?.textContent).toBe('');
    expect(root.querySelector('app-rating')).toBeNull();
    expect(root.textContent).not.toContain('4.9');
    expect(root.textContent).not.toContain('avis');
    expect(root.querySelectorAll('app-product-highlight i')).toHaveLength(1);
  });
});
