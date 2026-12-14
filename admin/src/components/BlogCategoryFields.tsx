import { FormField, FormSection, ImageUploadField, type FieldValue } from './formFields';

export default function BlogCategoryFields({ values, setValue, primaryFiles, setPrimaryFiles }: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  primaryFiles: File[];
  setPrimaryFiles: (files: File[]) => void;
}) {
  return <>
    <FormSection title="Informations de la catégorie de blog">
      <FormField label="Nom" name="name" value={values.name} onChange={setValue} required />
      <FormField label="Slug" name="slug" value={values.slug} onChange={setValue} placeholder="ex. conseils-mode" />
      <FormField label="Référence externe" name="externalId" value={values.externalId} onChange={setValue} />
      <FormField label="Ordre d’affichage" name="sortOrder" value={values.sortOrder} onChange={setValue} type="number" step="1" />
      <FormField label="Description" name="description" value={values.description} onChange={setValue} multiline />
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
