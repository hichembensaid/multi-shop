import type { Core } from '@strapi/strapi';
import type localProvider from '@strapi/provider-upload-local';
import { mkdir, rename as fsRename, rm, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

type LocalProvider = ReturnType<typeof localProvider.init>;
type UploadFile = Parameters<LocalProvider['upload']>[0];
type FolderRow = { id: number; name: string; pathId: number; path: string; parent?: { id: number } | null };

// Le provider local joint hash+ext à uploads/ sans assainir les sous-chemins :
// préfixer le hash par "dossier/sous-dossier/" dirige l'écriture vers le
// sous-dossier voulu. Le hash interne reste nu (sans préfixe) ; seule l'URL
// porte le chemin du dossier, comme dans les versions antérieures.
function withFolderPrefix(file: UploadFile, prefix: string): UploadFile {
  return { ...file, hash: `${prefix}/${file.hash}`, url: `/uploads/${prefix}/${file.hash}${file.ext ?? ''}` };
}

/**
 * Range le Media Library de façon générique : tout fichier uploadé dans un
 * dossier de la médiathèque (créé depuis l'admin, n'importe lequel, y compris
 * un futur sous-dossier) est écrit physiquement dans le sous-dossier
 * correspondant de public/uploads/ (ex. uploads/test/...) au lieu de la
 * racine uploads/. Le chemin physique est dérivé du chemin de noms du dossier
 * (dossier "test" -> /test, parent "a" + enfant "b" -> /a/b).
 *
 * Aucun script n'est nécessaire : les dossiers sont créés/renombrés/déplacés/
 * supprimés depuis l'admin Strapi et le disque suit automatiquement.
 */
export async function configureMediaLibraryFolders(strapi: Core.Strapi) {
  if (strapi.config.get('plugin::upload.provider') !== 'local') {
    throw new Error('Media Library folder routing requires the local upload provider.');
  }

  const uploadsDir = path.join(strapi.dirs.static.public, 'uploads');
  const FOLDER_UID = 'plugin::upload.folder';
  // Le dossier racine de la médiathèque ("API Uploads") a toujours pathId 1.
  // Ne pas se fier à parent:null : un dossier créé via l'API sans parent a
  // aussi parent null et serait confondu avec la racine.
  const rootFolder = await strapi.db.query(FOLDER_UID).findOne({ where: { path: '/1' }, select: ['id'] });
  const ROOT_FOLDER_ID = (rootFolder?.id as number | undefined) ?? 1;
  const provider: LocalProvider = strapi.plugin('upload').provider;

  function sanitizeSegment(name: string): string {
    return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '_') || '_';
  }

  // Chemin physique (relatif à uploads/) d'un dossier de la médiathèque,
  // construit à partir de ses noms (et de ceux de ses ancêtres). Le dossier
  // racine de la médiathèque ("API Uploads", id 1) correspond à uploads/
  // lui-même et n'ajoute pas de segment.
  async function folderDirSegments(folderId: number): Promise<string[]> {
    const folders = await strapi.db.query(FOLDER_UID).findMany({ populate: { parent: true } });
    const byId = new Map<number, FolderRow>();
    for (const folder of folders as FolderRow[]) byId.set(folder.id, folder);
    const segments: string[] = [];
    let current: FolderRow | undefined = byId.get(folderId);
    // Garde-fou contre les cycles accidentels dans la hiérarchie des dossiers.
    for (let depth = 0; current && depth < 20; depth += 1) {
      if (current.id === ROOT_FOLDER_ID) break;
      segments.unshift(sanitizeSegment(current.name));
      current = current.parent?.id !== undefined ? byId.get(current.parent.id) : undefined;
    }
    return segments;
  }

  // Le provider joint hash+ext à uploads/ sans assainir les sous-chemins :
  // préfixer le hash par "dossier/sous-dossier/" dirige l'écriture
  // (upload, replace, delete) vers le sous-dossier voulu. On renvoie une copie
  // dont on réinjecte hash ET url sur l'objet d'origine : le plugin persiste
  // l'objet reçu, et le provider (ainsi que les wrappers en dessous, ex.
  // commerce-uploads) recopient l'url de la copie sur l'original.
  async function folderPrefixedFile(file: UploadFile): Promise<UploadFile> {
    const rawFolder = (file as { folder?: unknown }).folder;
    const id = typeof rawFolder === 'number' ? rawFolder
      : typeof rawFolder === 'string' ? Number(rawFolder)
      : (rawFolder as { id?: number } | null)?.id;
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return file;
    const segments = await folderDirSegments(id);
    if (segments.length === 0) return file;
    const filename = `${file.hash}${file.ext ?? ''}`;
    if (!filename || path.basename(filename) !== filename) {
      throw new Error('Invalid upload filename.');
    }
    const prefix = segments.join('/');
    // Déjà préfixé (ex. wrapper commerce avec ?mediaFolder=) : ne pas doubler.
    if (file.hash.startsWith(`${prefix}/`) || file.url?.startsWith(`/uploads/${prefix}/`)) return file;
    await mkdir(path.join(uploadsDir, ...segments), { recursive: true });
    // L'original garde son hash nu ; seule la copie préfixée est écrite.
    return withFolderPrefix(file, prefix);
  }

  const original = {
    upload: provider.upload.bind(provider),
    uploadStream: provider.uploadStream.bind(provider),
    replace: provider.replace.bind(provider),
    replaceStream: provider.replaceStream.bind(provider),
    delete: provider.delete.bind(provider),
  };

  // Le wrapper commerce (optimizeImage) convertit en .webp sur la copie :
  // réinjecter ext/mime/taille sur l'original pour que la base reste cohérente
  // avec le fichier réellement écrit (sinon hash+ext ne retrouve plus le
  // fichier à la suppression).
  function copyOptimized(file: UploadFile, target: UploadFile) {
    file.url = target.url;
    file.ext = target.ext;
    file.mime = target.mime;
    file.size = target.size;
    file.width = target.width;
    file.height = target.height;
  }

  provider.upload = async (file) => {
    const target = await folderPrefixedFile(file);
    await original.upload(target);
    copyOptimized(file, target);
  };
  provider.uploadStream = async (file) => {
    const target = await folderPrefixedFile(file);
    await original.uploadStream(target);
    copyOptimized(file, target);
  };
  provider.replace = async (file, oldFile) => {
    const target = await folderPrefixedFile(file);
    await original.replace(target, await folderPrefixedFile(oldFile));
    copyOptimized(file, target);
  };
  provider.replaceStream = async (file, oldFile) => {
    const target = await folderPrefixedFile(file);
    await original.replaceStream(target, await folderPrefixedFile(oldFile));
    copyOptimized(file, target);
  };
  // À la suppression, le hash en base est nu : on le préfixe à partir de l'URL
  // (qui porte le sous-dossier) plutôt que de la relation folder, car le plugin
  // ne transmet pas toujours folder ici. folderPrefixedFile ne préfixe que si
  // l'URL n'est pas déjà préfixée, donc pas de double préfixe.
  provider.delete = async (file) => {
    const sub = file.url?.startsWith('/uploads/')
      ? path.posix.dirname(file.url.slice('/uploads/'.length))
      : '.';
    const target = (sub && sub !== '.' && !file.hash.startsWith(`${sub}/`))
      ? { ...file, hash: `${sub}/${file.hash}` }
      : file;
    await original.delete(target);
    // Filet de sécurité : le provider local résout silencieusement si le
    // fichier est introuvable (et l'ext en base peut être périmé après
    // conversion webp). On supprime directement par le nom porté par l'URL.
    if (file.url?.startsWith('/uploads/')) {
      const dir = sub && sub !== '.' ? path.join(uploadsDir, ...sub.split('/')) : uploadsDir;
      const diskPath = path.join(dir, path.posix.basename(file.url));
      try {
        if (existsSync(diskPath)) await unlink(diskPath);
      } catch {
        // fichier déjà supprimé ou droits : le provider a fait son travail
      }
    }
  };

  // ---- Synchronisation disque quand les dossiers bougent depuis l'admin ----

  // Map chemin-id ("/1/4") -> chemin de noms ("blog"), pour traduire les
  // folderPath de la base en chemins physiques.
  async function folderNamePaths(): Promise<Map<string, string>> {
    const folders = await strapi.db.query(FOLDER_UID).findMany({ populate: { parent: true } });
    const byId = new Map<number, FolderRow>();
    for (const folder of folders as FolderRow[]) byId.set(folder.id, folder);
    const result = new Map<string, string>();
    for (const folder of byId.values()) {
      const segments: string[] = [];
      let current: FolderRow | undefined = folder;
      for (let depth = 0; current && depth < 20; depth += 1) {
        // La racine de la médiathèque correspond à uploads/ : pas de segment.
        if (current.id === ROOT_FOLDER_ID) break;
        segments.unshift(sanitizeSegment(current.name));
        current = current.parent?.id !== undefined ? byId.get(current.parent.id) : undefined;
      }
      result.set(folder.path, segments.join('/'));
    }
    return result;
  }

  async function moveDiskTree(from: string, to: string) {
    if (from === to) return;
    const fromDir = path.join(uploadsDir, ...from.split('/'));
    const toDir = path.join(uploadsDir, ...to.split('/'));
    try {
      await mkdir(path.dirname(toDir), { recursive: true });
      await fsRename(fromDir, toDir);
    } catch {
      // Dossier physique inexistant ou cible déjà prise : ignorer.
    }
  }

  // Déplace physiquement les fichiers dont l'URL est sous `oldPrefix` vers
  // `newPrefix` et met à jour leur URL en base.
  async function relocateUrlPrefix(oldPrefix: string, newPrefix: string) {
    if (oldPrefix === newPrefix) return;
    const files = await strapi.db.query('plugin::upload.file').findMany({
      select: ['id', 'url', 'hash'],
      where: { url: { $startsWith: oldPrefix } },
    });
    for (const file of files) {
      const url: string = file.url;
      const wanted = `${newPrefix}${url.slice(oldPrefix.length)}`;
      const from = path.join(uploadsDir, ...url.slice('/uploads/'.length).split('/'));
      const to = path.join(uploadsDir, ...wanted.slice('/uploads/'.length).split('/'));
      try {
        await mkdir(path.dirname(to), { recursive: true });
        await fsRename(from, to);
      } catch {
        // Fichier déjà déplacé ou absent : on corrige quand même l'URL.
      }
      // Le hash en base reste nu (sans préfixe de dossier).
      const data: Record<string, unknown> = { url: wanted };
      if (typeof file.hash === 'string') {
        const newHash = path.posix.basename(wanted).slice(0, path.posix.basename(wanted).length - path.posix.extname(wanted).length);
        if (file.hash !== newHash) data.hash = newHash;
      }
      await strapi.db.query('plugin::upload.file').update({ where: { id: file.id }, data });
    }
  }

  // Rattrape les fichiers dont l'URL ne correspond pas au dossier courant
  // (dossier renommé/déplacé, fichiers déplacés entre dossiers, reprise de
  // données). Idempotent.
  async function relocateExistingFiles() {
    const pathToName = await folderNamePaths();
    const files = await strapi.db.query('plugin::upload.file').findMany({
      select: ['id', 'url', 'hash', 'folderPath'],
    });
    for (const file of files) {
      const url: string | undefined = file.url;
      if (!url?.startsWith('/uploads/')) continue;
      const rel = url.slice('/uploads/'.length);
      if (!rel || rel.includes('..')) continue;
      const folderPath: string | undefined = file.folderPath;
      const namePath = folderPath && folderPath !== '/' ? pathToName.get(folderPath) : '';
      const wanted = namePath ? `${namePath}/${path.posix.basename(rel)}` : path.posix.basename(rel);
      if (rel === wanted) continue;
      const from = path.join(uploadsDir, ...rel.split('/'));
      const to = path.join(uploadsDir, ...wanted.split('/'));
      try {
        await mkdir(path.dirname(to), { recursive: true });
        await fsRename(from, to);
      } catch {
        // Fichier absent : ignorer.
      }
      const data: Record<string, unknown> = { url: `/uploads/${wanted}` };
      // Le hash en base reste nu (sans préfixe de dossier).
      if (typeof file.hash === 'string') {
        const base = path.posix.basename(wanted);
        const newHash = base.slice(0, base.length - path.posix.extname(base).length);
        if (file.hash !== newHash) data.hash = newHash;
      }
      await strapi.db.query('plugin::upload.file').update({ where: { id: file.id }, data });
    }
  }

  // Les controllers du plugin appellent le service folder via getService, qui
  // renvoie le même objet : patcher les méthodes suffit à observer les
  // renommages/déplacements/suppressions de dossiers faits depuis l'admin.
  const folderService = strapi.plugin('upload').service('folder') as {
    update: (id: number, folderData: { name?: string; parent?: number | null }, opts?: unknown) => Promise<unknown>;
    deleteByIds: (ids: number[], opts?: unknown) => Promise<unknown>;
  };

  const originalFolderUpdate = folderService.update.bind(folderService);
  folderService.update = async (id, folderData, opts) => {
    const before = await folderNamePaths();
    const result = await originalFolderUpdate(id, folderData, opts);
    const after = await folderNamePaths();
    // Renommage/déplacement : déplacer l'arbre physique puis corriger les URL.
    for (const [folderPath, oldNamePath] of before) {
      const newNamePath = after.get(folderPath);
      if (newNamePath === undefined || newNamePath === oldNamePath) continue;
      await moveDiskTree(oldNamePath, newNamePath);
      await relocateUrlPrefix(`/uploads/${oldNamePath}/`, newNamePath ? `/uploads/${newNamePath}/` : '/uploads/');
    }
    // Fichiers déplacés entre dossiers (bulk-move) ou URL devenues divergentes.
    await relocateExistingFiles();
    return result;
  };

  const originalDeleteByIds = folderService.deleteByIds.bind(folderService);
  folderService.deleteByIds = async (ids, opts) => {
    const namePaths = await folderNamePaths();
    const folders = await strapi.db.query(FOLDER_UID).findMany({
      select: ['id', 'path'],
      where: { id: { $in: ids } },
    });
    const dirs = folders
      .map((folder) => namePaths.get((folder as { path: string }).path))
      .filter((namePath): namePath is string => Boolean(namePath));
    const result = await originalDeleteByIds(ids, opts);
    // Les fichiers sont supprimés par le plugin ; l'arbre physique suit.
    for (const namePath of dirs) {
      await rm(path.join(uploadsDir, ...namePath.split('/')), { recursive: true, force: true }).catch(() => undefined);
    }
    return result;
  };

  await relocateExistingFiles();
}
