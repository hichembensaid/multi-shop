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

/** Un hôte à nom de domaine (hors IP et `localhost` seul) peut être une boutique créée depuis l'admin. */
function isDynamicHost(name: string): boolean {
  return name.includes('.') && !/^\d{1,3}(\.\d{1,3}){3}$/.test(name) && /^[a-z0-9.-]+$/.test(name);
}

export function resolveSite(host: string | null | undefined): SiteDefinition {
  const name = (host ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  const subdomain = name.includes('.') ? name.split('.')[0] : '';
  const known = SITES.find((site) => site.domains?.includes(name) || (subdomain && site.id === subdomain));
  if (known) return { ...known, host: name };
  return isDynamicHost(name) ? { id: subdomain, dynamic: true, host: name } : BLANK_SITE;
}
