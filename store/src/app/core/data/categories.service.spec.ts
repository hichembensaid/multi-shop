import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoriesService } from './categories.service';

const root = { id: 1, documentId: 'root', slug: 'bureaux', name: 'Bureaux', sortOrder: 2 };
const child = { id: 2, documentId: 'child', slug: 'bureau-direction', name: 'Direction', parent: root };
const endpoint = '/api/storefront/categories';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CategoriesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('loads the whole tree once without admin credentials and shares the cached result', () => {
    expect(service.status()).toBe('idle');
    service.load();
    service.load();
    expect(service.status()).toBe('loading');
    const request = http.expectOne(endpoint);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({ data: [child, root] });
    expect(service.status()).toBe('success');
    expect(service.categories()).toEqual([{
      slug: 'bureaux', label: 'Bureaux', description: '', icon: 'ti-layout-grid',
      subs: [{ slug: 'bureau-direction', label: 'Direction', description: '' }],
    }]);
    expect(TestBed.inject(CategoriesService)).toBe(service);
    service.load();
    http.expectNone(endpoint);
  });

  it('refreshes expired data and supports explicit invalidation', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    service.load();
    http.expectOne(endpoint).flush({ data: [root] });
    now.mockReturnValue(1000 + 5 * 60 * 1000);
    service.load();
    expect(service.categories()).toEqual([]);
    http.expectOne(endpoint).flush({ data: [root, child] });
    service.reload();
    http.expectOne(endpoint).flush({ data: [] });
    expect(service.status()).toBe('success');
    expect(service.categories()).toEqual([]);
  });

  it('surfaces failures without static fallback and allows retry', () => {
    service.load();
    http.expectOne(endpoint).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(service.status()).toBe('error');
    expect(service.error()?.status).toBe(403);
    expect(service.categories()).toEqual([]);
    service.reload();
    expect(service.error()).toBeUndefined();
    http.expectOne(endpoint).flush({ data: [root] });
    expect(service.status()).toBe('success');
  });

  it('cancels the previous request on reload and on destruction', () => {
    service.load();
    const first = http.expectOne(endpoint);
    service.reload();
    expect(first.cancelled).toBe(true);
    const second = http.expectOne(endpoint);
    TestBed.resetTestingModule();
    expect(second.cancelled).toBe(true);
  });
});
