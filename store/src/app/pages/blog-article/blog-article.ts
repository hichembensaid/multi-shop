import { ChangeDetectionStrategy, Component, computed, effect, inject, RESPONSE_INIT } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { articleJsonLd, breadcrumbJsonLd } from '../../core/seo-jsonld';
import { SiteSeoService } from '../../core/site-seo.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, shareReplay, startWith, Subject, switchMap } from 'rxjs';
import { ApiError, toApiError } from '../../core/api/api-error';
import { BlogApi, BlogEntry } from '../../core/data/blog.api';
import { StrapiBlocks } from '../../shared/strapi-blocks/strapi-blocks';
import { PageHeaderService } from '../../core/page-header.service';

type ArticleState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'success'; article: BlogEntry };
type RelatedState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'success'; posts: BlogEntry[] };

@Component({
  selector: 'app-blog-article',
  imports: [RouterLink, StrapiBlocks],
  templateUrl: './blog-article.html',
  host: { class: 'page-blog-details', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlogArticle {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BlogApi);
  private readonly seo = inject(SiteSeoService);
  private readonly settings = inject(SiteSettingsService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly pageHeader = inject(PageHeaderService);
  private readonly refresh = new Subject<void>();
  private readonly state$ = this.route.paramMap.pipe(
    switchMap((params) =>
      this.refresh.pipe(
        startWith(undefined),
        switchMap(() =>
          this.api.article(params.get('slug') ?? '').pipe(
            map((article): ArticleState => {
              if (article.categorySlug !== params.get('category')) {
                throw new ApiError('not-found', 404, 'Article introuvable dans cette catégorie.');
              }
              return { status: 'success', article };
            }),
            catchError((error: unknown) =>
              of<ArticleState>({ status: 'error', error: toApiError(error) }),
            ),
            startWith<ArticleState>({ status: 'loading' }),
          ),
        ),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  protected readonly state = toSignal(this.state$, {
    initialValue: { status: 'loading' } satisfies ArticleState,
  });
  protected readonly article = computed(() => {
    const state = this.state();
    return state.status === 'success' ? state.article : null;
  });
  protected readonly related = toSignal(
    this.state$.pipe(
      switchMap((state) => {
        if (state.status !== 'success') return of<RelatedState>({ status: 'loading' });
        const article = state.article;
        return this.api
          .articles({ categoryDocumentId: article.categoryDocumentId, pageSize: 4 })
          .pipe(
            map((page): RelatedState => ({
              status: 'success',
              posts: page.items.filter((p) => p.slug !== article.slug).slice(0, 3),
            })),
            catchError((error: unknown) =>
              of<RelatedState>({ status: 'error', error: toApiError(error) }),
            ),
            startWith<RelatedState>({ status: 'loading' }),
          );
      }),
    ),
    { initialValue: { status: 'loading' } satisfies RelatedState },
  );

  constructor() {
    // SSR : vrai 404 si l'article n'existe pas (évite un « soft 404 » indexé).
    effect(() => {
      const state = this.state();
      if (state.status === 'error' && this.responseInit) {
        this.responseInit.status = state.error.kind === 'not-found' ? 404 : 503;
      }
    });
    effect(onCleanup => {
      const article = this.article();
      if (!article) return;
      const categoryLink = `/blog/${article.categorySlug}`;
      const url = this.seo.absolute(`${categoryLink}/${article.slug}`);
      const crumbs = [
        { label: 'Accueil', link: '/' },
        { label: 'Blog', link: '/blog' },
        { label: article.category, link: categoryLink },
        { label: article.title },
      ];
      const settings = this.settings.data();
      const absolute = (value: string) => this.seo.absolute(value);
      const clearMetadata = this.seo.setPage({
        title: article.title,
        description: article.excerpt || undefined,
        image: article.image || undefined,
        type: 'article',
        jsonLd: [
          articleJsonLd(article, { name: settings?.siteName, logo: settings?.logo }, url, absolute),
          breadcrumbJsonLd(crumbs, url, absolute),
        ],
      });
      const clearHeader = this.pageHeader.set({
        title: article.title,
        back: categoryLink,
        crumbs,
      });
      onCleanup(() => { clearMetadata(); clearHeader(); });
    });
  }

  protected retry(): void {
    this.refresh.next();
  }

  protected noop(event: Event): void {
    event.preventDefault();
  }
}
