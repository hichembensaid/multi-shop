import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product } from '../../core/models/product';
import { WishlistService } from '../../core/wishlist.service';
import { Price } from '../price/price';
import { ProductHighlight } from '../product-highlight/product-highlight';

@Component({
  selector: 'app-product-card-list',
  imports: [RouterLink, Price, ProductHighlight],
  templateUrl: './product-card-list.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCardList {
  readonly product = input.required<Product>();
  /** Affiche l'icône corbeille (page favoris) au lieu du coeur. */
  readonly removable = input(false);

  protected readonly wishlist = inject(WishlistService);

  protected toggleWishlist(event: Event): void {
    event.preventDefault();
    if (this.removable()) this.wishlist.remove(this.product().id);
    else this.wishlist.toggle(this.product());
  }
}
