import type { Core } from '@strapi/strapi';
import type localProvider from '@strapi/provider-upload-local';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { optimizeImage } from './image-optimize';
import { deleteVariants, isVariantName, writeVariants } from './image-variants';



type LocalProvider = ReturnType<typeof localProvider.init>;
type UploadFile = Parameters<LocalProvider['upload']>[0];

export async function configureCommerceUploads(strapi: Core.Strapi) {
  if (strapi.config.get('plugin::upload.provider') !== 'local') {
    throw new Error('Commerce upload directories require the local upload provider.');
  }
  await mkdir(path.join(strapi.dirs.static.public, 'uploads', 'category'), { recursive: true });
  await mkdir(path.join(strapi.dirs.static.public, 'uploads', 'product'), { recursive: true });
  await mkdir(path.join(strapi.dirs.static.public, 'uploads', 'blog'), { recursive: true });
  await mkdir(path.join(strapi.dirs.static.public, 'uploads', 'setting'), { recursive: true });
  const provider: LocalProvider = strapi.plugin('upload').provider;
  const original = {
    upload: provider.upload.bind(provider),
    uploadStream: provider.uploadStream.bind(provider),
    replace: provider.replace.bind(provider),
    replaceStream: provider.replaceStream.bind(provider),
    delete: provider.delete.bind(provider),
  };
  function fileFolder(file: UploadFile) {
    if (file.url?.startsWith('/uploads/category/')) return 'category';
    if (file.url?.startsWith('/uploads/product/')) return 'product';
    if (file.url?.startsWith('/uploads/blog/')) return 'blog';
    if (file.url?.startsWith('/uploads/setting/')) return 'setting';
    return undefined;
  }
  function requestedFolder() {
    const folder = strapi.requestContext.get()?.query.mediaFolder;
    return folder === 'category' || folder === 'product' || folder === 'blog' || folder === 'setting' ? folder : undefined;
  }

  function localFile(file: UploadFile, folder?: 'category' | 'product' | 'blog' | 'setting'): UploadFile {
    if (!folder) return file;
    const filename = `${file.hash}${file.ext ?? ''}`;
    if (!filename || path.basename(filename) !== filename || filename.includes('\\')
      || filename.includes('/') || filename === '.' || filename === '..') {
      throw new Error('Invalid commerce upload filename.');
    }
    return { ...file, hash: `${folder}/${file.hash}` };
  }

  const productDir = path.join(strapi.dirs.static.public, 'uploads', 'product');
  async function ensureVariants(file: UploadFile, folder?: string) {
    const name = `${file.hash.replace(/^product\//, '')}${file.ext ?? ''}`;
    if (folder !== 'product' || !file.buffer || !file.mime?.startsWith('image/') || isVariantName(name)) return;
    try {
      await writeVariants(file.buffer, productDir, name);
    } catch (error) {
      strapi.log.warn(`Variantes small/large ignorées : ${(error as Error).message}`);
    }
  }

  async function upload(file: UploadFile, method: 'upload' | 'uploadStream') {
    await optimizeImage(file);
    const folder = requestedFolder();
    const target = localFile(file, folder);
    await original[file.buffer ? 'upload' : method](target);
    file.url = target.url;
    await ensureVariants(file, folder);
  }

  async function replace(file: UploadFile, oldFile: UploadFile, method: 'replace' | 'replaceStream') {
    await optimizeImage(file);
    const folder = requestedFolder() ?? fileFolder(oldFile);
    const target = localFile(file, folder);
    await original[file.buffer ? 'replace' : method](target, localFile(oldFile, fileFolder(oldFile)));
    file.url = target.url;
    await ensureVariants(file, folder);
  }

  provider.upload = (file) => upload(file, 'upload');
  provider.uploadStream = (file) => upload(file, 'uploadStream');
  provider.replace = (file, oldFile) => replace(file, oldFile, 'replace');
  provider.replaceStream = (file, oldFile) => replace(file, oldFile, 'replaceStream');
  provider.delete = async (file) => {
    const folder = fileFolder(file);
    await original.delete(localFile(file, folder));
    const name = `${file.hash}${file.ext ?? ''}`;
    if (folder === 'product' && !isVariantName(name)) await deleteVariants(productDir, name);
  };
}
