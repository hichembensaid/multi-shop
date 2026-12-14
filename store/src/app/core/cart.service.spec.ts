import { TestBed } from '@angular/core/testing';
import { CartService, formatCents } from './cart.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApiError } from './api/api-error';

describe('formatCents', () => {
  it('preserves DT by default and the existing amount formatting', () => {
    expect(formatCents(0)).toBe('0,00 DT');
    expect(formatCents(799)).toBe('7,99 DT');
    expect(formatCents(180000)).toBe('1800,00 DT');
    expect(formatCents(799, undefined)).toBe('7,99 DT');
  });

  it('changes only the display currency, without converting cents', () => {
    expect(formatCents(799, 'EUR')).toBe('7,99 EUR');
    expect(formatCents(180000, 'USD')).toBe('1800,00 USD');
  });
});

describe('CartService', () => {
  let cart: CartService;
  let http: HttpTestingController;
  const providers = [provideHttpClient(), provideHttpClientTesting()];
  const details = {
    customer: { fullName: 'Test Client', phone: '97 603 211', email: '' },
    shipping: { governorate: 'Tunis', city: 'Tunis', address: '1 rue Test', note: '' },
  };
  const product = { id: 'meuble', name: 'Meuble', image: '/uploads/product/meuble.jpg', price: 180000, url: '/salons/meuble' };
  const receipt = { id: 'CMD-server-reference', createdAt: '2026-12-06T12:00:00.000Z', total: 180000 };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers });
    cart = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts with an empty cart, not demonstration products', () => {
    expect(cart.items()).toEqual([]);
    expect(cart.subtotal()).toBe(0);
  });

  it('adds, updates and removes lines', () => {
    const before = cart.count();
    cart.add(
      { id: 'test-item', name: 'Test', image: 'assets/img/product/1.png', price: 1000 },
      2,
    );
    expect(cart.count()).toBe(before + 2);
    cart.setQuantity('test-item', 5);
    expect(cart.count()).toBe(before + 5);
    cart.remove('test-item');
    expect(cart.count()).toBe(before);
  });

  it('restores product images received from Strapi after reloading the service', () => {
    cart.add({ id: 'real-product', name: 'Meuble', image: '/uploads/product/meuble.jpg', price: 180000, url: '/salons/meuble' });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    expect(TestBed.inject(CartService).items().find((item) => item.id === 'real-product'))
      .toMatchObject({ image: '/uploads/product/meuble.jpg', price: 180000, quantity: 1, url: '/salons/meuble' });
  });

  it('submits only identifiers, quantities and expected prices without admin credentials', async () => {
    cart.add(product);
    const pending = cart.placeOrder(details);
    const request = http.expectOne('/api/storefront/orders');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.body).toMatchObject({ ...details, terms: true, items: [{ id: 'meuble', price: 180000, quantity: 1 }] });
    expect(request.request.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(cart.items()).toHaveLength(1);
    expect(cart.submitting()).toBe(true);
    request.flush({ data: receipt });
    expect(await pending).toMatchObject({ ...receipt, ...details, items: [{ ...product, quantity: 1 }] });
    expect(cart.items()).toEqual([]);
    expect(cart.submitting()).toBe(false);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    expect(TestBed.inject(CartService).lastOrder()?.id).toBe(receipt.id);
  });

  it('preserves the cart after a server error and reuses the request key after reload', async () => {
    cart.add(product);
    const pending = cart.placeOrder(details);
    const failed = expect(pending).rejects.toBeInstanceOf(ApiError);
    const first = http.expectOne('/api/storefront/orders');
    const key = first.request.body.requestId;
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    await failed;
    expect(cart.count()).toBe(1);
    expect(cart.lastOrder()).toBeNull();
    expect(cart.submitting()).toBe(false);
    http.verify();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    cart = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
    const retry = cart.placeOrder(details);
    const second = http.expectOne('/api/storefront/orders');
    expect(second.request.body.requestId).toBe(key);
    second.flush({ data: receipt });
    await retry;
    cart.add(product);
    const next = cart.placeOrder(details);
    const third = http.expectOne('/api/storefront/orders');
    expect(third.request.body.requestId).not.toBe(key);
    third.flush({ data: receipt });
    await next;
  });

  it('prevents double submission and preserves additions during the request', async () => {
    cart.add(product);
    const pending = cart.placeOrder(details);
    await expect(cart.placeOrder(details)).rejects.toThrow('en cours');
    cart.add(product);
    cart.add({ ...product, id: 'another' });
    http.expectOne('/api/storefront/orders').flush({ data: receipt });
    await pending;
    expect(cart.items().map(({ id, quantity }) => ({ id, quantity }))).toEqual([
      { id: 'meuble', quantity: 1 }, { id: 'another', quantity: 1 },
    ]);
  });

  it('surfaces catalog validation errors without clearing the cart or retrying the write', async () => {
    cart.add(product);
    const pending = cart.placeOrder(details);
    const failed = expect(pending).rejects.toThrow('Quantite indisponible');
    http.expectOne('/api/storefront/orders').flush({ error: { message: 'Quantite indisponible' } }, { status: 400, statusText: 'Bad Request' });
    await failed;
    expect(cart.items()).toHaveLength(1);
  });

  it('does not treat a malformed response or an empty cart as a successful order', async () => {
    await expect(cart.placeOrder(details)).rejects.toThrow('vide');
    cart.add(product);
    const pending = cart.placeOrder(details);
    const failed = expect(pending).rejects.toThrow('confirmation');
    http.expectOne('/api/storefront/orders').flush({ data: {} });
    await failed;
    expect(cart.items()).toHaveLength(1);
    expect(cart.lastOrder()).toBeNull();
  });
});
