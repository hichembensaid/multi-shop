import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type Swiper from 'swiper';
import type { SwiperOptions } from 'swiper/types';
import { SwiperDirective } from '../../../shared/swiper.directive';
import { HeroSlide } from '../../../core/models/home';
export type { HeroSlide } from '../../../core/models/home';

@Component({
  selector: 'app-hero-slides',
  imports: [RouterLink, SwiperDirective],
  templateUrl: './hero-slides.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSlides {
  protected readonly router = inject(Router);
  readonly slides = input.required<HeroSlide[]>();

  private static readonly ANIMATION_SELECTOR = '[data-animation]';

  protected readonly options = computed<SwiperOptions>(() => ({
    slidesPerView: 1,
    loop: this.slides().length > 1,
    autoplay:
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? false
      : { delay: 3500, disableOnInteraction: false, pauseOnMouseEnter: true },
    pagination: { el: '.swiper-pagination', clickable: true },
    effect: 'fade',
    fadeEffect: { crossFade: true },
  }));

  // Rejoue les animations du texte à chaque changement de slide.
  protected onReady(swiper: Swiper): void {
    swiper.on('slideChangeTransitionStart', () => {
      swiper.el.querySelectorAll<HTMLElement>(HeroSlides.ANIMATION_SELECTOR).forEach((el) => {
        el.classList.remove('animated', el.dataset['animation'] ?? '');
        el.style.opacity = '0';
      });
    });
    swiper.on('slideChangeTransitionEnd', () => {
      swiper.el
        .querySelector('.swiper-slide-active')
        ?.querySelectorAll<HTMLElement>(HeroSlides.ANIMATION_SELECTOR)
        .forEach((el) => {
          el.classList.add('animated', el.dataset['animation'] ?? '');
          el.style.opacity = '1';
        });
    });
  }
}
