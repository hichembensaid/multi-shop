import { HeroSlide, HomeBanner, HomeButton, HomeIntro, ReassuranceItem } from '../models/home';
import { StrapiCategory, StrapiEntity, StrapiProduct } from './strapi.types';

export interface StrapiHomeMedia {
  url: string;
  width: number;
  height: number;
}

export interface StrapiHome extends StrapiEntity {
  popularTerms?: HomeButton[] | null;
  categories?: StrapiCategory[] | null;
  homeIntro: HomeIntro;
  heroSlides: (Omit<HeroSlide, 'image' | 'cta' | 'ctaLink'> & {
    button: HomeButton;
    image: StrapiHomeMedia;
  })[];
  reassuranceItems: ReassuranceItem[];
  banner: Omit<HomeBanner, 'image' | 'width' | 'height' | 'alt'> & {
    image: StrapiHomeMedia;
    alt?: string | null;
  };
  flashProducts?: StrapiProduct[] | null;
  popularProducts: StrapiProduct[];
  bestSellers: StrapiProduct[];
  featuredProducts: StrapiProduct[];
}
