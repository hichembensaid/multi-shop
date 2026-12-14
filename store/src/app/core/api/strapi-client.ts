import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, retry, throwError, timeout } from 'rxjs';
import { API_CONFIG } from './api-config';
import { toApiError } from './api-error';
import { buildParams, StrapiQuery } from './strapi-query';
import { Page, StrapiList, StrapiOne } from './strapi.types';

const REQUEST_TIMEOUT_MS = 10_000;

/** Accès public à Strapi, sans cookie ni jeton. */
@Injectable({ providedIn: 'root' })
export class StrapiClient {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  list<T>(path: string, query?: StrapiQuery): Observable<Page<T>> {
    return this.get<StrapiList<T>>(path, query).pipe(
      map((response) => ({
        items: response.data ?? [],
        pagination: response.meta?.pagination ?? { page: 1, pageSize: response.data?.length ?? 0, pageCount: 1, total: response.data?.length ?? 0 },
      })),
    );
  }

  one<T>(path: string, query?: StrapiQuery): Observable<T> {
    return this.get<StrapiOne<T>>(path, query).pipe(map((response) => response.data));
  }

  post<T>(path: string, body: unknown): Observable<T> {
    const url = `${this.config.apiUrl}/${path.split('/').map(encodeURIComponent).join('/')}`;
    // Never automatically retry a write; checkout retains its idempotency key.
    return this.http.post<StrapiOne<T>>(url, body, { withCredentials: false }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      map((response) => response.data),
      catchError((error: unknown): Observable<never> => throwError(() => toApiError(error, true))),
    );
  }

  private get<R>(path: string, query?: StrapiQuery): Observable<R> {
    const url = `${this.config.apiUrl}/${path.split('/').map(encodeURIComponent).join('/')}`;
    return this.http.get<R>(url, { params: buildParams(query), withCredentials: false }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      retry({ count: 1, delay: (error) => (toApiError(error).retryable ? [error] : throwError(() => error)) }),
      catchError((error: unknown): Observable<never> => throwError(() => toApiError(error))),
    );
  }
}
