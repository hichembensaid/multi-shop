import type { Entry } from '../api';
import { FormField, FormSection, ImageUploadField, type FieldValue } from './formFields';

import PageContentEditor from './PageContentEditor';

export default function CategoryFields({ values, setValue, categories, entry, loading, error, primaryFiles, setPrimaryFiles }: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  categories: Entry[];
  entry?: Entry;
  loading: boolean;
  error: string;
  primaryFiles: File[];
  setPrimaryFiles: (files: File[]) => void;
}) {
  const excluded = new Set<string>();
  if (entry) excluded.add(String(entry.documentId ?? entry.id));

  const options = categories.filter((category) => !excluded.has(String(category.documentId ?? category.id)));
  const orderedOptions = options.map((category) => ({ category, depth: 0 }));

  return <>
    <FormSection title="Informations de la catégorie">
      <FormField label="Nom" name="name" value={values.name} onChange={setValue} required />
      <FormField label="Slug" name="slug" value={values.slug} onChange={setValue} placeholder="ex. salle-a-manger" />
      <FormField label="Référence externe" name="externalId" value={values.externalId} onChange={setValue} />
      <PageContentEditor label="Description" placeholder="Décrivez la catégorie…"
        value={String(values.description || '[]')} onChange={value => setValue('description', value)} />
      <FormField label="Icône" name="icon" value={values.icon} onChange={setValue} placeholder="ex. ti ti-bed" />
    </FormSection>
    <FormSection title="Classement et visibilité">
      <label className="form-field field-wide">
        <span>Catégorie parente</span>
        <select value={String(values.parent ?? '')} disabled={loading || Boolean(error)} onChange={(event) => setValue('parent', event.target.value)}>
          <option value="">{loading ? 'Chargement des catégories…' : 'Sans catégorie parente (catégorie principale)'}</option>
          {orderedOptions.map(({ category, depth }) => (
            <option key={category.documentId ?? category.id} value={String(category.documentId ?? category.id)}>
              {`${'\u00a0\u00a0\u00a0\u00a0'.repeat(depth)}${depth ? '↳ ' : ''}${category.name || 'Catégorie sans nom'}`}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="category-load-error field-wide" role="alert">{error}</p>}
      <FormField label="Ordre d’affichage" name="sortOrder" value={values.sortOrder} onChange={setValue} type="number" step="1" />
      <label className="checkbox-field"><input type="checkbox" checked={Boolean(values.isActive)} onChange={(event) => setValue('isActive', event.target.checked)} /><span>Catégorie active</span></label>
    </FormSection>
    <FormSection title="Photo">
      <ImageUploadField label="Photo de catégorie" name="image" value={values.image} setValue={setValue} files={primaryFiles} setFiles={setPrimaryFiles} />
    </FormSection>
    <FormSection title="Référencement SEO">
      <FormField label="Titre SEO (metaTitle)" name="metaTitle" value={values.metaTitle} onChange={setValue} />
      <FormField label="Description SEO (metaDescription)" name="metaDescription" value={values.metaDescription} onChange={setValue} multiline />
    </FormSection>
  </>;
}
