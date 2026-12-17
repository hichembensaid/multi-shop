import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, Subject, switchMap } from 'rxjs';
import type { SwiperOptions } from 'swiper/types';
import { ApiError, toApiError } from '../../core/api/api-error';
import { HomeApi } from '../../core/data/home.api';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { HomeContent } from '../../core/models/home';
import { ProductCardFeatured } from '../../shared/product-card-featured/product-card-featured';
import { ProductCardFlash } from '../../shared/product-card-flash/product-card-flash';
import { ProductCardGrid } from '../../shared/product-card-grid/product-card-grid';
import { ProductCardList } from '../../shared/product-card-list/product-card-list';
import { SearchForm } from '../../shared/search-form/search-form';
import { SectionHeading } from '../../shared/section-heading/section-heading';
import { SwiperDirective } from '../../shared/swiper.directive';
import { HeroSlides } from './hero-slides/hero-slides';

type HomeState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'success'; content: HomeContent };

@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    HeroSlides,
    ProductCardFeatured,
    ProductCardFlash,
    ProductCardGrid,
    ProductCardList,
    SearchForm,
    SectionHeading,
    SwiperDirective,
  ],
  templateUrl: '../../sites/default/pages/home.html',
  // Les styles du thème ciblent `.home-page` comme ancêtre.
  host: { class: 'home-page', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly router = inject(Router);
  protected readonly site = inject(SiteSettingsService);
  private readonly api = inject(HomeApi);
  private readonly refresh = new Subject<void>();
  protected readonly state = toSignal(
    this.refresh.pipe(
      startWith(undefined),
      switchMap(() => this.api.home().pipe(
        map((content): HomeState => ({ status: 'success', content })),
        catchError((error: unknown) => of<HomeState>({ status: 'error', error: toApiError(error) })),
        startWith<HomeState>({ status: 'loading' }),
      )),
    ),
    { initialValue: { status: 'loading' } satisfies HomeState },
  );

  protected retry(): void {
    this.refresh.next();
  }

  protected readonly flashOptions = computed<SwiperOptions>(() => {
    const state = this.state();
    const count = state.status === 'success' ? state.content.flashProducts.length : 0;
    return {
      slidesPerView: 1.6,
      spaceBetween: 12,
      loop: count > 4,
      autoplay: { delay: 3000, disableOnInteraction: false, pauseOnMouseEnter: true },
      speed: 800,
      breakpoints: {
        576: { slidesPerView: 2.4 },
        768: { slidesPerView: 3, spaceBetween: 16 },
        992: { slidesPerView: 4, spaceBetween: 16 },
      },
    };
  });

  // Chambres et Tables n'ont pas encore de visuel : une icône sert de repère provisoire.
  protected readonly collections = [
    { label: 'Salles à Manger', count: 9, image: 'assets/img/product/8.png', icon: 'ti-tools-kitchen-2' },
    { label: 'Salons', count: 29, image: 'assets/img/product/2.png', icon: 'ti-sofa' },
    { label: 'Chambres', count: 4, image: null, icon: 'ti-bed' },
    { label: 'Bureaux', count: 11, image: 'assets/img/product/7.png', icon: 'ti-device-desktop' },
    { label: 'Chaises', count: 2, image: 'assets/img/product/3.png', icon: 'ti-armchair-2' },
    { label: 'Tables', count: 5, image: null, icon: 'ti-table' },
  ];
}
