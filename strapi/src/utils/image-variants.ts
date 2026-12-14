import sharp from 'sharp';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Largeur max (px) de chaque variante ; jamais d'agrandissement. */
export const VARIANT_WIDTHS = { small: 500, large: 1000 } as const;
const VARIANT_PREFIX = /^(?:thumbnail|small|medium|large)_/;

export function isVariantName(name: string): boolean {
  return VARIANT_PREFIX.test(path.basename(name));
}

/** Écrit small_<nom> et large_<nom> à côté du fichier, dans tous les cas (même si l'image est petite). */
export async function writeVariants(source: Buffer, dir: string, filename: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  for (const [prefix, width] of Object.entries(VARIANT_WIDTHS)) {
    const data = await sharp(source)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    await writeFile(path.join(dir, `${prefix}_${filename}`), data);
  }
}

export async function deleteVariants(dir: string, filename: string): Promise<void> {
  for (const prefix of Object.keys(VARIANT_WIDTHS)) {
    await unlink(path.join(dir, `${prefix}_${filename}`)).catch(() => undefined);
  }
}

