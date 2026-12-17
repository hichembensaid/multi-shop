import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Checkout } from './checkout';
import { CartService } from '../../core/cart.service';
import { ContentApi } from '../../core/data/content.api';
import { SiteSettingsService } from '../../core/data/site-settings.service';

describe('Checkout', () => {
  const currency = signal('DT');
  beforeEach(() => {
    currency.set('DT');
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Checkout],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ContentApi, useValue: { pageSlugs: () => of([]) } },
        { provide: SiteSettingsService, useValue: { currency, data: () => null } }],
    });
  });

  async function setup() {
    const cart = TestBed.inject(CartService);
    cart.add({ id: 'meuble', name: 'Meuble', price: 10000, image: '/uploads/meuble.jpg' });
    const fixture = TestBed.createComponent(Checkout);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    for (const [selector, value] of [
      ['#orderName', 'Test Client'], ['#orderPhone', '97603211'], ['#orderCity', 'Tunis'], ['#orderAddress', '1 rue Test'],
    ]) {
      const input = root.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const select = root.querySelector<HTMLSelectElement>('#orderGovernorate')!;
    select.value = 'Tunis';
    select.dispatchEvent(new Event('change'));
    root.querySelector<HTMLInputElement>('#orderTerms')!.click();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    return { cart, fixture, root, navigate, http: TestBed.inject(HttpTestingController) };
  }

  it('updates displayed amounts after settings load without changing the order payload', async () => {
    const { cart, fixture, root, http } = await setup();
    expect(root.querySelector('.checkout-total-row strong')!.textContent).toBe('100,00 DT');
    currency.set('EUR');
    await fixture.whenStable();
    expect(root.querySelector('.checkout-line small')!.textContent).toBe('100,00 EUR × 1');
    expect(root.querySelector('.checkout-line strong')!.textContent).toBe('100,00 EUR');
    expect(root.querySelector('.checkout-total-row strong')!.textContent).toBe('100,00 EUR');
    expect(cart.subtotal()).toBe(10000);
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne('/api/storefront/orders');
    expect(request.request.body).toEqual({
      requestId: expect.any(String),
      customer: { fullName: 'Test Client', phone: '97603211', email: '' },
      shipping: { governorate: 'Tunis', city: 'Tunis', address: '1 rue Test', note: '' },
      terms: true,
      items: [{ id: 'meuble', price: 10000, quantity: 1 }],
    });
    request.flush({ data: { id: 'CMD-test', createdAt: '2026-12-06T12:00:00Z', total: 10000 } });
    await fixture.whenStable();
    expect(cart.lastOrder()?.total).toBe(10000);
    http.verify();
  });

  it('waits for server persistence before showing confirmation and disables repeat submissions', async () => {
    const { cart, fixture, root, navigate, http } = await setup();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    http.expectOne('/api/storefront/orders').flush({ data: {
      id: 'CMD-test', createdAt: '2026-12-06T12:00:00Z', total: 10000,
    } });
    await fixture.whenStable();
    expect(cart.count()).toBe(0);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/commande-confirmee'));
    http.verify();
  });

  it('shows API errors, preserves inputs and allows retrying instead of showing confirmation', async () => {
    const { cart, fixture, root, navigate, http } = await setup();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne('/api/storefront/orders').flush({ error: { message: 'Le prix a change.' } }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('Le prix a change.');
    expect(root.querySelector<HTMLInputElement>('#orderName')!.value).toBe('Test Client');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    expect(cart.count()).toBe(1);
    expect(navigate).not.toHaveBeenCalled();
    http.verify();
  });

  it('rejects whitespace-only required fields before calling the API', async () => {
    const { root, fixture, http } = await setup();
    const name = root.querySelector<HTMLInputElement>('#orderName')!;
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('corriger');
    http.expectNone('/api/storefront/orders');
  });

  it('sends optional identifiers and preserves them in the local confirmation', async () => {
    const { root, fixture, cart, http } = await setup();
    for (const [selector, value] of [['#orderFiscalId', ' 1234567/A/M/000 '], ['#orderCin', '00123456']]) {
      const input = root.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne('/api/storefront/orders');
    expect(request.request.body).toMatchObject({ fiscalId: '1234567/A/M/000', cin: '00123456' });
    request.flush({ data: { id: 'CMD-test', createdAt: '2026-12-06T12:00:00Z', total: 10000 } });
    await fixture.whenStable();
    expect(cart.lastOrder()).toMatchObject({ fiscalId: '1234567/A/M/000', cin: '00123456' });
    expect(JSON.parse(localStorage.getItem('hbsbase-last-order-v2')!)).toMatchObject({ cin: '00123456' });
    http.verify();
  });

  it('omits blank optional identifiers and still accepts the order', async () => {
    const { root, fixture, http } = await setup();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne('/api/storefront/orders');
    expect(request.request.body.fiscalId).toBeUndefined();
    expect(request.request.body.cin).toBeUndefined();
    request.flush({ data: { id: 'CMD-test', createdAt: '2026-12-06T12:00:00Z', total: 10000 } });
    await fixture.whenStable();
    http.verify();
  });

  it.each(['1234567', '123456789', 'abcdefgh'])('rejects an invalid optional CIN: %s', async cin => {
    const { root, fixture, http } = await setup();
    const input = root.querySelector<HTMLInputElement>('#orderCin')!;
    input.value = cin;
    input.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(root.querySelector('.invalid-feedback')!.textContent).toContain('8 chiffres');
    http.expectNone('/api/storefront/orders');
  });
});
