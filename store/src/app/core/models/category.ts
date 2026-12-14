export interface Subcategory {
  slug: string;
  label: string;
  description: string;
}

export interface Category {
  slug: string;
  label: string;
  icon: string;
  description: string;
  subs: Subcategory[];
}
