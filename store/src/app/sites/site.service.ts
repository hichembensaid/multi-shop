import { DOCUMENT } from '@angular/common';
import { Injectable, REQUEST, Type, inject } from '@angular/core';
import { DEFAULT_VIEWS, resolveSite, SiteDefinition, SiteViewName } from './sites';

/** Détermine le site d'après l'hôte (requête SSR ou navigateur) et charge ses feuilles de style. */
@Injectable({ providedIn: 'root' })
export class SiteService {
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });

  readonly site: SiteDefinition = resolveSite(
    this.request?.headers.get('x-forwarded-host') ?? this.request?.headers.get('host') ?? this.document.location?.host,
  );

  /** Variante du site pour cette vue, sinon la vue `default`. */
  loadView(name: SiteViewName): Promise<Type<unknown>> {
    return (this.site.views?.[name] ?? DEFAULT_VIEWS[name])();
  }

  /** Les liens rendus côté serveur sont conservés par le navigateur (pas de doublon). */
  loadStyles(): void {
    const head = this.document.head;
    this.document.documentElement.setAttribute('data-site', this.site.id);
    for (const file of this.site.styles) {
      const href = `/sites/${this.site.id}/${file}`;
      if (head.querySelector(`link[rel="stylesheet"][href="${href}"]`)) continue;
      const link = this.document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      head.appendChild(link);
    }
  }
}
