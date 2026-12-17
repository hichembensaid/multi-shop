import { SiteDefinition, SiteViewLoader, SiteViewName } from './site.model';
import { GENERATED_SITES } from './sites.generated';

/** Vues du site `default` : leurs templates sont dans `sites/default/views/`. */
export const DEFAULT_VIEWS: Record<SiteViewName, SiteViewLoader> = {
  footer: () => import('../../layout/footer/footer').then((m) => m.Footer),
  home: () => import('../../pages/home/home').then((m) => m.Home),
};

/** Sites découverts automatiquement : un dossier `sites/<id>/index.ts` suffit (voir scripts/generate-sites.mjs). */
export const SITES: SiteDefinition[] = GENERATED_SITES;

/** Hôte sans site (ex. localhost:4200) : page vide, aucun appel à l'API. */
export const BLANK_SITE: SiteDefinition = { id: 'blank', blank: true };

export function resolveSite(host: string | null | undefined): SiteDefinition {
  const name = (host ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  const subdomain = name.includes('.') ? name.split('.')[0] : '';
  return SITES.find((site) => site.domains?.includes(name) || (subdomain && site.id === subdomain)) ?? BLANK_SITE;
}
