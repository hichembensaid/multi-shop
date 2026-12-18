import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ContentApi } from './data/content.api';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Accepte un segment unique correspondant à une page de contenu existante et active (hors routes statiques). */
export const contentPageCanMatch: CanMatchFn = (_route, segments) => {
  const slug = segments.length === 1 ? segments[0].path : '';
  if (!SLUG.test(slug)) return false;
  return inject(ContentApi).page(slug).pipe(map(() => true), catchError(() => of(false)));
};
