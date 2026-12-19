import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, PLATFORM_ID, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PageSection } from '../../core/api/strapi-mappers';
import { StrapiBlockNode } from '../../core/api/strapi.types';
import { SiteSeoService } from '../../core/site-seo.service';
import { PageSections } from '../../shared/page-sections/page-sections';

const isSection = (section: unknown): section is PageSection => {
  const value = section as PageSection | null;
  return !!value && typeof value === 'object' && typeof value.id === 'string' && typeof value.type === 'string'
    && !!value.data && typeof value.data === 'object';
};

/**
 * Aperçu d'une page en cours d'édition. Les blocs ne sont jamais lus côté serveur : ils sont envoyés par
 * l'admin via postMessage, uniquement depuis une origine listée dans `environment.adminOrigins`.
 */
@Component({
  selector: 'app-page-preview',
  imports: [PageSections],
  template: `
    <main class="page-content-wrapper">
      <div class="container">
        <article class="privacy-policy-wrapper legal-wrapper py-3">
          @if (received()) {
            @if (!hasHeading()) {<h1 class="h5">{{ title() }}</h1>}
            <app-page-sections [sections]="sections()" />
          } @else {
            <p role="status">En attente de l’aperçu depuis l’administration…</p>
          }
        </article>
      </div>
    </main>
  `,
  styles: ':host { display: block; } article { overflow-wrap: anywhere; }',
  host: { class: 'page-information page-legal' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagePreview {
  protected readonly title = signal('');
  protected readonly sections = signal<PageSection[]>([]);
  protected readonly received = signal(false);
  protected readonly hasHeading = computed(() => this.sections().some(section =>
    section.type === 'richtext' && Array.isArray(section.data['content'])
    && (section.data['content'] as StrapiBlockNode[]).some(node => node.type === 'heading' && node.level === 1)));

  constructor() {
    inject(SiteSeoService).setPage({ title: 'Aperçu', robots: 'noindex, nofollow' });
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const listener = (event: MessageEvent) => {
      if (event.source !== window.parent || !environment.adminOrigins.includes(event.origin)) return;
      const data = event.data as { type?: unknown; title?: unknown; sections?: unknown } | null;
      if (data?.type !== 'page-preview' || !Array.isArray(data.sections)) return;
      this.title.set(typeof data.title === 'string' ? data.title : '');
      this.sections.set(data.sections.filter(isSection));
      this.received.set(true);
    };
    window.addEventListener('message', listener);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('message', listener));
    // Ne contient aucune donnée : l'admin répond en ciblant sa propre origine.
    if (window.parent !== window) window.parent.postMessage({ type: 'page-preview-ready' }, '*');
  }
}
