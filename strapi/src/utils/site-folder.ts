import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

type ShopLike = { name: string; slug: string; domain?: string | null };

// Dossier du store (développement local uniquement) : STORE_DIR ou ../store à côté de strapi.
export function storeDir(): string | null {
  if (process.env.NODE_ENV === 'production' && !process.env.STORE_DIR) return null;
  const dir = resolve(process.env.STORE_DIR || join(process.cwd(), '..', 'store'));
  return existsSync(join(dir, 'scripts', 'new-site.mjs')) ? dir : null;
}

const validId = (id: string) => /^[a-z][a-z0-9-]{1,39}$/.test(id);

/** Crée store/src/app/sites/<slug>/ depuis _template (script `site:new`) et régénère le registre. */
export function createSiteFolder(strapi: any, shop: ShopLike): void {
  const dir = storeDir();
  if (!dir || !validId(shop.slug)) return;
  if (existsSync(join(dir, 'src', 'app', 'sites', shop.slug))) return;
  try {
    execFileSync(process.execPath, [
      join(dir, 'scripts', 'new-site.mjs'), shop.slug,
      '--name', shop.name, '--domain', shop.domain || `${shop.slug}.tn`,
    ], { cwd: dir, stdio: 'pipe' });
    strapi.log.info(`Dossier du site créé : store/src/app/sites/${shop.slug}`);
  } catch (error) {
    strapi.log.warn(`Création du dossier du site « ${shop.slug} » impossible : ${(error as Error).message}`);
  }
}

/** Supprime le dossier du site et régénère le registre. */
export function removeSiteFolder(strapi: any, shop: ShopLike): void {
  const dir = storeDir();
  if (!dir || !validId(shop.slug)) return;
  const target = join(dir, 'src', 'app', 'sites', shop.slug);
  if (!existsSync(target)) return;
  try {
    rmSync(target, { recursive: true, force: true });
    execFileSync(process.execPath, [join(dir, 'scripts', 'generate-sites.mjs')], { cwd: dir, stdio: 'pipe' });
    strapi.log.info(`Dossier du site supprimé : store/src/app/sites/${shop.slug}`);
  } catch (error) {
    strapi.log.warn(`Suppression du dossier du site « ${shop.slug} » impossible : ${(error as Error).message}`);
  }
}
