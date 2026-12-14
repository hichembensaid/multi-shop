import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input, output } from '@angular/core';
import Swiper from 'swiper';
import { Autoplay, EffectFade, Navigation, Pagination } from 'swiper/modules';
import type { SwiperOptions } from 'swiper/types';

/** Initialise Swiper sur un élément `.swiper` existant (le DOM reste celui du thème). */
@Directive({ selector: '[appSwiper]' })
export class SwiperDirective {
  readonly appSwiper = input.required<SwiperOptions>();
  readonly swiperReady = output<Swiper>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private instance?: Swiper;

  constructor() {
    afterNextRender(() => {
      this.instance = new Swiper(this.host.nativeElement, {
        modules: [Autoplay, Pagination, EffectFade, Navigation],
        ...this.appSwiper(),
      });
      this.swiperReady.emit(this.instance);
    });
    inject(DestroyRef).onDestroy(() => this.instance?.destroy(true, true));
  }
}
