import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, Subscription } from 'rxjs';
import { ApiError, toApiError } from '../api/api-error';
import { LoadStatus } from '../api/load';
import { CONTENT_PAGES } from '../content-pages';
import { ContentApi } from './content.api';

const PAGE_SLUGS = new Set<string>(CONTENT_PAGES.map(page => page.slug));

@Injectable({ providedIn: 'root' })
export class PageVisibilityService {
  private readonly api = inject(ContentApi);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly slugs = signal<ReadonlySet<string>>(new Set());
  private readonly statusState = signal<LoadStatus | 'idle'>('idle');
  private readonly errorState = signal<ApiError | undefined>(undefined);
  private request?: Subscription;

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();

  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.refresh());
    const view = this.document.defaultView;
    if (view) fromEvent(view, 'focus').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    this.refresh();
  }

  /** `document.baseURI` n'est pas implémenté par le DOM serveur (SSR) : repli sur la racine du site (<base href="/">). */
  private get baseUri(): string {
    try {
      return this.document.baseURI;
    } catch {
      return 'http://localhost/';
    }
  }

  isVisible(href: string): boolean {
    const baseUri = this.baseUri;
    if (!URL.canParse(href, baseUri)) return true;
    const url = new URL(href, baseUri);
    if (url.origin !== new URL(baseUri).origin) return true;
    const basePath = new URL('.', baseUri).pathname;
    const path = url.pathname.startsWith(basePath) ? `/${url.pathname.slice(basePath.length)}` : url.pathname;
    const segments = this.router.parseUrl(path.replace(/\/+$/, '')).root.children['primary']?.segments;
    if (segments?.length !== 1 || !PAGE_SLUGS.has(segments[0].path)) return true;
    return this.slugs().has(segments[0].path);
  }

  refresh(): void {
    if (this.status() === 'loading') return;
    this.request?.unsubscribe();
    this.statusState.set('loading');
    this.errorState.set(undefined);
    this.request = this.api.pageSlugs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: slugs => {
        this.slugs.set(new Set(slugs));
        this.statusState.set('success');
      },
      error: (error: unknown) => {
        this.slugs.set(new Set());
        this.errorState.set(toApiError(error));
        this.statusState.set('error');
      },
    });
  }
}
