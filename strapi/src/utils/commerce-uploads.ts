import type { Core } from '@strapi/strapi';
import type localProvider from '@strapi/provider-upload-local';
import path from 'node:path';
import { optimizeImage } from './image-optimize';
import { deleteVariants, isVariantName, writeVariants } from './image-variants';
import { resolveShop } from './shop-context';

type LocalProvider = ReturnType<typeof localProvider.init>;
type UploadFile = Parameters<LocalProvider['upload']>[0];
type CommerceFolder = 'category' | 'product' | 'blog' | 'setting' | 'home' | 'media' | 'page';
const COMMERCE_FOLDERS: readonly CommerceFolder[] = ['category', 'product', 'blog', 'setting', 'home', 'media', 'page'];

// Ajoute l'optimisation d'image et les variantes produit aux uploads, et rattache
// les fichiers envoyés avec ?mediaFolder=<dossier> au dossier correspondant de la
// médiathèque. L'écriture physique dans uploads/<dossier>/ est gérée de façon
// générique par media-library-folders.ts (aucun préfixage de hash ici).
export async function configureCommerceUploads(strapi: Core.Strapi) {
  if (strapi.config.get('plugin::upload.provider') !== 'local') {
    throw new Error('Commerce upload directories require the local upload provider.');
  }

  function requestedFolder(): CommerceFolder | undefined {
    const folder = strapi.requestContext.get()?.query.mediaFolder as CommerceFolder | undefined;
    return folder !== undefined && COMMERCE_FOLDERS.includes(folder) ? folder : undefined;
  }

  // Sous-dossier d'un fichier commerce, éventuellement sous celui de sa boutique : "product" ou "<boutique>/product".
  function fileFolder(file: UploadFile): string | undefined {
    const match = /^\/uploads\/((?:[^/]+\/)*([a-z]+))\/[^/]+$/.exec(file.url ?? '');
    return match && COMMERCE_FOLDERS.includes(match[2] as CommerceFolder) ? match[1] : undefined;
  }

  // Slug de la boutique de la requête : ses fichiers vont dans uploads/<slug>/<dossier>/.
  async function requestedShopFolder(): Promise<string | undefined> {
    const ctx = strapi.requestContext.get();
    if (!ctx) return undefined;
    const shop = await resolveShop(strapi, ctx);
    return shop?.slug || undefined;
  }

  async function ensureVariants(file: UploadFile, folder?: string) {
    // Le hash peut porter le préfixe du sous-dossier (routage générique) :
    // les variantes sont écrites dans ce sous-dossier, à côté du fichier.
    const dir = path.posix.dirname(file.hash ?? '');
    const name = `${path.posix.basename(file.hash ?? '')}${file.ext ?? ''}`;
    const sub = dir && dir !== '.' ? dir : folder;
    if (!sub || path.posix.basename(sub) !== 'product' || !file.buffer || !file.mime?.startsWith('image/') || isVariantName(name)) return;
    try {
      await writeVariants(file.buffer, path.join(strapi.dirs.static.public, 'uploads', sub), name);
    } catch (error) {
      strapi.log.warn(`Variantes small/large ignorées : ${(error as Error).message}`);
    }
  }

  // 1) Rattacher les uploads ?mediaFolder= au dossier de la médiathèque pour
  // qu'ils soient visibles dans l'admin (le routage disque est générique).
  const FOLDER_UID = 'plugin::upload.folder';
  async function ensureUploadFolder(name: string, shopFolder?: string): Promise<number | undefined> {
    const folders = await strapi.db.query(FOLDER_UID).findMany({ populate: { parent: true } });
    const rootFolder = folders.find((folder) => folder.path === '/1') ?? folders.find((folder) => !folder.parent);
    let parentId = rootFolder?.id as number | undefined;
    for (const segment of shopFolder ? [shopFolder, name] : [name]) {
      const existing = folders.find((folder) => folder.name === segment
        && (shopFolder ? folder.parent?.id === parentId : true));
      if (existing) {
        parentId = existing.id as number;
        continue;
      }
      const created = await strapi.plugin('upload').service('folder').create({ name: segment, parent: parentId });
      folders.push({ ...created, parent: { id: parentId } });
      parentId = created?.id as number | undefined;
    }
    return parentId;
  }

  const uploadService = strapi.plugin('upload').service('upload') as {
    upload: (payload: { data: Record<string, any>; files: unknown }, opts?: unknown) => Promise<unknown>;
  };
  const originalServiceUpload = uploadService.upload.bind(uploadService);
  uploadService.upload = async (payload, opts) => {
    const folder = requestedFolder();
    if (folder && payload?.data) {
      const folderId = await ensureUploadFolder(folder, await requestedShopFolder());
      if (folderId) {
        // En envoi multi-fichiers, fileInfo est un TABLEAU (une entrée par
        // fichier) : le propager en objet ne garderait le dossier que sur le
        // premier fichier, les autres partiraient à la racine.
        const withFolder = (info: unknown) => ({ ...((info ?? {}) as object), folder: folderId });
        const info = payload.data.fileInfo;
        payload = {
          ...payload,
          data: {
            ...payload.data,
            fileInfo: Array.isArray(info) ? info.map(withFolder) : withFolder(info),
          },
        };
      }
    }
    return originalServiceUpload(payload, opts);
  };

  // 2) Les formats responsives générés par le plugin (thumbnail_/medium_) ne
  // portent pas de folder : sans ça ils seraient écrits à la racine uploads/
  // même quand l'original est dans un sous-dossier. On propage le folder de
  // l'original sur les fichiers générés.
  const imageService = strapi.plugin('upload').service('image-manipulation') as {
    generateThumbnail: (file: any) => Promise<any>;
    generateResponsiveFormats: (file: any) => Promise<{ file?: any }[] | null>;
  };
  const originalGenerateThumbnail = imageService.generateThumbnail.bind(imageService);
  // Médiathèque du site : uniquement la photo envoyée, sans miniature ni formats.
  imageService.generateThumbnail = async (file) => {
    if (requestedFolder() === 'media') return null;
    const thumbnail = await originalGenerateThumbnail(file);
    if (thumbnail && file?.folder !== undefined) thumbnail.folder = file.folder;
    return thumbnail;
  };
  const originalGenerateResponsiveFormats = imageService.generateResponsiveFormats.bind(imageService);
  imageService.generateResponsiveFormats = async (file) => {
    if (requestedFolder() === 'media') return [];
    const formats = await originalGenerateResponsiveFormats(file);
    if (Array.isArray(formats) && file?.folder !== undefined) {
      for (const format of formats) {
        if (format?.file) format.file.folder = file.folder;
      }
    }
    return formats;
  };

  // 3) Optimisation + variantes produit (les variantes sont écrites à côté du
  // fichier, donc dans le même sous-dossier que lui, quel qu'il soit).
  const provider: LocalProvider = strapi.plugin('upload').provider;
  const original = {
    upload: provider.upload.bind(provider),
    uploadStream: provider.uploadStream.bind(provider),
    replace: provider.replace.bind(provider),
    replaceStream: provider.replaceStream.bind(provider),
    delete: provider.delete.bind(provider),
  };

  const isMediaFile = (file: UploadFile) => path.posix.basename(fileFolder(file) ?? '') === 'media';

  async function upload(file: UploadFile, method: 'upload' | 'uploadStream') {
    if (!isMediaFile(file)) await optimizeImage(file);
    await original[file.buffer ? 'upload' : method](file);
    await ensureVariants(file, fileFolder(file));
  }

  async function replace(file: UploadFile, oldFile: UploadFile, method: 'replace' | 'replaceStream') {
    if (!isMediaFile(file)) await optimizeImage(file);
    await original[file.buffer ? 'replace' : method](file, oldFile);
    await ensureVariants(file, fileFolder(file) ?? fileFolder(oldFile));
  }

  provider.upload = (file) => upload(file, 'upload');
  provider.uploadStream = (file) => upload(file, 'uploadStream');
  provider.replace = (file, oldFile) => replace(file, oldFile, 'replace');
  provider.replaceStream = (file, oldFile) => replace(file, oldFile, 'replaceStream');
  provider.delete = async (file) => {
    // Le hash en base est nu ; c'est l'URL qui porte le sous-dossier. On
    // reconstruit le hash préfixé pour que le provider local supprime le bon
    // fichier (sinon il cherche à la racine uploads/ et ne trouve rien).
    const sub = (file.url ?? '').startsWith('/uploads/')
      ? path.posix.dirname(file.url.slice('/uploads/'.length))
      : '.';
    // Le wrapper media-library peut déjà avoir préfixé le hash : ne pas
    // préfixer deux fois (sinon le provider cherche uploads/x/x/... et ne
    // trouve rien).
    const alreadyPrefixed = (file.hash ?? '').includes('/');
    const target = (sub && sub !== '.' && !alreadyPrefixed)
      ? { ...file, hash: `${sub}/${file.hash}` }
      : file;
    const res = await original.delete(target);
    // L'ext en base peut être périmé (conversion webp) : le nom réel est celui
    // de l'URL.
    const name = file.url?.startsWith('/uploads/')
      ? path.posix.basename(file.url)
      : `${path.posix.basename(file.hash ?? '')}${file.ext ?? ''}`;
    const folder = path.posix.basename(sub !== '.' ? sub : '');
    if ((COMMERCE_FOLDERS.includes(folder as CommerceFolder) ? folder : path.posix.basename(fileFolder(file) ?? ''))
      === 'product' && !isVariantName(name)) {
      await deleteVariants(path.join(strapi.dirs.static.public, 'uploads', sub !== '.' ? sub : 'product'), name);
    }
  };
}
