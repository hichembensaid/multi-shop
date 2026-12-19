import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, map, take } from 'rxjs';
import { SiteSettingsService } from './core/data/site-settings.service';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { storefrontCanMatch, storefrontResolver } from './core/storefront-resolver';
import { CONTENT_PAGES } from './core/content-pages';
import { contentPageCanMatch } from './core/dynamic-page';
import { SiteService } from './sites/_core/site.service';

const crumbs = (...labels: { label: string; link?: string }[]) => [{ label: 'Accueil', link: '/' }, ...labels];
const moduleGuard = (module: 'blogEnabled' | 'catalogEnabled' | 'reservationEnabled'): CanActivateFn => () => {
  const router = inject(Router);
  const site = inject(SiteSettingsService);
  site.load();
  return toObservable(site.status).pipe(
    filter((status) => status === 'success' || status === 'error'),
    take(1),
    map(() => site[module]() || router.createUrlTree(['/'])),
  );
};
const blogEnabledGuard = moduleGuard('blogEnabled');
const reservationEnabledGuard = moduleGuard('reservationEnabled');
const catalogEnabledGuard = moduleGuard('catalogEnabled');
const legacyStorefrontRedirect: CanActivateFn = ({ url, queryParams, fragment }) =>
  inject(Router).createUrlTree(
    // Anciennes URLs PrestaShop : /48-salons-massif → /boutique/salons-massif
    // et /chambres-d-enfant/401-garde-robe.html → /boutique/chambres-d-enfant/garde-robe.
    ['/boutique', ...url.map((segment, index) => {
      const path = segment.path;
      if (/\.html$/i.test(path)) return path.replace(/\.html$/i, '').replace(/^\d+-/, '');
      return index === 0 ? path.replace(/^\d+-/, '') : path;
    })],
    { queryParams, fragment: fragment ?? undefined },
  );
