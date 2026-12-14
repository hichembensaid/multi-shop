export type BlogLayout = 'grid' | 'list';

export interface BlogCardVariant {
  image: string;
  author: string;
  minutes: number;
}

export interface BlogPost {
  category: string;
  title: string;
  grid: BlogCardVariant;
  list: BlogCardVariant;
}

export interface BlogCategory {
  icon: string;
  label: string;
}

export type BlogBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'quote'; text: string };

export interface BlogArticle {
  category: string;
  title: string;
  excerpt: string;
  author: string;
  publishedLabel: string;
  publishedIso: string;
  minutes: number;
  image: string;
  content: BlogBlock[];
  tags: string[];
}
