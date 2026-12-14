import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { descriptionHtml } from '../../core/api/strapi-mappers';
import { CatalogQuery, parseQuery, SortKey, toParams } from '../../core/catalog-query';
import { CategoryContent } from '../../core/data/storefront.api';
import { FilterPanel } from '../../core/filter-panel';
import { Category } from '../../core/models/category';
import { categoryPath } from '../../core/storefront-paths';
import { Pagination } from '../../shared/pagination/pagination';
import { ProductCardGrid } from '../../shared/product-card-grid/product-card-grid';
import { VisiblePageHtml } from '../../shared/visible-page-html.directive';
import { CatalogFilters, FiltersChange } from '../catalog/catalog-filters/catalog-filters';

@Component({
  selector: 'app-category-catalog',
  imports: [RouterLink, CatalogFilters, Pagination, ProductCardGrid, VisiblePageHtml],
  templateUrl: './category-catalog.html',
  host: { style: 'display: block', '(document:keydown.escape)': 'filterPanel.open.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryCatalog {
  readonly content = input.required<CategoryContent>();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly filterPanel = inject(FilterPanel);
  private readonly params = toSignal(this.route.queryParams, { initialValue: {} });
  protected readonly categoryPath = categoryPath;
  protected readonly isChild = computed(() => this.content().category.documentId !== this.content().parent.documentId);
  protected readonly basePath = computed(() => categoryPath(
    this.content().parent.slug, this.isChild() ? this.content().category.slug : undefined,
  ));
  protected readonly categoryDescription = computed(() => descriptionHtml(this.content().category.description));
  protected readonly categories = computed<Category[]>(() => {
    const { parent, category, subcategories } = this.content();
    return [{
      slug: parent.slug,
      label: parent.name,
      description: descriptionHtml(parent.description),
      icon: parent.icon || 'ti-layout-grid',
      subs: (this.isChild() ? [category] : subcategories).map((child) => ({
        slug: child.slug, label: child.name, description: descriptionHtml(child.description),
      })),
    }];
  });
  protected readonly query = computed(() => parseQuery({
    ...this.params(),
    cat: this.content().parent.slug,
    ...(this.isChild() ? { sub: [this.content().category.slug] } : {}),
  }, this.categories()));
  protected readonly total = computed(() => this.content().pagination.total);
  protected readonly from = computed(() => (this.content().pagination.page - 1) * this.content().pagination.pageSize + 1);
  protected readonly to = computed(() => this.from() + this.content().products.length - 1);
  protected readonly sorts: { value: SortKey; label: string }[] = [

    { value: 'price-asc', label: 'Prix croissant' },
    { value: 'price-desc', label: 'Prix décroissant' },
  ];

  constructor() {
    effect(() => {
      this.content();
      untracked(() => this.filterPanel.open.set(false));
    });
    inject(DestroyRef).onDestroy(() => this.filterPanel.open.set(false));
  }

  protected applyFilters(change: FiltersChange): void {
    const child = change.sub.length === 1 ? change.sub[0] : undefined;
    const path = change.cat ? categoryPath(change.cat, child) : '/boutique';
    const query: Partial<CatalogQuery> = {
      ...change,
      cat: '',
      sub: child ? [] : change.sub,
      q: this.query().q,
      sort: this.query().sort,
    };
    void this.router.navigate([path], { queryParams: toParams(query) });
  }

  protected changeSort(sort: string): void {
    void this.router.navigate([this.basePath()], {
      queryParams: { ...toParams({ ...this.query(), cat: '', sub: this.isChild() ? [] : this.query().sub, page: 1 }), sort: sort || null },
    });
  }
}
