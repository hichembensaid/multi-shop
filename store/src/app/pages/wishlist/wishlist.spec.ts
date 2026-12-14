import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartService } from '../../core/cart.service';
import { WishlistService } from '../../core/wishlist.service';
import { ProductCardGrid } from '../../shared/product-card-grid/product-card-grid';
import { ProductCardList } from '../../shared/product-card-list/product-card-list';
import { Wishlist } from './wishlist';

describe('Wishlist interactions', () => {
  const product = {
    id: 'table-refectoire', title: 'TABLE REFECTOIRE', image: '/uploads/table.jpg',
    price: 'Prix sur demande', originalPrice: '', priceCents: 180000,
    url: '/boutique/tables/table-refectoire', available: true,
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  for (const component of [ProductCardGrid, ProductCardList]) {
    it(`adds from ${component.name} and removes without navigating`, async () => {
      const fixture = TestBed.createComponent<ProductCardGrid | ProductCardList>(component);
      fixture.componentRef.setInput('product', product);
      await fixture.whenStable();
      const element: HTMLElement = fixture.nativeElement;
      const heart = element.querySelector<HTMLAnchorElement>('.wishlist-btn')!;
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      heart.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(true);
      await fixture.whenStable();
      expect(TestBed.inject(WishlistService).products()).toEqual([product]);
      expect(heart.querySelector('.ti-heart-filled')).not.toBeNull();
      expect(heart.getAttribute('aria-label')).toContain('Retirer');
      heart.click();
      expect(TestBed.inject(WishlistService).products()).toEqual([]);
    });
  }

  it('renders real favourites, preserves their links and removes them immediately', async () => {
    TestBed.inject(WishlistService).add(product);
    const fixture = TestBed.createComponent(Wishlist);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.product-title')?.textContent).toBe(product.title);
    expect(element.querySelector('.product-title')?.getAttribute('href')).toBe(product.url);
    expect(element.querySelector('img')?.getAttribute('src')).toBe(product.image);
    element.querySelector<HTMLAnchorElement>('.delete-btn')!.click();
    await fixture.whenStable();
    expect(element.textContent).toContain("Vous n'avez aucun favori");
    expect(element.querySelector('.product-title')).toBeNull();
  });

  it('adds only purchasable products with exact cents and their product URLs', async () => {
    const wishlist = TestBed.inject(WishlistService);
    wishlist.add(product);
    wishlist.add({ ...product, id: 'unavailable', available: false });
    wishlist.add({ ...product, id: 'quote-only', priceCents: null });
    const fixture = TestBed.createComponent(Wishlist);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    expect(TestBed.inject(CartService).items()).toEqual([{
      id: product.id, name: product.title, image: product.image,
      url: product.url, price: 180000, quantity: 1,
    }]);
  });

  it('disables the cart action when all favourites are unavailable or quote-only', async () => {
    TestBed.inject(WishlistService).add({ ...product, priceCents: null });
    const fixture = TestBed.createComponent(Wishlist);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
  });
});
