import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Core } from '@strapi/strapi';

type Shop = { documentId: string; tenant?: string | null; name?: string | null };

const UID = {
  category: 'api::category.category', blogCategory: 'api::blog-category.blog-category', product: 'api::product.product',
  blog: 'api::blog.blog', page: 'api::page.page', home: 'api::home.home', setting: 'api::setting.setting',
};
// Ordre de recréation : les cibles des relations d'abord.
const COLLECTIONS = [UID.category, UID.blogCategory, UID.product, UID.blog, UID.page] as const;
const RELATIONS: Record<string, string[]> = {
  [UID.category]: ['parent'],
  [UID.product]: ['categories', 'relatedProducts'],
  [UID.blog]: ['category'],
  [UID.home]: ['categories', 'flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts'],
};
const HOME_COMPONENTS = ['popularTerms', 'homeIntro', 'heroSlides', 'reassuranceItems', 'banner'];
const SYSTEM_FIELDS = ['id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'locale', 'createdBy', 'updatedBy', 'localizations'];
const BACKUP_NAME = /^[\w.-]+\.json$/;
const MAX_BACKUPS = 10;
const LIMIT = 100000;

export class BackupError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Verrou partagé : un seul import ou une seule restauration à la fois par boutique. */
export const shopLocks = new Set<string>();

export type BackupInfo = { name: string; label: string; createdAt: string; counts: Record<string, number> };

type Entry = { documentId: string; published: boolean; data: Record<string, unknown>; relations: Record<string, string[]> };
type Snapshot = {
  version: 1; tenant: string; label: string; createdAt: string;
  collections: Record<string, Entry[]>;
  home: Entry | null;
  setting: Record<string, unknown> | null;
};

const backupsRoot = () => process.env.BACKUP_DIR || join(process.cwd(), 'backups');
const shopDir = (shop: Shop) => {
  if (!shop.tenant) throw new BackupError('Boutique sans identifiant (tenant).');
  return join(backupsRoot(), shop.tenant);
};

// Les médias deviennent leur identifiant (les fichiers ne sont jamais supprimés), les identifiants de composants sont retirés.
function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.mime === 'string' && typeof record.hash === 'string') return record.id;
    return Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'id').map(([key, v]) => [key, clean(v)]));
  }
  return value;
}

function toEntry(doc: any, uid: string, published: Set<string>): Entry {
  const relations: Record<string, string[]> = {};
  const relationFields = RELATIONS[uid] ?? [];
  for (const field of relationFields) {
    const value = doc[field];
    relations[field] = (Array.isArray(value) ? value : value ? [value] : []).map((r: any) => r.documentId).filter(Boolean);
  }
  const data = Object.fromEntries(Object.entries(doc).filter(([key]) => !SYSTEM_FIELDS.includes(key) && !relationFields.includes(key)).map(([k, v]) => [k, clean(v)]));
  return { documentId: doc.documentId, published: published.has(doc.documentId), data, relations };
}

function relationPopulate(uid: string) {
  return Object.fromEntries((RELATIONS[uid] ?? []).map((field) => [field, { fields: ['documentId'] }]));
}

async function snapshot(strapi: Core.Strapi, shop: Shop, label: string): Promise<Snapshot> {
  const docs = (uid: string) => (strapi as any).documents(uid);
  const collections: Record<string, Entry[]> = {};
  for (const uid of COLLECTIONS) {
    const options = { filters: { tenant: shop.tenant }, populate: relationPopulate(uid), limit: LIMIT };
    const drafts = await docs(uid).findMany({ ...options, status: 'draft' });
    const published = new Set<string>(
      (await docs(uid).findMany({ filters: options.filters, fields: ['documentId'], status: 'published', limit: LIMIT })).map((d: any) => d.documentId),
    );
    // Sans brouillon/publication (page), toutes les versions sont publiées.
    const noDraft = !(strapi.contentTypes as any)[uid].options?.draftAndPublish;
    collections[uid] = drafts.map((d: any) => toEntry(d, uid, noDraft ? new Set([d.documentId]) : published));
  }

  const shopFilter = { shop: { documentId: shop.documentId } };
  const homeDoc = await docs(UID.home).findFirst({
    filters: shopFilter, status: 'draft',
    populate: { ...relationPopulate(UID.home), ...Object.fromEntries(HOME_COMPONENTS.map((c) => [c, { populate: '*' }])) },
  });
  const homePublished = homeDoc ? await docs(UID.home).findFirst({ filters: shopFilter, status: 'published', fields: ['documentId'] }) : null;
  const home = homeDoc ? toEntry(homeDoc, UID.home, new Set(homePublished ? [homeDoc.documentId] : [])) : null;

  const settingDoc = await docs(UID.setting).findFirst({ filters: shopFilter });
  const setting = settingDoc
    ? Object.fromEntries(Object.entries(settingDoc).filter(([key]) => ![...SYSTEM_FIELDS, 'shop'].includes(key)))
    : null;
  return { version: 1, tenant: shop.tenant ?? '', label, createdAt: new Date().toISOString(), collections, home, setting };
}

const countsOf = (s: Snapshot): Record<string, number> => ({
  products: s.collections[UID.product].length, categories: s.collections[UID.category].length,
  blogs: s.collections[UID.blog].length, pages: s.collections[UID.page].length,
});

