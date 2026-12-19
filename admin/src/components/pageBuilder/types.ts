export type BlockField = {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'link' | 'image' | 'boolean' | 'number' | 'select' | 'richtext' | 'list';
  max?: number;
  min?: number;
  maxItems?: number;
  options?: string[];
  default?: unknown;
  fields?: BlockField[];
};

export type PageBlockDefinition = {
  type: string;
  label: string;
  description: string;
  icon: string;
  fields: BlockField[];
};

export type PageSection = { id: string; type: string; data: Record<string, unknown> };

export function defaultFieldValue(field: BlockField): unknown {
  switch (field.type) {
    case 'boolean': return Boolean(field.default);
    case 'number': return Number(field.default ?? field.min ?? 0);
    case 'select': return field.default ?? field.options?.[0] ?? '';
    case 'richtext': case 'list': return [];
    default: return '';
  }
}

export const defaultData = (fields: BlockField[]) =>
  Object.fromEntries(fields.map((field) => [field.name, defaultFieldValue(field)]));

export function parseSections(value: unknown): PageSection[] {
  let parsed: unknown = value;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed || '[]'); } catch { return []; }
  }
  return Array.isArray(parsed) ? (parsed as PageSection[]) : [];
}

export const newSectionId = () => crypto.randomUUID();
