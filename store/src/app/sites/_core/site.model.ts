import type { Type } from '@angular/core';

/**
 * Un site = un dossier `sites/<id>/` contenant `index.ts` (cette définition), `views/` (variantes de
 * templates) et `styles/` (CSS servies sur `/sites/<id>/`, voir angular.json). Le site est choisi
 * d'après le domaine ou le sous-domaine.
 */
export type SiteViewName = 'footer' | 'home';
export type SiteViewLoader = () => Promise<Type<unknown>>;

/** Contenu propre au site, lu par les composants génériques (footer…). Les valeurs absentes ont un défaut. */
export interface SiteConfig {
  /** Paragraphe de présentation du pied de page. */
  footerIntro?: string;
}

export interface SiteDefinition {
  id: string;
  /** Site généré depuis l'admin (boutique Strapi) : id, nom et couleurs viennent de l'API selon l'hôte. */
  dynamic?: boolean;
  /** Hôte du visiteur, conservé pour un site dynamique (transmis à Strapi par le SSR). */
  host?: string;
  /** Couleurs du site dynamique (hexadécimal `#RRGGBB`), converties en jetons CSS. */
  theme?: { primary: string; accent?: string | null };
  /** Domaines exacts (sans port). Le sous-domaine `<id>.xxx` est reconnu automatiquement. */
  domains?: string[];
  /** Feuilles de style propres au site (dossier `styles/`), chargées après les CSS partagées sauf `tokens.css` qui passe en premier. Défaut : `['tokens.css']`. */
  styles?: string[];
  /** Contenu propre au site pour les composants génériques. */
  config?: SiteConfig;
  /** Surcharge de composant, seulement si `config` et les CSS ne suffisent pas ; défaut : `DEFAULT_VIEWS`. */
  views?: Partial<Record<SiteViewName, SiteViewLoader>>;
  /** Site vide : l'application n'affiche rien. */
  blank?: boolean;
}
