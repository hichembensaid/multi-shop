import type { Entry } from '../api';
import { FormField, FormSection, ImageUploadField, type FieldValue } from './formFields';

export default function BlogFields({
  values, setValue, categories, loading, error,
  primaryFiles, setPrimaryFiles, galleryFiles, setGalleryFiles,
}: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  categories: Entry[];
  loading: boolean;
  error: string;
  primaryFiles: File[];
  setPrimaryFiles: (files: File[]) => void;
  galleryFiles: File[];
  setGalleryFiles: (files: File[]) => void;
}) {
  return <>
    <FormSection title="Informations de l’article">
      <FormField label="Titre" name="title" value={values.title} onChange={setValue} required />
      <FormField label="Slug" name="slug" value={values.slug} onChange={setValue} placeholder="ex. bien-choisir-sa-casquette" />
      <FormField label="Référence externe" name="externalId" value={values.externalId} onChange={setValue} />
      <FormField label="Auteur" name="authorName" value={values.authorName} onChange={setValue} />
      <FormField label="Tags (séparés par des virgules)" name="tags" value={values.tags} onChange={setValue} />
      <FormField label="Résumé" name="excerpt" value={values.excerpt} onChange={setValue} multiline />
      <label className="form-field field-wide">
        <span>Contenu</span>
        <textarea
          value={String(values.content ?? '')}
          onChange={(event) => setValue('content', event.target.value)}
          rows={14}
        />
        <small className="image-upload-hint">
          Séparez chaque bloc par une ligne vide. Titre : « ## Titre », liste : « - élément », liste numérotée : « 1. élément », citation : « &gt; texte ».
        </small>
      </label>
    </FormSection>
    <FormSection title="Classement et publication">
      <label className="form-field">
        <span>Catégorie</span>
        <select value={String(values.category ?? '')} disabled={loading} onChange={(event) => setValue('category', event.target.value)}>
          <option value="">{loading ? 'Chargement des catégories…' : 'Sans catégorie'}</option>
          {categories.map((category) => (
            <option key={category.documentId ?? category.id} value={String(category.documentId ?? category.id)}>
              {category.name || 'Catégorie sans nom'}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="category-load-error field-wide" role="alert">{error}</p>}
      <FormField label="Date de publication" name="publishedDate" value={values.publishedDate} onChange={setValue} type="datetime-local" />
      <FormField label="Temps de lecture (minutes)" name="readingTime" value={values.readingTime} onChange={setValue} type="number" step="1" min="0" />
      <label className="checkbox-field"><input type="checkbox" checked={Boolean(values.isFeatured)} onChange={(event) => setValue('isFeatured', event.target.checked)} /><span>Article à la une</span></label>
    </FormSection>
    <FormSection title="Photos">
      <ImageUploadField label="Photo principale" name="image" value={values.image} setValue={setValue} files={primaryFiles} setFiles={setPrimaryFiles} />
      <ImageUploadField label="Photos de galerie" name="images" value={values.images} setValue={setValue} files={galleryFiles} setFiles={setGalleryFiles} multiple />
    </FormSection>
    <FormSection title="Référencement SEO">
      <FormField label="Titre SEO (metaTitle)" name="metaTitle" value={values.metaTitle} onChange={setValue} />
      <FormField label="Description SEO (metaDescription)" name="metaDescription" value={values.metaDescription} onChange={setValue} multiline />
    </FormSection>
  </>;
}
