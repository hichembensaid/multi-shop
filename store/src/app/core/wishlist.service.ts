import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Product } from './models/product';
import { PRODUCTS } from '../data/products';

const KEY = 'lart-wishlist-v1';

function isProduct(value: unknown): value is Product {
  return !!value && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string' && value.id.length > 0
    && 'title' in value && typeof value.title === 'string'
    && 'image' in value && typeof value.image === 'string'
    && 'price' in value && typeof value.price === 'string'
    && 'originalPrice' in value && typeof value.originalPrice === 'string'
    && (!('url' in value) || value.url === undefined
      || (typeof value.url === 'string' && /^\/(?!\/)[^\\]*$/.test(value.url)))
    && (!('priceCents' in value) || value.priceCents === undefined || value.priceCents === null
      || (typeof value.priceCents === 'number' && Number.isInteger(value.priceCents) && value.priceCents >= 0))
    && (!('available' in value) || value.available === undefined || typeof value.available === 'boolean')
    && (!('rating' in value) || value.rating === undefined || typeof value.rating === 'string')
    && (!('reviews' in value) || value.reviews === undefined || typeof value.reviews === 'string')
    && (!('stars' in value) || value.stars === undefined
      || (typeof value.stars === 'number' && Number.isFinite(value.stars)));
}

function snapshot(product: Product): Product {
  const { id, title, image, price, originalPrice, url, priceCents, available, rating, reviews, stars } = product;
  return { id, title, image, price, originalPrice, url, priceCents, available, rating, reviews, stars };
}

/** Favoris côté client (localStorage). Sera remplacé par un appel API plus tard. */
@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly state = signal<Product[]>(this.load());

  readonly products = this.state.asReadonly();
  readonly ids = computed(() => this.state().map((product) => product.id));

  has(id: string): boolean {
    return this.ids().includes(id);
  }

  add(product: Product): void {
    this.state.update((products) => this.has(product.id)
      ? products.map((entry) => entry.id === product.id ? snapshot(product) : entry)
      : [...products, snapshot(product)]);
    this.save();
  }

  remove(id: string): void {
    this.state.update((products) => products.filter((product) => product.id !== id));
    this.save();
  }

  toggle(product: Product): void {
    if (this.has(product.id)) this.remove(product.id);
    else this.add(product);
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state()));
    } catch (error) {
      console.warn('Impossible de sauvegarder les favoris ; ils restent en memoire.', error);
    }
  }

  private load(): Product[] {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return []; // pas de localStorage côté serveur (SSR)
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === null) return [];
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isProduct)) {
        return [...new Map(parsed.map((product) => [product.id, snapshot(product)])).values()];
      }
      // L'ancien format ne conservait que les identifiants des produits de demonstration.
      if (Array.isArray(parsed) && parsed.every((id) => typeof id === 'string')) {
        const products = Object.values(PRODUCTS).filter((product) => parsed.includes(product.id));
        if (parsed.some((id) => !products.some((product) => product.id === id))) {
          console.warn('Certains anciens favoris ne peuvent pas etre restaures sans les donnees du produit.');
        }
        return products.map(snapshot);
      }
      console.warn('Les favoris enregistres sont invalides.');
      return [];
    } catch (error) {
      console.warn('Impossible de restaurer les favoris.', error);
      return [];
    }
  }
}
