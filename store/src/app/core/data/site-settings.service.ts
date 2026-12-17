import { computed, DestroyRef, inject, Injectable, Injector, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ApiError, toApiError } from '../api/api-error';
import { SiteSettings } from '../api/strapi-mappers';
import { ContentApi } from './content.api';

function telephone(value: string | undefined): string {
  return value && /^\+?[\d\s().-]+$/.test(value) ? value.replace(/[^\d+]/g, '') : '';
}

@Injectable({ providedIn: 'root' })
export class SiteSettingsService {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly values = signal<SiteSettings | null>(null);
  private readonly loadStatus = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  private readonly loadError = signal<ApiError | null>(null);
  private request?: Subscription;

  readonly data = this.values.asReadonly();
  readonly status = this.loadStatus.asReadonly();
  readonly error = this.loadError.asReadonly();
  readonly currency = computed(() => this.data()?.currency || 'DT');
  readonly blogEnabled = computed(() => this.data()?.blogEnabled !== false);
  readonly catalogEnabled = computed(() => this.data()?.catalogEnabled !== false);
  readonly reservationEnabled = computed(() => this.data()?.reservationEnabled === true);

  isModuleLinkEnabled(path: string): boolean {
    if (path === '/reservation') return this.reservationEnabled();
    if (path === '/blog') return this.blogEnabled();
    if (path === '/boutique') return this.catalogEnabled();
    return true;
  }
  readonly phoneLink = computed(() => {
    const number = telephone(this.data()?.phone);
    return number ? `tel:${number}` : '';
  });
  readonly phoneSecondaryLink = computed(() => {
    const number = telephone(this.data()?.phoneSecondary);
    return number ? `tel:${number}` : '';
  });
  readonly whatsappLink = computed(() => {
    const number = telephone(this.data()?.whatsapp)?.replace(/^\+|^00/, '');
    return number ? `https://wa.me/${number}` : '';
  });
  readonly emailLink = computed(() => {
    const email = this.data()?.email.trim();
    return email && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email) ? `mailto:${email}` : '';
  });

  load(): void {
    if (this.status() === 'idle') this.reload();
  }

  reload(): void {
    this.request?.unsubscribe();
    this.loadStatus.set('loading');
    this.loadError.set(null);
    this.request = this.injector.get(ContentApi).settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.values.set(settings);
        this.loadStatus.set('success');
      },
      error: (error: unknown) => {
        this.loadError.set(toApiError(error));
        this.loadStatus.set('error');
      },
    });
  }
}
