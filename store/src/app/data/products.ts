import { Product } from '../core/models/product';

const img = (n: number) => `assets/img/product/${n}.png`;
const promo = 'badge rounded-pill badge-warning';
const success = 'badge rounded-pill badge-success';
const danger = 'badge rounded-pill badge-danger';

export const PRODUCTS = {
  beachCap: { id: 'beach-cap', title: 'Beach Cap', image: img(11), price: '13 DT', originalPrice: '42 DT', badge: 'Promo', badgeClass: promo, countdown: '2026/12/31 23:59:59', stars: 5 },
  woodenSofa: { id: 'wooden-sofa', title: 'Wooden Sofa', image: img(5), price: '74 DT', originalPrice: '99 DT', badge: 'Nouveau', badgeClass: success, stars: 5, category: 'salon', subcategory: 'canapes' },
  roofLamp: { id: 'roof-lamp', title: 'Roof Lamp', image: img(6), price: '99 DT', originalPrice: '113 DT', badge: 'Promo', badgeClass: success, stars: 5, category: 'decoration', subcategory: 'luminaires' },
  sneakerShoes: { id: 'sneaker-shoes', title: 'Sneaker Shoes', image: img(9), price: '87 DT', originalPrice: '92 DT', badge: '-18%', badgeClass: danger, countdown: '2027/11/23 00:21:29', stars: 5 },
  woodenChair: { id: 'wooden-chair', title: 'Wooden Chair', image: img(8), price: '21 DT', originalPrice: '25 DT', badge: '-11%', badgeClass: danger, stars: 5, category: 'salle-a-manger', subcategory: 'chaises' },
  poloShirts: { id: 'polo-shirts', title: 'Polo Shirts', image: img(4), price: '38 DT', originalPrice: '41 DT', badge: 'Promo', badgeClass: promo, stars: 5 },
  blueSkateboard: { id: 'blue-skateboard', title: 'Blue Skateboard', image: img(14), price: '39 DT', originalPrice: '89 DT' },
  travelBag: { id: 'travel-bag', title: 'Travel Bag', image: img(15), price: '14 .7', originalPrice: '21 DT' },
  cottonTShirts: { id: 'cotton-t-shirts', title: 'Cotton T-shirts', image: img(16), price: '3 .69', originalPrice: '5 DT' },
  ecgRiceCooker: { id: 'ecg-rice-cooker', title: 'ECG Rice Cooker', image: img(21), price: '9 .33', originalPrice: '13 DT' },
  beautyCosmetics: { id: 'beauty-cosmetics', title: 'Beauty Cosmetics', image: img(20), price: '5 .99', originalPrice: '8 DT' },
  basketball: { id: 'basketball', title: 'Basketball', image: img(19), price: '16 DT', originalPrice: '20 DT' },
  blackTableLamp: { id: 'black-table-lamp', title: 'Black Table Lamp', image: img(1), price: '7.99 DT', originalPrice: '15 DT', sold: '33% vendus', progressClass: 'progress-bar', progress: 33, category: 'decoration', subcategory: 'luminaires' },
  modernSofa: { id: 'modern-sofa', title: 'Modern Sofa', image: img(2), price: '14 DT', originalPrice: '21 DT', sold: '57% vendus', progressClass: 'progress-bar', progress: 57, category: 'salon', subcategory: 'canapes' },
  classicGardenChair: { id: 'classic-garden-chair', title: 'Classic Garden Chair', image: img(3), price: '36 DT', originalPrice: '49 DT', sold: '99% vendus', progressClass: 'progress-bar bg-danger', progress: 100, category: 'exterieur', subcategory: 'chaises-de-jardin' },
  nescafeCoffeeJar: { id: 'nescafe-coffee-jar', title: 'Nescafe Coffee Jar', image: img(18), price: '64 DT', originalPrice: '89 DT', rating: '4.88', reviews: '39' },
  modernOfficeChair: { id: 'modern-office-chair', title: 'Modern Office Chair', image: img(7), price: '99 DT', originalPrice: '159 DT', rating: '4.82', reviews: '125', category: 'bureau', subcategory: 'chaises-de-bureau' },
  beachSunglasses: { id: 'beach-sunglasses', title: 'Beach Sunglasses', image: img(12), price: '24 DT', originalPrice: '32 DT', rating: '4.79', reviews: '63' },
  meowMixCatFood: { id: 'meow-mix-cat-food', title: 'Meow Mix Cat Food', image: img(17), price: '11,49 DT', originalPrice: '13 DT', rating: '4.78', reviews: '7' },
} satisfies Record<string, Product>;

export const CATALOG_PRODUCTS: Product[] = Object.values(PRODUCTS);

/** Produits de la page « Ventes flash » : ceux qui ont une jauge de ventes. */
export const FLASH_PRODUCTS: Product[] = CATALOG_PRODUCTS.filter((product) => product.progress !== undefined);
