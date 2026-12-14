import { BlogArticle, BlogCategory, BlogPost } from '../core/models/blog';

export const BLOG_POSTS: BlogPost[] = [
  { category: 'Review', title: "The 5 best reviews in L'Art du Meuble Office", grid: { image: '18.jpg', author: 'Yasin', minutes: 2 }, list: { image: '12.jpg', author: 'Suha', minutes: 2 } },
  { category: 'Shopping', title: 'The best deals of this week', grid: { image: '19.jpg', author: 'Admin', minutes: 8 }, list: { image: '13.jpg', author: 'Suha', minutes: 4 } },
  { category: 'Tips', title: '5 tips for buy original products', grid: { image: '20.jpg', author: 'Niloy', minutes: 5 }, list: { image: '14.jpg', author: 'Suha', minutes: 7 } },
  { category: 'Offer', title: 'Mega Deals: Up to 75% discount', grid: { image: '21.jpg', author: 'Dolly', minutes: 1 }, list: { image: '15.jpg', author: 'Suha', minutes: 8 } },
  { category: 'Trends', title: 'Bridal shopping is the latest trends of this month', grid: { image: '22.jpg', author: 'Sarah', minutes: 9 }, list: { image: '16.jpg', author: 'Suha', minutes: 6 } },
  { category: 'News', title: 'How to easily buy a product', grid: { image: '23.jpg', author: 'Suha', minutes: 6 }, list: { image: '17.jpg', author: 'Suha', minutes: 3 } },
];

export const BLOG_CATEGORIES: BlogCategory[] = [
  { icon: 'quote', label: 'Review' },
  { icon: 'basket', label: 'Shopping' },
  { icon: 'bulb', label: 'Tips' },
  { icon: 'percentage', label: 'Offer' },
  { icon: 'cloud', label: 'Trends' },
  { icon: 'news', label: 'News' },
];

// Article de démonstration : issu de data/blogs.json, texte statique pour l'instant.
export const BLOG_ARTICLE: BlogArticle = {
  category: 'Conseils mode',
  title: 'Bien choisir sa casquette pour l’été',
  excerpt: 'Matière, forme, couleur : les critères pour trouver la casquette idéale avant la plage.',
  author: 'Sarra Ben Ali',
  publishedLabel: '20 novembre 2026',
  publishedIso: '2026-11-20',
  minutes: 4,
  image: 'assets/img/bg-img/18.jpg',
  tags: ['été', 'accessoires', 'conseils'],
  content: [
    { type: 'paragraph', text: 'Une bonne casquette protège du soleil tout en complétant votre tenue. Voici comment faire le bon choix.' },
    { type: 'heading', text: 'Choisir la bonne matière' },
    { type: 'paragraph', text: 'Le coton léger et le lin respirent bien et restent agréables par forte chaleur.' },
    { type: 'list', items: ['Coton : polyvalent et facile à laver', 'Lin : très léger, idéal pour la plage', 'Paille : élégant mais plus fragile'] },
    { type: 'heading', text: 'Trouver la bonne taille' },
    { type: 'paragraph', text: 'Mesurez votre tour de tête et privilégiez un modèle avec sangle réglable.' },
    { type: 'quote', text: 'Une casquette bien ajustée, c’est le confort toute la journée.' },
  ],
};
