import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ApiError, toApiError } from '../api/api-error';
import { LoadStatus } from '../api/load';
import { Category } from '../models/category';
import { CatalogApi } from './catalog.api';

const CACHE_DURATION_MS = 5 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly api = inject(CatalogApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly categoryState = signal<Category[]>([]);
  private readonly statusState = signal<LoadStatus | 'idle'>('idle');
  private readonly errorState = signal<ApiError | undefined>(undefined);
  private loadedAt = 0;
  private request?: Subscription;

  readonly categories = this.categoryState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();

  load(): void {
    if (this.status() === 'loading') return;
    if (this.status() === 'success' && Date.now() - this.loadedAt < CACHE_DURATION_MS) return;
    this.reload();
  }

  reload(): void {
    this.request?.unsubscribe();
    this.statusState.set('loading');
    this.errorState.set(undefined);
    this.categoryState.set([]);
    this.request = this.api.categories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (categories) => {
        this.categoryState.set(categories);
        this.loadedAt = Date.now();
        this.statusState.set('success');
      },
      error: (error: unknown) => {
        this.errorState.set(toApiError(error));
        this.statusState.set('error');
      },
    });
  }
}
