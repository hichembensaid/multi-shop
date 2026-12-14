import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/cart.service';
import { WishlistService } from '../../core/wishlist.service';
import { priceValue } from '../../core/catalog-query';
import { ProductCardList } from '../../shared/product-card-list/product-card-list';

@Component({
  selector: 'app-wishlist',
  imports: [RouterLink, ProductCardList],
  templateUrl: './wishlist.html',
  host: { class: 'page-content-wrapper', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Wishlist {
  private readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);

  protected readonly products = this.wishlist.products;
  protected readonly purchasable = computed(() =>
    this.products().filter((product) => product.available !== false && product.priceCents !== null),
  );

  protected addAllToCart(): void {
    for (const { id, title, image, price, priceCents, url } of this.purchasable()) {
      this.cart.add({ id, name: title, image, url, price: priceCents ?? Math.round(priceValue(price) * 100) });
    }
  }
}
