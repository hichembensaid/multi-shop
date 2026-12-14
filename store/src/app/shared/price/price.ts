import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SiteSettingsService } from '../../core/data/site-settings.service';

@Component({
  selector: 'app-price',
  template: `<p class="sale-price">{{ displayPrice() }}@if (originalPrice().trim() && originalPrice().trim() !== price().trim()) {<span [class]="originalClass() || null">{{ displayOriginalPrice() }}</span>}</p>`,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Price {
  private readonly settings = inject(SiteSettingsService);
  readonly price = input.required<string>();
  readonly originalPrice = input.required<string>();
  readonly originalClass = input('');

  protected readonly displayPrice = computed(() => this.withCurrency(this.price()));
  protected readonly displayOriginalPrice = computed(() => this.withCurrency(this.originalPrice()));

  /** Remplace seulement le suffixe connu, sans modifier le montant préformaté. */
  private withCurrency(value: string): string {
    const currency = this.settings.currency();
    return value.replace(/\bDT(?=\s*$)/, () => currency);
  }
}
