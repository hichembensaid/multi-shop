import { TestBed } from '@angular/core/testing';
import { DefaultUrlSerializer, NavigationEnd, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/api-error';
import { CONTENT_PAGES } from '../content-pages';
import { ContentApi } from './content.api';
import { PageVisibilityService } from './page-visibility.service';

function setup(response: Observable<string[]> = of(['a-propos'])) {
  const events = new Subject<NavigationEnd>();
  const pageSlugs = vi.fn<ContentApi['pageSlugs']>().mockReturnValue(response);
  TestBed.configureTestingModule({
    providers: [
      { provide: ContentApi, useValue: { pageSlugs } },
      { provide: Router, useValue: { events, parseUrl: (url: string) => new DefaultUrlSerializer().parse(url) } },
    ],
  });
  return { service: TestBed.inject(PageVisibilityService), pageSlugs, events };
}

describe('PageVisibilityService', () => {
  it('loads once, hides unknown CMS visibility and leaves other destinations alone', () => {
    const { service, pageSlugs } = setup(new Subject<string[]>());
    expect(pageSlugs).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe('loading');
    for (const { slug } of CONTENT_PAGES) expect(service.isVisible(`/${slug}`)).toBe(false);
    for (const url of ['/', '/boutique', '/contact', '/bureaux/direction', 'https://example.com/cgv', 'mailto:a@b.fr']) {
      expect(service.isVisible(url), url).toBe(true);
    }
  });

  it('recognizes query strings, fragments, trailing slashes and same-origin absolute links', () => {
    const { service } = setup(of(['a-propos']));
    for (const url of ['/a-propos', '/a-propos/?from=menu#titre', `${document.location.origin}/a-propos`]) {
      expect(service.isVisible(url), url).toBe(true);
    }
    for (const url of ['/cgv', '/cgv/?from=menu#titre', '/cgv;from=menu', '/%63gv', `${document.location.origin}/cgv`]) {
      expect(service.isVisible(url), url).toBe(false);
    }
  });

  it('refreshes after navigation and keeps the previous result only while reloading', () => {
    const { service, pageSlugs, events } = setup();
    const response = new Subject<string[]>();
    pageSlugs.mockReturnValue(response);
    events.next(new NavigationEnd(1, '/boutique', '/boutique'));
    expect(pageSlugs).toHaveBeenCalledTimes(2);
    expect(service.status()).toBe('loading');
    expect(service.isVisible('/a-propos')).toBe(true);
    response.next(['cgv']);
    response.complete();
    expect(service.isVisible('/a-propos')).toBe(false);
    expect(service.isVisible('/cgv')).toBe(true);
  });

  it('deduplicates requests while loading and refreshes on returning browser focus', () => {
    const pending = new Subject<string[]>();
    const { service, pageSlugs, events } = setup(pending);
    service.refresh();
    events.next(new NavigationEnd(1, '/panier', '/panier'));
    window.dispatchEvent(new Event('focus'));
    expect(pageSlugs).toHaveBeenCalledTimes(1);
    pending.next(['a-propos']);
    pending.complete();
    pageSlugs.mockReturnValue(of([]));
    window.dispatchEvent(new Event('focus'));
    expect(pageSlugs).toHaveBeenCalledTimes(2);
    expect(service.isVisible('/a-propos')).toBe(false);
  });

  it('hides stale links on failure, exposes the error and allows retrying', () => {
    const { service, pageSlugs } = setup();
    pageSlugs.mockReturnValue(throwError(() => new ApiError('server', 503, 'Service indisponible')));
    service.refresh();
    expect(service.status()).toBe('error');
    expect(service.error()?.message).toBe('Service indisponible');
    expect(service.isVisible('/a-propos')).toBe(false);
    expect(service.isVisible('/contact')).toBe(true);
    pageSlugs.mockReturnValue(of(['a-propos']));
    service.refresh();
    expect(service.status()).toBe('success');
    expect(service.error()).toBeUndefined();
    expect(service.isVisible('/a-propos')).toBe(true);
  });

  it('cleans up focus and navigation subscriptions when destroyed', () => {
    const { pageSlugs, events } = setup();
    TestBed.resetTestingModule();
    window.dispatchEvent(new Event('focus'));
    events.next(new NavigationEnd(1, '/boutique', '/boutique'));
    expect(pageSlugs).toHaveBeenCalledTimes(1);
  });
});