/** Sauvegarde le contenu de la boutique (catalogue, blog, pages, accueil, réglages) dans `backups/<tenant>/`. */
export async function createBackup(strapi: Core.Strapi, shop: Shop, label: string): Promise<BackupInfo> {
  const snap = await snapshot(strapi, shop, label);
  const dir = shopDir(shop);
  mkdirSync(dir, { recursive: true });
  const name = `${snap.createdAt.replace(/[:.]/g, '-')}-${label.replace(/[^\w-]/g, '')}.json`;
  writeFileSync(join(dir, name), JSON.stringify(snap));
  for (const old of readdirSync(dir).filter((f) => BACKUP_NAME.test(f)).sort().reverse().slice(MAX_BACKUPS)) rmSync(join(dir, old), { force: true });
  return { name, label, createdAt: snap.createdAt, counts: countsOf(snap) };
}

export function listBackups(shop: Shop): BackupInfo[] {
  const dir = shopDir(shop);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => BACKUP_NAME.test(f)).sort().reverse().flatMap((name) => {
    try {
      const snap = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Snapshot;
      return [{ name, label: snap.label, createdAt: snap.createdAt, counts: countsOf(snap) }];
    } catch { return []; }
  });
}

async function removeAll(strapi: Core.Strapi, shop: Shop) {
  const docs = (uid: string) => (strapi as any).documents(uid);
  const where = (uid: string) => (uid === UID.home ? { shop: { documentId: shop.documentId } } : { tenant: shop.tenant });
  for (const uid of [UID.product, UID.blog, UID.category, UID.blogCategory, UID.page, UID.home]) {
    const rows = await strapi.db.query(uid as any).findMany({ where: where(uid), select: ['documentId'] });
    for (const documentId of new Set(rows.map((r: any) => r.documentId).filter(Boolean))) await docs(uid).delete({ documentId });
  }
}

/** Remplace le contenu de la boutique par celui d'une sauvegarde (une sauvegarde « avant-restauration » est créée avant). */
export async function restoreBackup(strapi: Core.Strapi, shop: Shop, name: string): Promise<BackupInfo> {
  if (!BACKUP_NAME.test(name)) throw new BackupError('Nom de sauvegarde invalide.');
  const file = join(shopDir(shop), name);
  if (!existsSync(file)) throw new BackupError('Sauvegarde introuvable.', 404);
  let snap: Snapshot;
  try { snap = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new BackupError('Sauvegarde illisible.'); }
  if (snap.version !== 1 || snap.tenant !== shop.tenant) throw new BackupError('Cette sauvegarde n\'appartient pas à cette boutique.');
  if (shopLocks.has(shop.documentId)) throw new BackupError('Un import ou une restauration est déjà en cours pour cette boutique.', 409);

  shopLocks.add(shop.documentId);
  try {
    await createBackup(strapi, shop, 'avant-restauration');
    await strapi.requestContext.run(undefined as any, async () => {
      await removeAll(strapi, shop);
      await recreate(strapi, shop, snap);
    });
  } finally {
    shopLocks.delete(shop.documentId);
  }
  return { name, label: snap.label, createdAt: snap.createdAt, counts: countsOf(snap) };
}

async function recreate(strapi: Core.Strapi, shop: Shop, snap: Snapshot) {
  const docs = (uid: string) => (strapi as any).documents(uid);
  const ids = new Map<string, string>(); // ancien documentId -> nouveau
  const mapped = (list: string[] | undefined) => (list ?? []).map((id) => ids.get(id)).filter((id): id is string => Boolean(id));

  // Relations entre documents du même type (parent, produits liés) : posées une fois tous les documents recréés.
  for (const uid of COLLECTIONS) {
    for (const entry of snap.collections[uid] ?? []) {
      const initial = Object.fromEntries(Object.entries(entry.relations).filter(([field]) => !['parent', 'relatedProducts'].includes(field)).map(
        ([field, list]) => [field, field === 'category' ? mapped(list)[0] ?? null : mapped(list)],
      ));
      const created = await docs(uid).create({ data: { ...entry.data, ...initial }, ...(entry.published ? { status: 'published' } : {}) });
      ids.set(entry.documentId, created.documentId);
    }
  }
  for (const uid of [UID.category, UID.product]) {
    for (const entry of snap.collections[uid] ?? []) {
      const data: Record<string, unknown> = {};
      if (uid === UID.category && entry.relations.parent?.length) data.parent = mapped(entry.relations.parent)[0];
      if (uid === UID.product && entry.relations.relatedProducts?.length) data.relatedProducts = mapped(entry.relations.relatedProducts);
      if (!Object.keys(data).length) continue;
      await docs(uid).update({ documentId: ids.get(entry.documentId), data, ...(entry.published ? { status: 'published' } : {}) });
    }
  }

  if (snap.home) {
    const relations = Object.fromEntries(Object.entries(snap.home.relations).map(([field, list]) => [field, mapped(list)]));
    const created = await docs(UID.home).create({ data: { ...snap.home.data, ...relations, shop: shop.documentId } });
    if (snap.home.published) await docs(UID.home).publish({ documentId: created.documentId });
  }

  if (snap.setting) {
    const setting = await docs(UID.setting).findFirst({ filters: { shop: { documentId: shop.documentId } } });
    if (setting) {
      // La navigation référence les pages par documentId : on le remplace par celui des pages recréées.
      let navigation = JSON.stringify(snap.setting.navigation ?? null);
      for (const [oldId, newId] of ids) navigation = navigation.replaceAll(`"${oldId}"`, `"${newId}"`);
      await docs(UID.setting).update({ documentId: setting.documentId, data: { ...snap.setting, navigation: JSON.parse(navigation) } });
    }
  }
}