export const routes: Routes = [
  {
    path: '',
    title: '',
    loadComponent: () => inject(SiteService).loadView('home'),
  },
  {
    path: 'boutique/:parent/:second/:third',
    canActivate: [catalogEnabledGuard],
    resolve: { storefront: storefrontResolver },
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: 'boutique/:parent/:second',
    canActivate: [catalogEnabledGuard],
    resolve: { storefront: storefrontResolver },
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: 'boutique/:parent',
    canActivate: [catalogEnabledGuard],
    resolve: { storefront: storefrontResolver },
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: 'boutique',
    canActivate: [catalogEnabledGuard],
    pathMatch: 'full',
    title: 'Boutique',
    resolve: { storefront: storefrontResolver },
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: 'produit',
    canActivate: [catalogEnabledGuard],
    title: 'Détails du produit',
    data: { header: { title: 'Détails du produit', back: '/boutique', crumbs: crumbs({ label: 'Boutique', link: '/boutique' }, { label: 'Flower Ceramic Pots' }) } },
    loadComponent: () => import('./pages/product/product').then((m) => m.Product),
  },
  {
    path: 'panier',
    canActivate: [catalogEnabledGuard],
    title: 'Mon panier',
    data: { header: { title: 'Mon panier', back: '/boutique', crumbs: crumbs({ label: 'Mon panier' }) } },
    loadComponent: () => import('./pages/cart/cart').then((m) => m.Cart),
  },
  {
    path: 'commande',
    canActivate: [catalogEnabledGuard],
    title: 'Finaliser ma commande',
    data: { header: { title: 'Finaliser ma commande', back: '/panier', crumbs: crumbs({ label: 'Panier', link: '/panier' }, { label: 'Finaliser ma commande' }) } },
    loadComponent: () => import('./pages/checkout/checkout').then((m) => m.Checkout),
  },
  {
    path: 'commande-confirmee',
    canActivate: [catalogEnabledGuard],
    title: 'Commande enregistrée',
    data: { header: { title: 'Commande enregistrée', back: '/', crumbs: crumbs({ label: 'Commande enregistrée' }) } },
    loadComponent: () => import('./pages/order-confirmation/order-confirmation').then((m) => m.OrderConfirmation),
  },
  {
    path: 'favoris',
    canActivate: [catalogEnabledGuard],
    title: 'Mes favoris',
    data: { header: { title: 'Mes favoris', back: '/', crumbs: crumbs({ label: 'Mes favoris' }) } },
    loadComponent: () => import('./pages/wishlist/wishlist').then((m) => m.Wishlist),
  },
  {
    path: 'blog',
    canActivate: [blogEnabledGuard],
    title: 'Blog',
    data: { header: { title: 'Blog', back: '/', crumbs: crumbs({ label: 'Blog' }) } },
    loadComponent: () => import('./pages/blog/blog').then((m) => m.Blog),
  },
  {
    path: 'blog/:category',
    canActivate: [blogEnabledGuard],
    title: 'Blog',
    data: { header: { title: 'Blog', back: '/blog', crumbs: crumbs({ label: 'Blog', link: '/blog' }) } },
    loadComponent: () => import('./pages/blog/blog').then((m) => m.Blog),
  },
  {
    path: 'blog/:category/:slug',
    canActivate: [blogEnabledGuard],
    title: 'Détails du blog',
    data: { header: { title: 'Article', back: '/blog', crumbs: crumbs({ label: 'Blog', link: '/blog' }, { label: 'Article' }) } },
    loadComponent: () => import('./pages/blog-article/blog-article').then((m) => m.BlogArticle),
  },
  {
    path: 'reservation',
    canActivate: [reservationEnabledGuard],
    title: 'Réservation',
    data: { header: { title: 'Réservation', back: '/', crumbs: crumbs({ label: 'Réservation' }) } },
    loadComponent: () => import('./pages/booking/booking').then((m) => m.Booking),
  },
  {
    path: 'contact',
    title: 'Contact',
    data: { header: { title: 'Contact', back: '/', crumbs: crumbs({ label: 'Contact' }) } },
    loadComponent: () => import('./pages/contact/contact').then((m) => m.Contact),
  },
  {
    path: '__apercu',
    title: 'Aperçu',
    data: { header: { title: '', back: '/', crumbs: [] } },
    loadComponent: () => import('./pages/page-preview/page-preview').then((m) => m.PagePreview),
  },
  ...CONTENT_PAGES.map(({ slug, title: label }): Routes[number] => ({
    path: slug,
    title: label,
    data: { pageSlug: slug, header: { title: label, back: '/', crumbs: crumbs({ label }) } },
    loadComponent: () => import('./pages/content-page/content-page').then((m) => m.ContentPage),
  })),
  {
    path: 'promotions',
    canActivate: [catalogEnabledGuard],
    title: 'Ventes flash',
    data: { flash: true, header: { title: 'Ventes flash', back: '/', filter: true, crumbs: crumbs({ label: 'Ventes flash' }) } },
    resolve: { storefront: storefrontResolver },
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    // Même présentation que /boutique : l'ancienne page de recherche redirige en conservant les paramètres.
    path: 'recherche',
    pathMatch: 'full',
    redirectTo: ({ queryParams }) => inject(Router).createUrlTree(['/boutique'], { queryParams }),
  },
  {
    path: 'hors-ligne',
    title: 'Hors ligne',
    data: { status: 'offline', header: { title: 'Hors ligne', back: '/', crumbs: crumbs({ label: 'Hors ligne' }) } },
    loadComponent: () => import('./pages/status/status').then((m) => m.Status),
  },
  {
    // Pages créées depuis l'admin avec un slug libre ; le titre de l'en-tête est fourni par la page.
    path: ':slug',
    pathMatch: 'full',
    canMatch: [contentPageCanMatch],
    data: { header: { title: '', back: '/', crumbs: [] } },
    loadComponent: () => import('./pages/content-page/content-page').then((m) => m.ContentPage),
  },
  {
    path: ':parent/:second/:third',
    canMatch: [storefrontCanMatch],
    pathMatch: 'full',
    canActivate: [legacyStorefrontRedirect],
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: ':parent/:second',
    canMatch: [storefrontCanMatch],
    pathMatch: 'full',
    canActivate: [legacyStorefrontRedirect],
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: ':parent',
    canMatch: [storefrontCanMatch],
    pathMatch: 'full',
    canActivate: [legacyStorefrontRedirect],
    loadComponent: () => import('./pages/storefront/storefront').then((m) => m.Storefront),
  },
  {
    path: '**',
    title: 'Page introuvable',
    data: { status: 'not-found', header: { title: 'Page introuvable', back: '/', crumbs: crumbs({ label: 'Page introuvable' }) } },
    loadComponent: () => import('./pages/status/status').then((m) => m.Status),
  },
];
