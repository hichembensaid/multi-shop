import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { Price } from './price';

describe('Price currency display', () => {
  const currency = signal('DT');

  beforeEach(() => {
    currency.set('DT');
    TestBed.configureTestingModule({
      imports: [Price],
      providers: [{ provide: SiteSettingsService, useValue: { currency } }],
    });
  });

  async function setup(price: string, originalPrice: string) {
    const fixture = TestBed.createComponent(Price);
    fixture.componentRef.setInput('price', price);
    fixture.componentRef.setInput('originalPrice', originalPrice);
    fixture.componentRef.setInput('originalClass', 'text-decoration-line-through');
    await fixture.whenStable();
    return fixture;
  }

  it('reactively replaces both DT suffixes while preserving preformatted amounts and inputs', async () => {
    const fixture = await setup('1 234,50 DT', '1499.99 DT');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('p')!.firstChild!.textContent).toBe('1 234,50 DT');
    currency.set('EUR');
    await fixture.whenStable();
    expect(root.querySelector('p')!.firstChild!.textContent).toBe('1 234,50 EUR');
    expect(root.querySelector('span')!.textContent).toBe('1499.99 EUR');
    expect(root.querySelector('span')!.className).toBe('text-decoration-line-through');
    expect(fixture.componentInstance.price()).toBe('1 234,50 DT');
    expect(fixture.componentInstance.originalPrice()).toBe('1499.99 DT');
    currency.set('USD');
    await fixture.whenStable();
    expect(root.querySelector('span')!.textContent).toBe('1499.99 USD');
  });

  it.each([
    ['Prix sur demande', ''],
    ['14 .7', '21 EUR'],
    ['DT indisponible', 'USD'],
  ])('leaves non-DT labels intact: %s / %s', async (price, originalPrice) => {
    const fixture = await setup(price, originalPrice);
    currency.set('EUR');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('p')!.firstChild!.textContent).toBe(price);
    expect(root.querySelector('span')?.textContent ?? '').toBe(originalPrice);
  });

  it.each(['', '260 DT', ' 260 DT '])('hides an absent or identical original price: %s', async originalPrice => {
    const fixture = await setup('260 DT', originalPrice);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('p')!.textContent).toBe('260 DT');
    expect(root.querySelector('span')).toBeNull();
  });

  it('reactively hides and restores the original price when inputs change', async () => {
    const fixture = await setup('260 DT', '300 DT');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('span')!.textContent).toBe('300 DT');
    fixture.componentRef.setInput('price', '300 DT');
    await fixture.whenStable();
    expect(root.querySelector('span')).toBeNull();
    fixture.componentRef.setInput('price', '250 DT');
    await fixture.whenStable();
    expect(root.querySelector('span')!.textContent).toBe('300 DT');
  });

  it('preserves whitespace and treats the configured suffix as literal text', async () => {
    const fixture = await setup('7.99 DT  ', '11,49 DT');
    currency.set('$&');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('p')!.firstChild!.textContent).toBe('7.99 $&  ');
    expect(root.querySelector('span')!.textContent).toBe('11,49 $&');
  });
});
