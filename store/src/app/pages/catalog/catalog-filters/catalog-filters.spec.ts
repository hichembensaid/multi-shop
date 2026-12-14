import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogQuery } from '../../../core/catalog-query';
import { SiteSettingsService } from '../../../core/data/site-settings.service';
import { CatalogFilters } from './catalog-filters';

describe('CatalogFilters currency display', () => {
  it('updates labels without changing selected price bounds or emitted filters', async () => {
    const currency = signal('DT');
    TestBed.configureTestingModule({
      imports: [CatalogFilters],
      providers: [provideRouter([]), { provide: SiteSettingsService, useValue: { currency } }],
    });
    const fixture = TestBed.createComponent(CatalogFilters);
    const query: CatalogQuery = {
      cat: '', sub: [], min: 100, max: 300, rating: 0, q: '', sort: '', page: 1,
    };
    fixture.componentRef.setInput('categories', []);
    fixture.componentRef.setInput('query', query);
    fixture.componentRef.setInput('total', 1);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('input[name="rating"]')).toBeNull();
    expect(root.textContent).not.toContain('Note minimum');
    expect(root.querySelector('.filter-chip-button.is-active')!.textContent).toBe('100 – 300 DT');
    currency.set('EUR');
    await fixture.whenStable();
    expect(Array.from(root.querySelectorAll('.filter-price-input span'), el => el.textContent))
      .toEqual(['EUR', 'EUR']);
    expect(Array.from(root.querySelectorAll('.filter-chip-button'), el => el.textContent))
      .toEqual(['Moins de 100 EUR', '100 – 300 EUR', '300 – 800 EUR', 'Plus de 800 EUR']);
    expect(root.querySelector('.filter-chip-button.is-active')!.textContent).toBe('100 – 300 EUR');
    expect(root.querySelector<HTMLInputElement>('#filter-price-min')!.value).toBe('100');
    expect(root.querySelector<HTMLInputElement>('#filter-price-max')!.value).toBe('300');
    let emitted: unknown;
    fixture.componentInstance.apply.subscribe(value => { emitted = value; });
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(emitted).toEqual({ cat: '', sub: [], min: 100, max: 300, rating: 0 });
  });
});
