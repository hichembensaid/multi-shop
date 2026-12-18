import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Sidenav } from './sidenav';

const endpoint = '/api/storefront/categories';
const root = { id: 1, documentId: 'root', slug: 'bureaux', name: 'Bureaux' };

describe('Sidenav categories', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Sidenav],
      providers: [provideRouter([{ path: 'boutique/:parent', component: Sidenav }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.match((req) => req.url === '/api/pages/navigation' || req.url === '/api/navigation');
    http.verify();
  });

  const openMenu = () => {
    const fixture = TestBed.createComponent(Sidenav);
    fixture.detectChanges();
    http.expectNone(endpoint);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture;
  };

  it('loads on first opening, renders real links and toggles only actual subcategories', async () => {
    const fixture = openMenu();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('Chargement des catégories');
    http.expectOne(endpoint).flush({ data: [
      root,
      { id: 2, documentId: 'child', slug: 'direction', name: 'Direction', parent: root },
      { id: 3, documentId: 'other', slug: 'matelas', name: 'Matelas' },
    ] });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelectorAll('.dropdown-trigger-btn')).toHaveLength(1);
    expect(element.querySelector('a[href="/boutique/bureaux"]')?.textContent).toContain('Bureaux');
    expect(Array.from(element.querySelectorAll('a'), (link) => link.getAttribute('href')))
      .toContain('/boutique/bureaux/direction');
    const trigger = element.querySelector<HTMLElement>('.dropdown-trigger-btn')!;
    const children = element.querySelector<HTMLElement>('#sidenav-subs-bureaux')!;
    expect(children.style.display).toBe('none');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(children.style.display).toBe('block');
    element.querySelector<HTMLAnchorElement>('a[href="/boutique/bureaux"]')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(false);
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    http.expectNone(endpoint);
  });

  it('keeps the category tree for the catalog entry and renders configured pages around it', async () => {
    const fixture = openMenu();
    http.match('/api/navigation').forEach((req) => req.flush({ data: { sidenav: [
      { type: 'page', title: 'Notre histoire', url: '/histoire' },
      { type: 'system', key: 'catalog' },
      { type: 'page', title: 'Aide', url: '/aide' },
    ] } }));
    fixture.detectChanges();
    http.expectOne(endpoint).flush({ data: [root] });
    fixture.detectChanges();
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const hrefs = Array.from(element.querySelectorAll('.sidenav-nav a'), (link) => link.getAttribute('href'));
    expect(hrefs).toEqual(['/histoire', '/boutique/bureaux', '/boutique', '/aide']);
    expect(element.querySelectorAll('ul[aria-label="Catégories"]')).toHaveLength(1);
  });

  it('shows no catalog tree when the catalog entry is not selected', () => {
    const fixture = openMenu();
    http.match('/api/navigation').forEach((req) => req.flush({ data: { sidenav: [{ type: 'page', title: 'Aide', url: '/aide' }] } }));
    fixture.detectChanges();
    expect(Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.sidenav-nav a'), (l) => l.getAttribute('href'))).toEqual(['/aide']);
    http.match(endpoint);
  });

  it('shows an error without looping requests and retries on demand', () => {
    const fixture = openMenu();
    http.expectOne(endpoint).flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('refusée');
    http.expectNone(endpoint);
    element.querySelector<HTMLButtonElement>('.offcanvas-body button')!.click();
    http.expectOne(endpoint).flush({ data: [] });
    fixture.detectChanges();
    expect(element.textContent).toContain('Aucune catégorie disponible');
    expect(element.querySelector('a[href="/boutique"]')?.textContent).toContain('Tous les produits');
  });
});
