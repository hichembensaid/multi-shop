import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/cart.service';
import { priceValue } from '../../core/catalog-query';
import { Product } from '../../core/models/product';
import { Price } from '../price/price';


@Component({
  selector: 'app-product-card-flash',
  imports: [RouterLink, Price],
  templateUrl: './product-card-flash.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCardFlash {
  readonly product = input.required<Product>();

  private readonly cart = inject(CartService);

  protected addToCart(): void {
    const { id, title, image, price, priceCents, url } = this.product();
    this.cart.add({ id, name: title, image, url, price: priceCents ?? Math.round(priceValue(price) * 100) });
  }
}
