import type { Type } from '@angular/core';

/**
 * Registre des sites. Un site = un dossier `public/sites/<id>/` (CSS) + un dossier `src/app/sites/<id>/`
 * (variantes de templates) + une entrée ici. Le site est choisi d'après le domaine ou le sous-domaine.
 * Les styles communs (bootstrap, thème suha…) restent dans angular.json.
 */
export type SiteViewName = 'footer' | 'home';
export type SiteViewLoader = () => Promise<Type<unknown>>;

export interface SiteDefinition {
  id: string;
  /** Domaines exacts (sans port). Le sous-domaine `<id>.xxx` est reconnu automatiquement. */
  domains?: string[];
  /** Feuilles de style du dossier `public/sites/<id>/`, dans l'ordre de chargement. */
  styles: string[];
  /** Variantes de composants propres au site ; les vues absentes utilisent `DEFAULT_VIEWS`. */
  views?: Partial<Record<SiteViewName, SiteViewLoader>>;
  /** Site vide : l'application n'affiche rien. */
  blank?: boolean;
}

/** Vues du site `default` : leurs templates sont dans `src/app/sites/default/`. */
export const DEFAULT_VIEWS: Record<SiteViewName, SiteViewLoader> = {
  footer: () => import('../layout/footer/footer').then((m) => m.Footer),
  home: () => import('../pages/home/home').then((m) => m.Home),
};

export const SITES: SiteDefinition[] = [
  {
    id: 'lartdumeuble',
    domains: ['lart-du-meuble.tn', 'www.lart-du-meuble.tn'],
    styles: [
      'tokens.css', 'base.css', 'header.css', 'home.css', 'product-cards.css',
      'product.css', 'home-sections.css', 'footer.css', 'motion.css',
    ],
    views: {
      footer: () => import('./lartdumeuble/layout/footer').then((m) => m.LartFooter),
      home: () => import('./lartdumeuble/pages/home').then((m) => m.LartHome),
    },
  },
  // Site de test : vues et habillage vert propres (sites/secondelife/, public/sites/secondelife/).
  {
    id: 'secondelife',
    domains: ['secondelife.tn', 'www.secondelife.tn'],
    styles: [
      'tokens.css', 'base.css', 'header.css', 'home.css', 'product-cards.css',
      'product.css', 'home-sections.css', 'footer.css', 'motion.css',
    ],
    views: {
      footer: () => import('./secondelife/layout/footer').then((m) => m.SecondeLifeFooter),
      home: () => import('./secondelife/pages/home').then((m) => m.SecondeLifeHome),
    },
  },
];

/** Hôte sans site (ex. localhost:4200) : page vide, aucun appel à l'API. */
export const BLANK_SITE: SiteDefinition = { id: 'blank', styles: [], blank: true };

export function resolveSite(host: string | null | undefined): SiteDefinition {
  const name = (host ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  const subdomain = name.includes('.') ? name.split('.')[0] : '';
  return SITES.find((site) => site.domains?.includes(name) || (subdomain && site.id === subdomain)) ?? BLANK_SITE;
}
