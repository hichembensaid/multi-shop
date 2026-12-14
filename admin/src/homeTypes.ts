import type { RelatedProduct } from './components/RelatedProductsPicker';

export type HomeMedia = { id: number; url: string; width: number; height: number };
export type HomeButton = { label: string; link: string };
export type HomeCopy = { eyebrow: string; title: string; description: string };
export type HomeSlide = {
  tone: 'sand' | 'clay' | 'stone'; eyebrow: string; title: string; text: string;
  button: HomeButton; image: HomeMedia | null; alt: string;
  width: number; height: number; priority: boolean;
};
export type HomeReassurance = { icon: string; title: string; text: string };
export type HomeCategory = { id: string; name: string; parentName: string };
export type HomeForm = {
  popularTerms: HomeButton[];
  homeIntro: HomeCopy & { primaryButton: HomeButton; secondaryButton: HomeButton };
  heroSlides: HomeSlide[];
  reassuranceItems: HomeReassurance[];
  banner: HomeCopy & { button: HomeButton; image: HomeMedia | null; alt: string };
  categories: HomeCategory[];
  flashProducts: RelatedProduct[]; popularProducts: RelatedProduct[]; bestSellers: RelatedProduct[]; featuredProducts: RelatedProduct[];
};
export type HomeEntry = Omit<HomeForm, 'popularTerms' | 'categories' | 'flashProducts' | 'popularProducts' | 'bestSellers' | 'featuredProducts'> & {
  documentId?: string; publishedAt?: string | null;
  popularTerms?: HomeButton[] | null;
  categories?: { id: number; documentId: string; name: string; parent?: { name: string } | null }[];
  flashProducts?: { id: number; documentId: string; title: string; image?: string }[];
  popularProducts: { id: number; documentId: string; title: string; image?: string }[];
  bestSellers: { id: number; documentId: string; title: string; image?: string }[];
  featuredProducts: { id: number; documentId: string; title: string; image?: string }[];
};
export type HomeResponse = { data: HomeEntry | null; meta?: { publishedAt: string | null } };
