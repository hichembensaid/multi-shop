export interface StrapiPagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface StrapiList<T> {
  data: T[];
  meta?: { pagination?: StrapiPagination };
}

export interface StrapiOne<T> {
  data: T;
}

export interface Page<T> {
  items: T[];
  pagination: StrapiPagination;
}

/** Champs communs de l'API REST Strapi 5 (format « flat »). */
export interface StrapiEntity {
  id: number;
  documentId: string;
}

export interface StrapiCategory extends StrapiEntity {
  slug: string;
  name: string;
  description?: string | StrapiBlockNode[] | null;
  icon?: string | null;
  image?: string | null;
  sortOrder?: number | null;
  isActive?: boolean | null;
  parent?: StrapiCategory | null;
}

export interface StrapiProduct extends StrapiEntity {
  slug: string;
  title: string;
  description?: string | StrapiBlockNode[] | null;
  image?: string | null;
  images?: string[] | null;
  tags?: string[] | null;
  stockStatus?: 'in_stock' | 'out_of_stock' | 'pre_order';
  stockQuantity?: number | null;
  isActive?: boolean | null;
  priceCents?: number | null;
  originalPriceCents?: number | null;
  discountPercent?: number | null;
  discountEndDate?: string | null;
  rating?: { stars?: number | null; average?: number | null; count?: number | null } | null;
  stock?: { soldPercent?: number | null; progressClass?: string | null } | null;
  promotion?: { badge?: string | null; badgeClass?: string | null } | null;
  categories?: StrapiCategory[] | null;
  relatedProducts?: StrapiProduct[] | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
}

export type StrapiBlockNode = {
  type: string;
  text?: string;
  children?: StrapiBlockNode[];
  level?: number;
  format?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
  url?: string;
  image?: { url?: string; alternativeText?: string | null; caption?: string | null; width?: number; height?: number };
};

export interface StrapiBlog extends StrapiEntity {
  slug: string;
  title: string;
  excerpt?: string | null;
  content?: StrapiBlockNode[] | null;
  image?: string | null;
  tags?: string[] | null;
  authorName?: string | null;
  publishedDate?: string | null;
  readingTime?: number | null;
  category?: { name: string; slug: string; documentId: string } | null;
}

export interface StrapiBlogCategory extends StrapiEntity {
  slug: string;
  name: string;
  isActive?: boolean | null;
}

export interface StrapiPageEntry extends StrapiEntity {
  slug: string;
  title: string;
  content?: StrapiBlockNode[] | null;
  sections?: { id?: unknown; type?: unknown; data?: unknown }[] | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
}

export interface StrapiSetting extends StrapiEntity {
  siteName?: string | null;
  tagline?: string | null;
  footerText?: string | null;
  logo?: string | null;
  favicon?: string | null;
  email?: string | null;
  phone?: string | null;
  phoneSecondary?: string | null;
  whatsapp?: string | null;
  addressLine?: string | null;
  city?: string | null;
  postalCode?: string | null;
  country?: string | null;
  openingHours?: string | null;
  mapUrl?: string | null;
  mapEmbedUrl?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  tiktokUrl?: string | null;
  youtubeUrl?: string | null;
  currency?: string | null;
  shippingInfo?: string | null;
  copyright?: string | null;
  siteUrl?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  moduleBlog?: boolean | null;
  moduleCatalog?: boolean | null;
  moduleReservation?: boolean | null;
}
