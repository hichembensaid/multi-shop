import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { activeFilterCount, CatalogQuery } from '../../../core/catalog-query';
import { Category } from '../../../core/models/category';
import { SiteSettingsService } from '../../../core/data/site-settings.service';

export type FiltersChange = Pick<CatalogQuery, 'cat' | 'sub' | 'min' | 'max' | 'rating'>;

interface PricePreset {
  label: string;
  min: number | null;
  max: number | null;
}

@Component({
  selector: 'app-catalog-filters',
  imports: [RouterLink],
  templateUrl: './catalog-filters.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogFilters {
  protected readonly currency = inject(SiteSettingsService).currency;
  readonly categories = input.required<Category[]>();
  readonly query = input.required<CatalogQuery>();
  readonly total = input.required<number>();
  readonly open = input(false);
  readonly basePath = input('/boutique');

  readonly apply = output<FiltersChange>();
  readonly closed = output<void>();

  protected readonly presets = computed<PricePreset[]>(() => [
    { label: `Moins de 100 ${this.currency()}`, min: null, max: 100 },
    { label: `100 – 300 ${this.currency()}`, min: 100, max: 300 },
    { label: `300 – 800 ${this.currency()}`, min: 300, max: 800 },
    { label: `Plus de 800 ${this.currency()}`, min: 800, max: null },
  ]);

  /** Sélection en cours d'édition, réinitialisée à chaque changement de l'URL. */
  protected readonly draft = linkedSignal<FiltersChange>(() => {
    const { cat, sub, min, max } = this.query();
    return { cat, sub: [...sub], min, max, rating: 0 };
  });

  protected readonly activeCount = computed(() => activeFilterCount(this.query() as CatalogQuery));
  protected readonly error = computed(() => {
    const { min, max } = this.draft();
    return min !== null && max !== null && min > max ? 'Le prix minimum ne peut pas dépasser le prix maximum.' : '';
  });

  protected selectCategory(cat: string): void {
    this.update({ cat, sub: [] });
  }

  protected toggleSub(slug: string): void {
    const sub = this.draft().sub;
    this.update({ sub: sub.includes(slug) ? sub.filter((s) => s !== slug) : [...sub, slug] });
  }

  protected setPrice(field: 'min' | 'max', value: string): void {
    const parsed = value.trim() === '' ? null : Math.max(0, Number(value));
    this.update({ [field]: parsed !== null && Number.isFinite(parsed) ? parsed : null });
  }

  protected togglePreset(preset: PricePreset): void {
    this.update(this.isPreset(preset) ? { min: null, max: null } : { min: preset.min, max: preset.max });
  }

  protected isPreset(preset: PricePreset): boolean {
    const { min, max } = this.draft();
    return min === preset.min && max === preset.max;
  }

  protected submit(event?: Event): void {
    event?.preventDefault();
    if (!this.error()) {
      this.apply.emit(this.draft());
    }
  }

  // Sur grand écran chaque changement s'applique ; sur mobile, le bouton valide.
  private update(change: Partial<FiltersChange>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
    if (typeof matchMedia === 'function' && matchMedia('(min-width: 992px)').matches) {
      this.submit();
    }
  }
}
