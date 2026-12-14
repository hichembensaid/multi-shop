import type { Core } from '@strapi/strapi';
import { realpath, unlink } from 'node:fs/promises';
import path from 'node:path';

export function imagePaths(entry: { image?: unknown; images?: unknown } | null) {
  const images = [entry?.image, ...(Array.isArray(entry?.images) ? entry.images : [])];
  return new Set(images.filter((image): image is string => typeof image === 'string' && Boolean(image)));
}

export async function removeImages(strapi: Core.Strapi, previous: Set<string>, current: Set<string>) {
  for (const url of previous) {
    if (current.has(url) || !url.startsWith('/uploads/')) continue;
    const relative = url.slice('/uploads/'.length);
    if (!relative || relative.includes('\\') || relative.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new Error('Invalid local image path.');
    }
    const root = await realpath(path.join(strapi.dirs.static.public, 'uploads'));
    const filename = path.resolve(root, ...relative.split('/'));
    try {
      const resolved = await realpath(filename);
      const location = path.relative(root, resolved);
      if (location.startsWith('..') || path.isAbsolute(location)) {
        throw new Error('Image path is outside the uploads directory.');
      }
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      strapi.log.warn(`Removed image is already missing from disk: ${url}`);
    }
    const media = await strapi.db.query('plugin::upload.file').findOne({ where: { url } });
    if (media) {
      await strapi.plugin('upload').service('upload').remove(media);
    } else {
      try {
        await unlink(filename);
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
        strapi.log.warn(`No physical file to delete for removed image: ${url}`);
      }
    }
  }
}
