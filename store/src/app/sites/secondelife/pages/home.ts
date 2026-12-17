import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Home } from '../../../pages/home/home';
import { HeroSlides } from '../../../pages/home/hero-slides/hero-slides';
import { ProductCardFeatured } from '../../../shared/product-card-featured/product-card-featured';
import { ProductCardFlash } from '../../../shared/product-card-flash/product-card-flash';
import { ProductCardGrid } from '../../../shared/product-card-grid/product-card-grid';
import { ProductCardList } from '../../../shared/product-card-list/product-card-list';
import { SearchForm } from '../../../shared/search-form/search-form';
import { SectionHeading } from '../../../shared/section-heading/section-heading';
import { SwiperDirective } from '../../../shared/swiper.directive';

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
  templateUrl: './home.html',
  host: { class: 'home-page', style: 'display: block',   'data-view': 'secondelife' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
  export class SecondeLifeHome extends Home {}
