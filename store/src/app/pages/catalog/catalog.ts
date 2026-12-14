import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SiteSeoService } from '../../core/site-seo.service';
import { CatalogQuery, filterProducts, PER_PAGE, parseQuery, SortKey, toParams } from '../../core/catalog-query';
import { FilterPanel } from '../../core/filter-panel';
import { CATEGORIES } from '../../data/categories';
import { CATALOG_PRODUCTS, FLASH_PRODUCTS } from '../../data/products';
import { Pagination } from '../../shared/pagination/pagination';
import { ProductCardFlash } from '../../shared/product-card-flash/product-card-flash';
import { ProductCardGrid } from '../../shared/product-card-grid/product-card-grid';
import { CatalogFilters, FiltersChange } from './catalog-filters/catalog-filters';

const ALL_DESCRIPTION =
  'Parcourez tous nos meubles : salon, chambre, salle à manger, bureau, salle de bain, entrée, extérieur et décoration. Choisissez une catégorie pour affiner votre sélection.';

const plural = (count: number) => `${count} produit${count > 1 ? 's' : ''}`;

@Component({
  selector: 'app-catalog',
  imports: [RouterLink, CatalogFilters, Pagination, ProductCardGrid, ProductCardFlash],
  templateUrl: './catalog.html',
  host: { style: 'display: block', '(document:keydown.escape)': 'filterPanel.open.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Catalog {
  private readonly router = inject(Router);
  private readonly seo = inject(SiteSeoService);
  private readonly route = inject(ActivatedRoute);
  protected readonly filterPanel = inject(FilterPanel);
  protected readonly categories = CATEGORIES;
  protected readonly plural = plural;

  /** Mode « ventes flash » (route /promotions) : mêmes filtres, cartes et jeu de produits différents. */
  protected readonly flash = !!this.route.snapshot.data['flash'];
  protected readonly basePath = this.flash ? '/promotions' : '/boutique';
  private readonly source = this.flash ? FLASH_PRODUCTS : CATALOG_PRODUCTS;
  protected readonly sorts: { value: SortKey; label: string }[] = [
    { value: '', label: 'Pertinence' },
    { value: 'price-asc', label: 'Prix croissant' },
    { value: 'price-desc', label: 'Prix décroissant' },
  ];

  private readonly params = toSignal(this.route.queryParams, { initialValue: {} });
  protected readonly query = computed(() => parseQuery(this.params(), CATEGORIES));

  private readonly filtered = computed(() => filterProducts(this.source, this.query()));
  protected readonly total = computed(() => this.filtered().length);
  protected readonly lastPage = computed(() => Math.max(1, Math.ceil(this.total() / PER_PAGE)));
  protected readonly page = computed(() => Math.min(this.query().page, this.lastPage()));
  protected readonly items = computed(() => this.filtered().slice((this.page() - 1) * PER_PAGE, this.page() * PER_PAGE));
  protected readonly from = computed(() => (this.page() - 1) * PER_PAGE + 1);
  protected readonly to = computed(() => this.from() + this.items().length - 1);

  private readonly category = computed(() => CATEGORIES.find((c) => c.slug === this.query().cat));

  /** Présentation : la catégorie, ou la sous-catégorie si une seule est sélectionnée. */
  protected readonly hero = computed(() => {
    const category = this.category();
    const { sub } = this.query();
    if (!category) {
      return { title: 'Toutes les catégories', eyebrow: 'Catalogue', description: ALL_DESCRIPTION, icon: 'ti-layout-grid', image: '' };
    }
    const selected = sub.length === 1 ? category.subs.find((s) => s.slug === sub[0]) : undefined;
    return {
      title: selected?.label ?? category.label,
      eyebrow: selected ? category.label : 'Catégorie',
      description: selected?.description ?? category.description,
      icon: category.icon,
      image: CATALOG_PRODUCTS.find((p) => p.category === category.slug)?.image ?? '',
    };
  });

  /** Sous-catégories de la catégorie courante, ou toutes les catégories. */
  protected readonly tiles = computed(() => {
    const category = this.category();
    const active = this.query().sub;
    if (category) {
      return category.subs.map((sub) => ({
        label: sub.label,
        description: sub.description,
        icon: category.icon,
        count: CATALOG_PRODUCTS.filter((p) => p.category === category.slug && p.subcategory === sub.slug).length,
        params: { cat: category.slug, sub: sub.slug },
        active: active.includes(sub.slug),
      }));
    }
    return CATEGORIES.map((c) => ({
      label: c.label,
      description: c.description,
      icon: c.icon,
      count: CATALOG_PRODUCTS.filter((p) => p.category === c.slug).length,
      params: { cat: c.slug, sub: null },
      active: false,
    }));
  });

  constructor() {
    effect(onCleanup => {
      onCleanup(this.seo.setPage({ title: this.flash ? 'Ventes flash' : this.hero().title }));
    });
    // Ferme le panneau mobile quand l'URL change, et à la fermeture de la page.
    effect(() => {
      this.params();
      untracked(() => this.filterPanel.open.set(false));
    });
    inject(DestroyRef).onDestroy(() => this.filterPanel.open.set(false));
  }

  protected applyFilters(change: FiltersChange): void {
    const query: Partial<CatalogQuery> = { ...change, q: this.query().q, sort: this.query().sort };
    void this.router.navigate([this.basePath], { queryParams: toParams(query) });
  }

  protected changeSort(sort: string): void {
    void this.router.navigate([this.basePath], { queryParams: toParams({ ...this.query(), sort: sort as SortKey, page: 1 }) });
  }
}
