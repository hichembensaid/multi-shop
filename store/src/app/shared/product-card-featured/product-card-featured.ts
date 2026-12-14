import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/cart.service';
import { priceValue } from '../../core/catalog-query';
import { Product } from '../../core/models/product';
import { Price } from '../price/price';

@Component({
  selector: 'app-product-card-featured',
  imports: [RouterLink, Price],
  templateUrl: './product-card-featured.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCardFeatured {
  readonly product = input.required<Product>();
  /** Produit vedette : carte agrandie, bouton libellé. */
  readonly lead = input(false);

  /** Remise en % si un ancien prix supérieur au prix actuel existe. */
  protected readonly discount = computed(() => {
    const { price, originalPrice } = this.product();
    const current = priceValue(price);
    const before = priceValue(originalPrice);
    return before > current && current > 0 ? Math.round((1 - current / before) * 100) : 0;
  });

  private readonly cart = inject(CartService);

  protected addToCart(): void {
    const { id, title, image, price, priceCents, url } = this.product();
    this.cart.add({ id, name: title, image, url, price: priceCents ?? Math.round(priceValue(price) * 100) });
  }
}
