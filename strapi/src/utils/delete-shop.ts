import type { Core } from '@strapi/strapi';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { TENANT_UIDS } from './shop-context';

const SHOP_UID = 'api::shop.shop';
const FILE_UID = 'plugin::upload.file';
const FOLDER_UID = 'plugin::upload.folder';
const USER_UID = 'plugin::users-permissions.user';
// Contenus rattachés à la boutique par une relation (et non par le champ tenant).
const SHOP_RELATION_UIDS = ['api::setting.setting', 'api::home.home'];

type Shop = { id: number; documentId: string; slug: string; tenant?: string | null; owner?: { id: number; userType?: string | null } | null };

export type ShopDeletion = { documents: number; files: number; folders: number; ownerDeleted: boolean };

const safeName = (value: string | null | undefined) => (value && /^[a-z0-9][a-z0-9-]*$/i.test(value) ? value : null);

async function deleteDocuments(strapi: Core.Strapi, uid: string, where: Record<string, unknown>): Promise<number> {
  const rows = await strapi.db.query(uid as any).findMany({ where, select: ['documentId'] });
  const ids = [...new Set(rows.map((row: { documentId: string }) => row.documentId).filter(Boolean))] as string[];
  for (const documentId of ids) await strapi.documents(uid as any).delete({ documentId });
  return ids.length;
}

// Dossiers d'uploads propres à la boutique (slug et tenant), sauf s'ils appartiennent aussi à une autre boutique.
async function uploadDirectories(strapi: Core.Strapi, shop: Shop): Promise<string[]> {
  const others = await strapi.db.query(SHOP_UID).findMany({ where: { id: { $ne: shop.id } }, select: ['slug', 'tenant'] });
  const taken = new Set(others.flatMap((other: { slug?: string; tenant?: string }) => [other.slug, other.tenant]).filter(Boolean));
  return [...new Set([safeName(shop.slug), safeName(shop.tenant)])].filter((name): name is string => !!name && !taken.has(name));
}

async function deleteUploads(strapi: Core.Strapi, names: string[]): Promise<{ files: number; folders: number }> {
  const upload = strapi.plugin('upload').service('upload');
  const folders = await strapi.db.query(FOLDER_UID).findMany({ populate: { parent: true } });
  const root = folders.find((folder: any) => folder.path === '/1') ?? folders.find((folder: any) => !folder.parent);
  const shopFolders = folders.filter((folder: any) => names.includes(folder.name) && folder.parent?.id === root?.id);
  const folderIds = new Set<number>();
  for (const base of shopFolders) {
    for (const folder of folders) if (folder.path === base.path || String(folder.path).startsWith(`${base.path}/`)) folderIds.add(folder.id);
  }

  const urlFilters = names.map((name) => ({ url: { $startsWith: `/uploads/${name}/` } }));
  const files = await strapi.db.query(FILE_UID).findMany({
    where: { $or: [...urlFilters, ...(folderIds.size ? [{ folder: { id: { $in: [...folderIds] } } }] : [])] },
  });
  for (const file of files) await upload.remove(file);
  if (folderIds.size) await strapi.db.query(FOLDER_UID).deleteMany({ where: { id: { $in: [...folderIds] } } });

  // Fichiers restants sur disque (images référencées par chemin, variantes, orphelins).
  const uploadsRoot = path.join(strapi.dirs.static.public, 'uploads');
  await mkdir(uploadsRoot, { recursive: true });
  for (const name of names) {
    const target = path.resolve(uploadsRoot, name);
    if (path.dirname(target) === path.resolve(uploadsRoot)) await rm(target, { recursive: true, force: true });
  }
  return { files: files.length, folders: folderIds.size };
}

// Supprime la boutique et tout ce qui lui appartient : contenus (produits, commandes, pages, blog…), réglages,
// accueil, fichiers et dossiers d'uploads. À appeler hors contexte de requête (le middleware de tenant filtrerait).
export async function deleteShop(strapi: Core.Strapi, shop: Shop, options: { deleteOwner?: boolean } = {}): Promise<ShopDeletion> {
  let documents = 0;
  if (shop.tenant) {
    for (const uid of TENANT_UIDS) documents += await deleteDocuments(strapi, uid, { tenant: shop.tenant });
  }
  for (const uid of SHOP_RELATION_UIDS) documents += await deleteDocuments(strapi, uid, { shop: { id: shop.id } });

  const { files, folders } = await deleteUploads(strapi, await uploadDirectories(strapi, shop));

  await strapi.db.query(SHOP_UID).delete({ where: { id: shop.id } });
  let ownerDeleted = false;
  if (options.deleteOwner && shop.owner && shop.owner.userType === 'shop') {
    await strapi.db.query(USER_UID).delete({ where: { id: shop.owner.id } });
    ownerDeleted = true;
  }
  return { documents, files, folders, ownerDeleted };
}
