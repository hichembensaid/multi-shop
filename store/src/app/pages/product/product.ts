import { afterRenderEffect, ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type Swiper from 'swiper';
import type { SwiperOptions } from 'swiper/types';
import { CartService, formatCents } from '../../core/cart.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { WishlistService } from '../../core/wishlist.service';
import { ProductDetail } from '../../core/data/storefront.api';
import { PRODUCTS } from '../../data/products';
import { ProductCardGrid } from '../../shared/product-card-grid/product-card-grid';
import { ProductHighlight } from '../../shared/product-highlight/product-highlight';
import { SwiperDirective } from '../../shared/swiper.directive';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { VisiblePageHtml } from '../../shared/visible-page-html.directive';

// Conservé pour l'ancienne route /produit et les cartes de démonstration.
const PRODUCT = {
  id: 'flower-ceramic-pots',
  name: 'Flower Ceramic Pots',
  price: 3800,
  cartImage: 'assets/img/product/11.png',
  gallery: ['assets/img/bg-img/6.jpg', 'assets/img/bg-img/10.jpg', 'assets/img/bg-img/11.jpg'],
  video: 'https://www.youtube.com/watch?v=lFGvqvPh5jI',
};

@Component({
  selector: 'app-product',
  imports: [RouterLink, ProductCardGrid, ProductHighlight, SwiperDirective, VisiblePageHtml],
  templateUrl: './product.html',
  host: { style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Product {
  protected readonly pageLinks = inject(PageVisibilityService);
  readonly entry = input<ProductDetail>();
  private readonly cart = inject(CartService);
  private readonly settings = inject(SiteSettingsService);
  protected readonly wishlist = inject(WishlistService);

  protected get product() {
    const entry = this.entry();
    return entry ? {
      id: entry.id,
      name: entry.title,
      price: entry.priceCents ?? 0,
      cartImage: entry.image,
      gallery: entry.gallery,
      video: '',
    } : PRODUCT;
  }
  protected get priceLabel(): string {
    return this.entry()?.priceCents === null ? 'Prix sur demande' : formatCents(this.product.price, this.settings.currency());
  }
  protected get available(): boolean {
    return this.entry()?.available !== false && this.entry()?.priceCents !== null;
  }
  protected get maxQuantity(): number {
    const entry = this.entry();
    return entry && entry.stockStatus !== 'pre_order' && entry.stockQuantity !== null
      ? Math.min(99, Math.max(1, entry.stockQuantity)) : 99;
  }
  protected readonly quantity = signal(1);
  protected readonly status = signal('');
  protected readonly current = signal(1);
  private readonly demoRelated = [
    PRODUCTS.beachCap,
    PRODUCTS.woodenSofa,
    PRODUCTS.roofLamp,
    { ...PRODUCTS.sneakerShoes, countdown: '2026/12/23 00:21:29' },
    PRODUCTS.woodenChair,
    PRODUCTS.poloShirts,
  ];

  protected get related() {
    return this.entry()?.related ?? this.demoRelated;
  }

  constructor() {
    effect(() => {
      this.entry();
      this.quantity.set(1);
      this.current.set(1);
      this.status.set('');
    });
    afterRenderEffect(() => {
      if (this.entry()) {
        this.gallery?.update();
        this.gallery?.slideTo(0, 0);
      }
    });
  }

  private gallery?: Swiper;

  protected readonly galleryOptions: SwiperOptions = {
    slidesPerView: 1,
    spaceBetween: 0,
    autoplay:
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
        ? false
        : { delay: 5000, disableOnInteraction: false, pauseOnMouseEnter: true },
    navigation: { nextEl: '.product-slide-next', prevEl: '.product-slide-prev' },
    on: { slideChange: (swiper) => this.current.set(swiper.activeIndex + 1) },
  };

  protected readonly relatedOptions: SwiperOptions = {
    slidesPerView: 2,
    spaceBetween: 8,
    observer: true,
    loop: true,
    speed: 800,
    autoplay: { delay: 3000, disableOnInteraction: false },
    breakpoints: { 768: { slidesPerView: 3 }, 1200: { slidesPerView: 4 } },
  };

  protected onGalleryReady(swiper: Swiper): void {
    this.gallery = swiper;
  }

  protected goTo(index: number): void {
    this.gallery?.slideTo(index);
  }

  protected step(delta: number): void {
    this.setQuantity(this.quantity() + delta);
  }

  protected setQuantity(value: number): void {
    this.quantity.set(Math.max(1, Math.min(this.maxQuantity, Math.floor(value) || 1)));
  }

  protected addToCart(event: Event): void {
    event.preventDefault();
    if (!this.available) {
      this.status.set('Ce produit ne peut pas être ajouté au panier actuellement.');
      return;
    }
    this.cart.add({
      id: this.product.id, name: this.product.name, price: this.product.price,
      image: this.product.cartImage, url: this.entry()?.url,
    }, this.quantity());
    this.status.set(`${this.product.name} ajouté au panier.`);
  }

  protected addToWishlist(): void {
    this.wishlist.add(this.entry() ?? {
      id: this.product.id,
      title: this.product.name,
      image: this.product.cartImage,
      price: this.priceLabel,
      originalPrice: '',
      priceCents: this.product.price,
      url: '/produit',
    });
  }
}
