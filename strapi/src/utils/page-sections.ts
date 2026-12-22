import accordion from '../page-blocks/accordion.json';
import card from '../page-blocks/card.json';
import grid from '../page-blocks/grid.json';
import hero from '../page-blocks/hero.json';
import richtext from '../page-blocks/richtext.json';
import slider from '../page-blocks/slider.json';
import tabs from '../page-blocks/tabs.json';
import testimonials from '../page-blocks/testimonials.json';

export type BlockField = {
  name: string;
  label: string;
  type: string;
  max?: number;
  min?: number;
  maxItems?: number;
  options?: string[];
  default?: unknown;
  fields?: BlockField[];
};
export type BlockDefinition = { type: string; label: string; description: string; icon: string; fields: BlockField[] };
export type PageSection = { id: string; type: string; data: Record<string, unknown> };

// Catalogue partagé par toutes les boutiques : un fichier JSON par type dans src/page-blocks.
export const PAGE_BLOCKS: BlockDefinition[] = [richtext, hero, slider, card, grid, accordion, tabs, testimonials];

export const MAX_SECTIONS = 50;
const MAX_RICHTEXT_BYTES = 200_000;
const LINK = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;
const IMAGE = /^(https?:\/\/|\/(?!\/))/i;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

class SectionError extends Error {}

/** Image d'un seed référencée par un chemin relatif (ex. « images/hero.webp »), à téléverser avant validation. */
export const isSeedImage = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && !/^(https?:\/\/|\/)/i.test(value.trim());

/** Copie profonde d'un bloc dont les champs « image » relatifs sont remplacés par `replace(chemin)`. */
export function mapBlockImages<T>(value: T, replace: (path: string) => string): T {
  if (Array.isArray(value)) return value.map((v) => mapBlockImages(v, replace)) as unknown as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'image' && isSeedImage(v) ? replace(v.trim()) : mapBlockImages(v, replace)])) as T;
  }
  return value;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function cleanField(field: BlockField, raw: unknown, path: string): unknown {
  const fail = (message: string): never => { throw new SectionError(`${path} : ${message}`); };
  const empty = raw === undefined || raw === null;
  switch (field.type) {
    case 'text':
    case 'textarea': {
      if (empty) return '';
      if (typeof raw !== 'string') return fail('texte attendu.');
      const value = raw.trim();
      if (value.length > (field.max ?? 500)) return fail(`${field.max ?? 500} caractères maximum.`);
      return value;
    }
    case 'link':
    case 'image': {
      if (empty || raw === '') return '';
      if (typeof raw !== 'string') return fail('URL attendue.');
      const value = raw.trim();
      if (value.length > 1000 || !(field.type === 'link' ? LINK : IMAGE).test(value)) return fail('URL invalide.');
      return value;
    }
    case 'boolean':
      return empty ? Boolean(field.default) : raw === true;
    case 'number': {
      const value = empty ? Number(field.default ?? field.min ?? 0) : Number(raw);
      if (!Number.isFinite(value)) return fail('nombre attendu.');
      if ((field.min !== undefined && value < field.min) || (field.max !== undefined && value > field.max)) {
        return fail(`valeur comprise entre ${field.min ?? '-∞'} et ${field.max ?? '∞'}.`);
      }
      return value;
    }
    case 'select': {
      if (empty) return field.default ?? field.options?.[0] ?? '';
      if (typeof raw !== 'string' || !field.options?.includes(raw)) return fail('option inconnue.');
      return raw;
    }
    case 'richtext': {
      if (empty) return [];
      if (typeof raw === 'string') {
        const paragraphs = raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
        return paragraphs.map((text) => ({ type: 'paragraph', children: [{ type: 'text', text }] }));
      }
      if (!Array.isArray(raw) || raw.some((node) => !isRecord(node) || typeof node.type !== 'string')) {
        return fail('contenu riche invalide.');
      }
      if (JSON.stringify(raw).length > MAX_RICHTEXT_BYTES) return fail('contenu trop volumineux.');
      return raw;
    }
    case 'list': {
      if (empty) return [];
      if (!Array.isArray(raw)) return fail('liste attendue.');
      if (raw.length > (field.maxItems ?? 50)) return fail(`${field.maxItems ?? 50} éléments maximum.`);
      return raw.map((item, index) => {
        if (!isRecord(item)) return fail(`élément ${index + 1} invalide.`);
        return cleanFields(field.fields ?? [], item, `${path}[${index + 1}]`);
      });
    }
    default:
      return fail('type de champ non pris en charge.');
  }
}

function cleanFields(fields: BlockField[], data: Record<string, unknown>, path: string) {
  const clean: Record<string, unknown> = {};
  for (const field of fields) clean[field.name] = cleanField(field, data[field.name], `${path}.${field.name}`);
  return clean;
}

// Valide la liste des sections d'une page : types du catalogue uniquement, champs inconnus retirés.
export function parseSections(input: unknown): { sections: PageSection[] } | { error: string } {
  if (!Array.isArray(input)) return { error: 'Les sections doivent être une liste.' };
  if (input.length > MAX_SECTIONS) return { error: `${MAX_SECTIONS} sections maximum.` };
  try {
    const seen = new Set<string>();
    const sections = input.map((raw, index): PageSection => {
      const path = `Section ${index + 1}`;
      if (!isRecord(raw)) throw new SectionError(`${path} invalide.`);
      const definition = PAGE_BLOCKS.find((block) => block.type === raw.type);
      if (!definition) throw new SectionError(`${path} : type de bloc inconnu.`);
      if (typeof raw.id !== 'string' || !ID.test(raw.id) || seen.has(raw.id)) {
        throw new SectionError(`${path} : identifiant invalide ou en double.`);
      }
      seen.add(raw.id);
      const data = raw.data === undefined ? {} : raw.data;
      if (!isRecord(data)) throw new SectionError(`${path} : données invalides.`);
      return { id: raw.id, type: definition.type, data: cleanFields(definition.fields, data, path) };
    });
    return { sections };
  } catch (error) {
    if (error instanceof SectionError) return { error: error.message };
    throw error;
  }
}
