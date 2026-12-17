import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OrdersApi } from './data/orders.api';

export interface CartItem {
  id: string;
  name: string;
  /** Prix unitaire en centimes. */
  price: number;
  image: string;
  url?: string;
  quantity: number;
}

export interface Order {
  id: string;
  createdAt: string;
  customer: { fullName: string; phone: string; email: string };
  shipping: { governorate: string; city: string; address: string; note: string };
  fiscalId?: string;
  cin?: string;
  items: CartItem[];
  total: number;
}

export type OrderDetails = Pick<Order, 'customer' | 'shipping' | 'fiscalId' | 'cin'>;

const CART_KEY = 'hbsbase-cart-v1';
const ORDER_KEY = 'hbsbase-last-order-v2';
const REQUEST_KEY = 'hbsbase-order-request-v1';
const MAX_QUANTITY = 99;

export function formatCents(cents: number, currency = 'DT'): string {
  return `${(cents / 100).toFixed(2).replace('.', ',')} ${currency}`;
}

function isValid(item: unknown): item is CartItem {
  const i = item as CartItem;
  return (
    !!i &&
    typeof i.id === 'string' &&
    typeof i.name === 'string' &&
    Number.isInteger(i.price) &&
    i.price >= 0 &&
    Number.isInteger(i.quantity) &&
    i.quantity > 0 &&
    i.quantity <= MAX_QUANTITY &&
    (i.url === undefined || (typeof i.url === 'string' && /^\/(?!\/)[^\\]*$/.test(i.url))) &&
    typeof i.image === 'string' &&
    /^(?:assets\/img\/(?:product|core-img)\/[\w.-]+|\/uploads\/[^\s]+|https?:\/\/[^\s]+)$/.test(i.image)
  );
}

/** Panier local ; seules les commandes confirmees par Strapi le vident. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly orders = inject(OrdersApi);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<CartItem[]>(this.load());

  readonly items = this.state.asReadonly();
  readonly count = computed(() => this.state().reduce((sum, item) => sum + item.quantity, 0));
  readonly subtotal = computed(() => this.state().reduce((sum, item) => sum + item.price * item.quantity, 0));
  readonly lastOrder = signal<Order | null>(this.loadOrder());
  readonly submitting = signal(false);

  add(item: Omit<CartItem, 'quantity'>, quantity = 1): void {
    this.update((items) => {
      const existing = items.find((i) => i.id === item.id);
      return existing
        ? items.map((i) => (i === existing ? { ...i, quantity: Math.min(MAX_QUANTITY, i.quantity + quantity) } : i))
        : [...items, { ...item, quantity: Math.min(MAX_QUANTITY, quantity) }];
    });
  }

  setQuantity(id: string, quantity: number): void {
    const value = Math.max(1, Math.min(MAX_QUANTITY, Math.floor(quantity) || 1));
    this.update((items) => items.map((i) => (i.id === id ? { ...i, quantity: value } : i)));
  }

  remove(id: string): void {
    this.update((items) => items.filter((i) => i.id !== id));
  }

  async placeOrder(details: OrderDetails): Promise<Order> {
    if (this.submitting()) throw new Error('Une commande est deja en cours d\'envoi.');
    const items = this.state().map((item) => ({ ...item }));
    if (!items.length) throw new Error('Votre panier est vide.');
    const fingerprint = JSON.stringify({ ...details, items: items.map(({ id, price, quantity }) => ({ id, price, quantity })) });
    const requestId = this.requestId(fingerprint);
    this.submitting.set(true);
    try {
      const receipt = await firstValueFrom(this.orders.place(requestId, details, items));
      const order: Order = { ...receipt, ...details, items };
      this.lastOrder.set(order);
      this.write(ORDER_KEY, order);
      this.pendingRequest = null;
      this.write(REQUEST_KEY, null);
      // Preserve products added while the request was in flight.
      this.update((current) => current.flatMap((item) => {
        const ordered = items.find((line) => line.id === item.id);
        if (!ordered) return [item];
        return item.quantity > ordered.quantity ? [{ ...item, quantity: item.quantity - ordered.quantity }] : [];
      }));
      return order;
    } finally {
      this.submitting.set(false);
    }
  }

  private pendingRequest: { fingerprint: string; requestId: string } | null = null;

  /** localStorage n'existe pas côté serveur (SSR). */
  private get storage(): Storage | null {
    return this.browser ? localStorage : null;
  }


  private requestId(fingerprint: string): string {
    if (!this.pendingRequest) {
      try {
        const saved: unknown = JSON.parse(this.storage?.getItem(REQUEST_KEY) ?? 'null');
        if (saved && typeof saved === 'object' && 'fingerprint' in saved && 'requestId' in saved
          && typeof saved.fingerprint === 'string' && typeof saved.requestId === 'string'
          && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.requestId)) {
          this.pendingRequest = { fingerprint: saved.fingerprint, requestId: saved.requestId };
        }
      } catch (error) {
        console.warn('Impossible de restaurer la reference de commande.', error);
      }
    }
    if (this.pendingRequest?.fingerprint !== fingerprint) {
      this.pendingRequest = { fingerprint, requestId: crypto.randomUUID() };
      this.write(REQUEST_KEY, this.pendingRequest);
    }
    return this.pendingRequest.requestId;
  }

  private update(change: (items: CartItem[]) => CartItem[]): void {
    this.state.update(change);
    this.write(CART_KEY, this.state());
  }

  private load(): CartItem[] {
    try {
      const saved = this.storage?.getItem(CART_KEY);
      if (saved == null) {
        return [];
      }
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isValid)) return parsed;
      console.warn('Le panier enregistre est invalide.');
      return [];
    } catch (error) {
      console.warn('Impossible de restaurer le panier.', error);
      return [];
    }
  }

  private loadOrder(): Order | null {
    try {
      const parsed = JSON.parse(this.storage?.getItem(ORDER_KEY) ?? 'null') as Order | null;
      return parsed && Array.isArray(parsed.items) && parsed.customer && parsed.shipping ? parsed : null;
    } catch (error) {
      console.warn('Impossible de restaurer la derniere commande.', error);
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage?.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn('Le stockage local est indisponible ; les donnees restent en memoire.', error);
    }
  }
}
