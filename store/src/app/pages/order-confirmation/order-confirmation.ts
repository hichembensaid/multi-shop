import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CartService, formatCents } from '../../core/cart.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';

@Component({
  selector: 'app-order-confirmation',
  imports: [RouterLink],
  templateUrl: './order-confirmation.html',
  host: { class: 'page-information page-contact page-checkout page-content-wide', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderConfirmation {
  protected readonly order = inject(CartService).lastOrder;
  protected readonly settings = inject(SiteSettingsService);
  protected readonly format = (cents: number) => formatCents(cents, this.settings.currency());
  protected readonly formatDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}
