export interface Product {
  id: string;
  title: string;
  image: string;
  price: string;
  originalPrice: string;
  badge?: string;
  badgeClass?: string;
  stars?: number;
  rating?: string;
  reviews?: string;
  sold?: string;
  progress?: number;
  progressClass?: string;
  countdown?: string;
  category?: string;
  subcategory?: string;
  url?: string;
  priceCents?: number | null;
  available?: boolean;
}
