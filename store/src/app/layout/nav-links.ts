import { SiteSettingsService } from '../core/data/site-settings.service';
import { NavEntry, SystemKey } from '../core/data/navigation.service';

export interface NavLink { label: string; path: string; icon: string; exact: boolean }

const SYSTEM_LINKS: Record<SystemKey, NavLink> = {
  home: { label: 'Accueil', path: '/', icon: 'ti-home', exact: true },
  catalog: { label: 'Boutique', path: '/boutique', icon: 'ti-shopping-bag', exact: false },
  blog: { label: 'Blog', path: '/blog', icon: 'ti-news', exact: false },
  booking: { label: 'Réservation', path: '/reservation', icon: 'ti-calendar-event', exact: false },
  contact: { label: 'Contact', path: '/contact', icon: 'ti-message', exact: false },
};

/** Convertit les entrées configurées en liens, en masquant les modules désactivés. */
export function toNavLinks(entries: NavEntry[], site: SiteSettingsService): NavLink[] {
  return entries.flatMap((entry): NavLink[] => {
    if (entry.type === 'page') return [{ label: entry.title, path: entry.url, icon: 'ti-file-text', exact: false }];
    const link = SYSTEM_LINKS[entry.key];
    return link && site.isModuleLinkEnabled(link.path) ? [link] : [];
  });
}
