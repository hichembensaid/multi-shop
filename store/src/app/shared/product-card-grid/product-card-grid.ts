import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { priceValue } from '../../core/catalog-query';
import { CartService } from '../../core/cart.service';
import { Product } from '../../core/models/product';
import { WishlistService } from '../../core/wishlist.service';
import { Countdown } from '../countdown/countdown';
import { Price } from '../price/price';
import { ProductHighlight } from '../product-highlight/product-highlight';

@Component({
  selector: 'app-product-card-grid',
  imports: [RouterLink, Countdown, Price, ProductHighlight],
  templateUrl: './product-card-grid.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCardGrid {
  readonly product = input.required<Product>();
  readonly cardClass = input('card product-card');

  private readonly cart = inject(CartService);
  protected readonly wishlist = inject(WishlistService);

  protected toggleWishlist(event: Event): void {
    event.preventDefault();
    this.wishlist.toggle(this.product());
  }

  protected addToCart(): void {
    const { id, title, image, price, priceCents, url } = this.product();
    this.cart.add({ id, name: title, image, url, price: priceCents ?? Math.round(priceValue(price) * 100) });
  }
}
