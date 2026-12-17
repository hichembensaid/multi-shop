import { baseDomains } from './shop-context';

const SHOP_UID = 'api::shop.shop';
const CACHE_MS = 60_000;
const DEV_PORTS = [4200, 4300, 4000];

type ShopRow = { slug?: string | null; domain?: string | null; subdomain?: string | null };

// Origines CORS des boutiques actives (domaine, www, sous-domaines des domaines parents).
export function shopOrigins(shops: ShopRow[], production = process.env.NODE_ENV === 'production'): string[] {
  const hosts = new Set<string>();
  for (const shop of shops) {
    const domain = shop.domain?.trim().toLowerCase();
    if (domain) {
      hosts.add(domain);
      hosts.add(`www.${domain.replace(/^www\./, '')}`);
    }
    for (const label of [shop.subdomain, shop.slug]) {
      if (label) baseDomains().forEach((base) => hosts.add(`${label.trim().toLowerCase()}.${base}`));
    }
  }
  const origins: string[] = [];
  for (const host of hosts) {
    origins.push(`https://${host}`);
    if (!production) origins.push(`http://${host}`, ...DEV_PORTS.map((port) => `http://${host}:${port}`));
  }
  return origins;
}

// Fonction `origin` de strapi::cors : origines fixes + boutiques actives, mises en cache 60 s.
export function shopCorsOrigin(staticOrigins: string[]) {
  let cached: { at: number; origins: string[] } | null = null;
  return async (): Promise<string[]> => {
    if (!cached || Date.now() - cached.at > CACHE_MS) {
      try {
        const shops = (await strapi.db.query(SHOP_UID).findMany({
          where: { shopStatus: 'active' }, select: ['slug', 'domain', 'subdomain'],
        })) as ShopRow[];
        cached = { at: Date.now(), origins: shopOrigins(shops) };
      } catch {
        cached = { at: Date.now() - CACHE_MS + 5_000, origins: cached?.origins ?? [] };
      }
    }
    return [...staticOrigins, ...cached.origins];
  };
}
