import type { Core } from '@strapi/strapi';
import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, realpath } from 'node:fs/promises';
import path from 'node:path';

// Duplique un fichier local de /uploads et renvoie la nouvelle URL. Les URLs externes ou
// introuvables sont conservées telles quelles. Les nouvelles URLs sont ajoutées à `created`.
export async function copyImage(strapi: Core.Strapi, url: string, created: string[]) {
  if (!url.startsWith('/uploads/')) return url;
  const relative = url.slice('/uploads/'.length);
  const parts = relative.split('/');
  if (!relative || relative.includes('\\') || parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Invalid local image path.');
  }

  const root = await realpath(path.join(strapi.dirs.static.public, 'uploads'));
  let source: string;
  try {
    source = await realpath(path.resolve(root, ...parts));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return url;
    throw error;
  }
  const location = path.relative(root, source);
  if (location.startsWith('..') || path.isAbsolute(location)) throw new Error('Image path is outside the uploads directory.');

  const extension = path.posix.extname(relative);
  const directory = path.posix.dirname(relative);
  const name = `${path.posix.basename(relative, extension)}-copy-${randomBytes(4).toString('hex')}${extension}`;
  const copyRelative = directory === '.' ? name : `${directory}/${name}`;
  await copyFile(source, path.resolve(root, ...copyRelative.split('/')), constants.COPYFILE_EXCL);

  const copyUrl = `/uploads/${copyRelative}`;
  created.push(copyUrl);
  return copyUrl;
}
