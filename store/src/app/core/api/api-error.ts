import { HttpErrorResponse } from '@angular/common/http';

export type ApiErrorKind = 'network' | 'timeout' | 'not-found' | 'rate-limited' | 'client' | 'server';

/** Erreur normalisée : ne contient ni URL complète, ni corps de requête, ni données personnelles. */
export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Une nouvelle tentative a un sens (coupure, timeout, 5xx). */
  get retryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'server';
  }
}

const MESSAGES: Record<ApiErrorKind, string> = {
  network: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
  timeout: 'Le serveur met trop de temps à répondre.',
  'not-found': 'Contenu introuvable.',
  'rate-limited': 'Trop de requêtes, réessayez dans un instant.',
  client: 'La requête a été refusée.',
  server: 'Le service est momentanément indisponible.',
};

export function toApiError(error: unknown, exposeValidationMessage = false): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error && error.name === 'TimeoutError') return new ApiError('timeout', 0, MESSAGES.timeout);
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  const kind: ApiErrorKind =
    status === 0 ? 'network' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : status >= 500 ? 'server' : 'client';
  if (exposeValidationMessage && error instanceof HttpErrorResponse && (status === 400 || status === 409)) {
    const message: unknown = error.error?.error?.message;
    if (typeof message === 'string' && message.length <= 500) return new ApiError(kind, status, message);
  }
  return new ApiError(kind, status, MESSAGES[kind]);
}
