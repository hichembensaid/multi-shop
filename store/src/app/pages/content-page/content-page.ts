import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SiteSeoService } from '../../core/site-seo.service';
import { ActivatedRoute } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, Subject, switchMap } from 'rxjs';
import { PageHeaderService } from '../../core/page-header.service';
import { ApiError, toApiError } from '../../core/api/api-error';
import { StaticPage } from '../../core/api/strapi-mappers';
import { StrapiBlockNode } from '../../core/api/strapi.types';
import { ContentApi } from '../../core/data/content.api';
import { StrapiBlocks } from '../../shared/strapi-blocks/strapi-blocks';
import { PageSections } from '../../shared/page-sections/page-sections';
import { Status } from '../status/status';

type PageState = { status: 'loading' } | { status: 'success'; page: StaticPage } | { status: 'error'; error: ApiError };
type PagePart = { node: StrapiBlockNode; answer?: StrapiBlockNode[]; group: number };

@Component({
  selector: 'app-content-page',
  imports: [StrapiBlocks, PageSections, Status],
  templateUrl: './content-page.html',
  styles: `
    :host { display: block; }
    article { overflow-wrap: anywhere; }
    .cms-question { margin-block: .75rem; border-bottom: 1px solid var(--color-border, #dee2e6); padding-block: .75rem; }
    .cms-question summary { cursor: pointer; color: var(--color-heading); font-weight: 600; }
    .cms-answer { padding-block-start: 1rem; }
  `,
  host: { class: 'page-information page-legal' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ContentApi);
  private readonly seo = inject(SiteSeoService);
  private readonly pageHeader = inject(PageHeaderService);
  private readonly refresh = new Subject<void>();
  protected readonly state = toSignal(combineLatest([this.route.data, this.route.params]).pipe(
    map(([data, params]) => {
      const slug: unknown = data['pageSlug'] ?? params['slug'];
      if (typeof slug !== 'string' || !slug) throw new Error('La route doit définir le slug de la page Strapi.');
      return slug;
    }),
    switchMap(slug => this.refresh.pipe(
      startWith(undefined),
      switchMap(() => this.api.page(slug).pipe(
        map((page): PageState => ({ status: 'success', page })),
        catchError((error: unknown) => of<PageState>({ status: 'error', error: toApiError(error) })),
        startWith<PageState>({ status: 'loading' }),
      )),
    )),
  ), { initialValue: { status: 'loading' } satisfies PageState });

  protected readonly page = computed(() => {
    const state = this.state();
    return state.status === 'success' ? state.page : null;
  });
  protected readonly hasHeading = computed(() => {
    const page = this.page();
    const nodes = page?.sections.length
      ? page.sections.flatMap(section => section.type === 'richtext' && Array.isArray(section.data['content']) ? section.data['content'] as StrapiBlockNode[] : [])
      : page?.content ?? [];
    return nodes.some(node => node.type === 'heading' && node.level === 1);
  });
  protected readonly parts = computed<PagePart[]>(() => {
    const page = this.page();
    const parts: PagePart[] = [];
    let group = 0;
    for (const node of page?.content ?? []) {
      const question = page?.slug === 'aide' && node.type === 'heading' && node.level === 3;
      const previous = parts.at(-1);
      if (node.type === 'heading' && (node.level ?? 1) <= 2) group++;
      if (!question && previous?.answer && !(node.type === 'heading' && (node.level ?? 1) <= 3)) {
        previous.answer.push(node);
      } else {
        parts.push({ node, group, ...(question ? { answer: [] } : {}) });
      }
    }
    return parts;
  });

  constructor() {
    effect(onCleanup => {
      const page = this.page();
      if (page && !this.route.snapshot.data['pageSlug']) {
        onCleanup(this.pageHeader.set({ title: page.title, back: '/', crumbs: [{ label: 'Accueil', link: '/' }, { label: page.title, link: '' }] }));
      }
    });
    effect(onCleanup => {
      const page = this.page();
      if (page) onCleanup(this.seo.setPage({
        title: page.metaTitle || page.title,
        exactTitle: Boolean(page.metaTitle),
        description: page.metaDescription,
      }));
    });
  }

  protected retry(): void {
    this.refresh.next();
  }
}
