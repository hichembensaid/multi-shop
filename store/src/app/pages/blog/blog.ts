import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, Subject, switchMap } from 'rxjs';
import { ApiError, toApiError } from '../../core/api/api-error';
import { Page } from '../../core/api/strapi.types';
import { BlogApi, BlogCategoryEntry, BlogEntry } from '../../core/data/blog.api';
import { BlogCard } from '../../shared/blog-card/blog-card';
import { PageHeaderService } from '../../core/page-header.service';

type BlogState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | {
      status: 'success';
      page: Page<BlogEntry>;
      categories: BlogCategoryEntry[];
      category: string;
    };

@Component({
  selector: 'app-blog',
  imports: [BlogCard, RouterLink],
  templateUrl: './blog.html',
  // Les styles du thème ciblent .page-blog-grid comme ancêtre (ancienne classe du <body>).
  host: { class: 'page-blog-grid', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Blog {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BlogApi);
  private readonly refresh = new Subject<void>();
  private readonly pageHeader = inject(PageHeaderService);
  protected readonly state = toSignal(
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(
      switchMap(([params, query]) =>
        this.refresh.pipe(
          startWith(undefined),
          switchMap(() =>
            this.api.categories().pipe(
              switchMap((categories) => {
                const category = params.get('category') ?? '';
                const selected = categories.find((c) => c.slug === category);
                const page = Number(query.get('page') ?? 1);
                if (category && !selected)
                  throw new ApiError('not-found', 404, 'Catégorie de blog introuvable.');
                if (!Number.isSafeInteger(page) || page < 1)
                  throw new ApiError('client', 400, 'Page de blog invalide.');
                return this.api
                  .articles({ page, categoryDocumentId: selected?.documentId })
                  .pipe(
                    map((result): BlogState => ({
                      status: 'success',
                      page: result,
                      categories,
                      category,
                    })),
                  );
              }),
              catchError((error: unknown) =>
                of<BlogState>({ status: 'error', error: toApiError(error) }),
              ),
              startWith<BlogState>({ status: 'loading' }),
            ),
          ),
        ),
      ),
    ),
    { initialValue: { status: 'loading' } satisfies BlogState },
  );
  protected readonly pageTitle = computed(() => {
    const state = this.state();
    return state.status === 'success'
      ? state.categories.find(category => category.slug === state.category)?.label ?? 'Blog'
      : 'Blog';
  });

  constructor() {
    effect(onCleanup => {
      const state = this.state();
      if (state.status !== 'success') return;
      const category = state.categories.find(entry => entry.slug === state.category);
      onCleanup(this.pageHeader.set({
        title: this.pageTitle(),
        back: category ? '/blog' : '/',
        crumbs: category
          ? [{ label: 'Accueil', link: '/' }, { label: 'Blog', link: '/blog' }, { label: category.label }]
          : [{ label: 'Accueil', link: '/' }, { label: 'Blog' }],
      }));
    });
  }

  protected retry(): void {
    this.refresh.next();
  }

}
