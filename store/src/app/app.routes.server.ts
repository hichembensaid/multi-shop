import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Pages privées / dépendantes du navigateur (localStorage) : rendues côté client uniquement.
  { path: 'panier', renderMode: RenderMode.Client },
  { path: 'commande', renderMode: RenderMode.Client },
  { path: 'commande-confirmee', renderMode: RenderMode.Client },
  { path: 'favoris', renderMode: RenderMode.Client },
  { path: 'reservation', renderMode: RenderMode.Client },
  { path: 'hors-ligne', renderMode: RenderMode.Client },
  // Tout le reste (accueil, boutique, produits, blog, pages) : SSR à chaque requête.
  { path: '**', renderMode: RenderMode.Server },
];

