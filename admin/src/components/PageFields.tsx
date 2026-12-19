import { FormField, FormSection, type FieldValue } from './formFields';
import PageBuilder from './pageBuilder/PageBuilder';

export default function PageFields({ values, setValue, disabled = false }: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  disabled?: boolean;
}) {
  return <>
    <FormSection title="Informations de la page">
      <FormField label="Titre" name="title" value={values.title} onChange={setValue} required />
      <FormField label="Slug" name="slug" value={values.slug} onChange={setValue} placeholder="ex. a-propos" />
      <PageBuilder title={String(values.title ?? '')} value={String(values.sections ?? '[]')} onChange={value => setValue('sections', value)} disabled={disabled} />
      <label className="checkbox-field"><input type="checkbox" checked={Boolean(values.isActive)} onChange={(event) => setValue('isActive', event.target.checked)} /><span>Page publiée (visible sur le site)</span></label>
    </FormSection>
    <FormSection title="Référencement SEO">
      <FormField label="Titre SEO (metaTitle)" name="metaTitle" value={values.metaTitle} onChange={setValue} />
      <FormField label="Description SEO (metaDescription)" name="metaDescription" value={values.metaDescription} onChange={setValue} multiline />
    </FormSection>
  </>;
}
