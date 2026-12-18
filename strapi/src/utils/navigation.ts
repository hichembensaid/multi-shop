export const NAV_ZONES = ['desktop-nav', 'footer-nav', 'sidenav', 'footer-bottom'] as const;
export const NAV_SYSTEM_KEYS = ['home', 'catalog', 'blog', 'booking', 'contact'] as const;

export type NavZone = (typeof NAV_ZONES)[number];
export type NavItem = { type: 'page'; page: string } | { type: 'system'; key: (typeof NAV_SYSTEM_KEYS)[number] };
export type NavConfig = Partial<Record<NavZone, NavItem[]>>;

const itemKey = (item: NavItem) => (item.type === 'page' ? `page:${item.page}` : `system:${item.key}`);

// Valide et normalise la configuration saisie dans l'admin. Une zone absente conserve le menu par défaut du site.
export function parseNavigation(input: unknown): { config: NavConfig } | { error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Configuration de navigation invalide.' };
  const config: NavConfig = {};
  for (const [zone, items] of Object.entries(input)) {
    if (!(NAV_ZONES as readonly string[]).includes(zone)) return { error: `Zone inconnue : ${zone}.` };
    if (!Array.isArray(items)) return { error: `Zone ${zone} invalide.` };
    const seen = new Set<string>();
    const clean: NavItem[] = [];
    for (const raw of items) {
      const item = raw as Record<string, unknown> | null;
      let next: NavItem;
      if (item?.type === 'page' && typeof item.page === 'string' && item.page) next = { type: 'page', page: item.page };
      else if (item?.type === 'system' && (NAV_SYSTEM_KEYS as readonly unknown[]).includes(item.key)) {
        next = { type: 'system', key: item.key as (typeof NAV_SYSTEM_KEYS)[number] };
      } else return { error: `Entrée invalide dans la zone ${zone}.` };
      if (seen.has(itemKey(next))) return { error: `Entrée en double dans la zone ${zone}.` };
      seen.add(itemKey(next));
      clean.push(next);
    }
    config[zone as NavZone] = clean;
  }
  return { config };
}

type PageRow = { documentId: string; title?: string | null; slug?: string | null; isActive?: boolean | null };

// Résout les références vers les pages courantes : titre et URL suivent la page ; les pages supprimées,
// désactivées ou sans slug sont ignorées.
export function resolveNavigation(config: NavConfig | null | undefined, pages: PageRow[]) {
  const byId = new Map(pages.map((page) => [page.documentId, page]));
  const zones: Record<string, Array<{ type: 'page'; title: string; url: string } | { type: 'system'; key: string }>> = {};
  for (const zone of NAV_ZONES) {
    const items = config?.[zone];
    if (!Array.isArray(items)) continue;
    type Resolved = { type: 'page'; title: string; url: string } | { type: 'system'; key: string };
    zones[zone] = items.flatMap((item): Resolved[] => {
      if (item.type === 'system') return [{ type: 'system' as const, key: item.key }];
      const page = byId.get(item.page);
      if (!page || page.isActive === false || !page.slug || !page.title) return [];
      return [{ type: 'page' as const, title: page.title, url: `/${page.slug}` }];
    });
  }
  return zones;
}
