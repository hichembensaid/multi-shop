import { Product } from './product';

export interface HomeButton {
  label: string;
  link: string;
}

export interface HomeIntro {
  eyebrow: string;
  title: string;
  description: string;
  primaryButton: HomeButton;
  secondaryButton: HomeButton;
}

export interface HeroSlide {
  tone: 'sand' | 'clay' | 'stone';
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  ctaLink: string;
  image: string;
  alt: string;
  width: number;
  height: number;
  priority?: boolean;
}

export interface ReassuranceItem {
  icon: string;
  title: string;
  text: string;
}

export interface HomeBanner {
  eyebrow: string;
  title: string;
  description: string;
  button: HomeButton;
  image: string;
  alt: string;
  width: number;
  height: number;
}

export interface HomeContent {
  popularTerms: HomeButton[];
  categories: { id: string; label: string; icon: string; url: string }[];
  homeIntro: HomeIntro;
  heroSlides: HeroSlide[];
  reassuranceItems: ReassuranceItem[];
  banner: HomeBanner;
  flashProducts: Product[];
  popularProducts: Product[];
  bestSellers: Product[];
  featuredProducts: Product[];
}
