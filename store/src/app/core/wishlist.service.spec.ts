import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCTS } from '../data/products';
import { WishlistService } from './wishlist.service';

describe('WishlistService', () => {
  const key = 'lart-wishlist-v1';
  const product = {
    id: 'table-refectoire', title: 'TABLE REFECTOIRE', image: '/uploads/table.jpg',
    price: '1800 DT', originalPrice: '', priceCents: 180000,
    url: '/boutique/tables/table-refectoire', available: true,
  };

  beforeEach(() => {
    localStorage.removeItem(key);
    TestBed.configureTestingModule({});
  });

  it('starts empty without demonstration favourites', () => {
    expect(TestBed.inject(WishlistService).products()).toEqual([]);
  });

  it('persists real product data and restores it after reloading', () => {
    const wishlist = TestBed.inject(WishlistService);
    wishlist.toggle(product);
    expect(wishlist.has(product.id)).toBe(true);
    TestBed.resetTestingModule();
    const restored = TestBed.inject(WishlistService);
    expect(restored.products()).toEqual([product]);
    restored.toggle(product);
    expect(restored.products()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual([]);
  });

  it('adds idempotently and refreshes the saved snapshot', () => {
    const wishlist = TestBed.inject(WishlistService);
    wishlist.add(product);
    wishlist.add({ ...product, title: 'Updated table' });
    expect(wishlist.ids()).toEqual([product.id]);
    expect(wishlist.products()[0].title).toBe('Updated table');
    wishlist.remove(product.id);
    wishlist.remove(product.id);
    expect(wishlist.products()).toEqual([]);
  });

  it('restores legacy identifiers that have product data', () => {
    localStorage.setItem(key, JSON.stringify([PRODUCTS.woodenSofa.id]));
    expect(TestBed.inject(WishlistService).products()[0]).toMatchObject({
      id: PRODUCTS.woodenSofa.id, title: PRODUCTS.woodenSofa.title,
    });
  });

  it('reports corrupted storage instead of inventing favourites', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem(key, JSON.stringify([{ ...product, priceCents: -1 }]));
    expect(TestBed.inject(WishlistService).products()).toEqual([]);
    expect(warning).toHaveBeenCalled();
    warning.mockRestore();
  });

  it('reports storage failures while retaining the in-memory list', () => {
    const wishlist = TestBed.inject(WishlistService);
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'QuotaExceededError');
    });
    wishlist.add(product);
    expect(wishlist.products()).toEqual([product]);
    expect(warning).toHaveBeenCalled();
    write.mockRestore();
    warning.mockRestore();
  });
});
