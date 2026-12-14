import sharp from 'sharp';
import type { Readable } from 'node:stream';

/** Dimension maximale (px) du grand côté : suffisant pour l'affichage boutique (retina inclus). */
const MAX_SIZE = 1600;
const WEBP_QUALITY = 80;
const CONVERTIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface OptimizableFile {
  mime?: string;
  ext?: string;
  size?: number;
  width?: number;
  height?: number;
  buffer?: Buffer;
  stream?: Readable;
  getStream?: () => Readable;
}

async function toBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * Redimensionne (max 1600 px) et convertit en WebP un JPEG/PNG/WebP envoyé.
 * Le fichier est modifié en place (buffer, ext, mime, size, dimensions) avant l'écriture sur disque.
 * En cas d'échec, le fichier d'origine est conservé.
 */
export async function optimizeImage(input: unknown): Promise<void> {
  const file = input as OptimizableFile;
  if (!file.mime || !CONVERTIBLE.has(file.mime)) return;
  try {
    const source = file.buffer ?? (file.getStream ? await toBuffer(file.getStream()) : file.stream ? await toBuffer(file.stream) : undefined);
    if (!source) return;
    const { data, info } = await sharp(source)
      .rotate()
      .resize({ width: MAX_SIZE, height: MAX_SIZE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    file.buffer = data;
    file.stream = undefined;
    file.ext = '.webp';
    file.mime = 'image/webp';
    file.size = Number((data.length / 1024).toFixed(2));
    file.width = info.width;
    file.height = info.height;
  } catch (error) {
    strapi.log.warn(`Optimisation d'image ignorée : ${(error as Error).message}`);
  }
}

