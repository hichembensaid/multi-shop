import { Signal, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiError, toApiError } from './api-error';

export type LoadStatus = 'loading' | 'success' | 'error';

export interface Loadable<T> {
  readonly status: Signal<LoadStatus>;
  readonly data: Signal<T | undefined>;
  readonly error: Signal<ApiError | undefined>;
  reload(): void;
}

/**
 * Expose une requête en signaux { status, data, error } pour les composants.
 * `source` est ré-exécutée à chaque `reload()` ; la réponse précédente est ignorée si une nouvelle requête démarre.
 */
export function load<T>(source: () => Observable<T>): Loadable<T> {
  const status = signal<LoadStatus>('loading');
  const data = signal<T | undefined>(undefined);
  const error = signal<ApiError | undefined>(undefined);
  let current: { unsubscribe(): void } | undefined;

  const run = () => {
    current?.unsubscribe();
    status.set('loading');
    error.set(undefined);
    current = source().subscribe({
      next: (value) => {
        data.set(value);
        status.set('success');
      },
      error: (e: unknown) => {
        error.set(toApiError(e));
        status.set('error');
      },
    });
  };
  run();
  return { status: status.asReadonly(), data: data.asReadonly(), error: error.asReadonly(), reload: run };
}
