import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getEntries, getEntriesPaged, getEntry, resources, uploadImages, type Entry, type ResourceKey } from '../api';
import { messageOf } from '../utils';
import Modal from './Modal';
import ProductFields from './ProductFields';
import CategoryFields from './CategoryFields';
import BlogFields from './BlogFields';
import BlogCategoryFields from './BlogCategoryFields';
import PageFields from './PageFields';
import OrderFields from './OrderFields';
import { imageUrls, type FieldValue } from './formFields';
import { relationDocumentIds, relationRecords, slugify } from './resourceUtils';
import { toRelatedProduct, type RelatedProduct } from './RelatedProductsPicker';
import { applyPricing, formData, initialFormValues } from './resourceFormData';

export default function EntryEditor({
  resource, entry, saving, error, onClose, onSave,
}: {
  resource: ResourceKey;
  entry?: Entry;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (data: Record<string, unknown>) => Promise<void>;
}) {
  const isOrder = resource === 'orders';
  const [values, setValues] = useState<Record<string, FieldValue>>(() => initialFormValues(resource, entry));
  const [jsonError, setJsonError] = useState('');
  const [categories, setCategories] = useState<Entry[]>([]);
  const [categoryError, setCategoryError] = useState('');
  const [categoriesLoading, setCategoriesLoading] = useState(resource === 'products' || resource === 'categories' || resource === 'blogs');
  const [selectedCategories, setSelectedCategories] = useState(() => relationDocumentIds(entry?.categories));
  const [primaryFiles, setPrimaryFiles] = useState<File[]>([]);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<RelatedProduct[]>(() => relationRecords(entry?.relatedProducts).map(toRelatedProduct));
  const [uploading, setUploading] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const busy = saving || uploading;

  useEffect(() => {
    if (resource === 'categories' && entry) {
      getEntry('categories', entry).then((result) => {
        setValues(initialFormValues(resource, result.data));
      }).catch((loadError) => setCategoryError(messageOf(loadError)));
    }

    if (resource === 'blogs') {
      getEntries('blog-categories')
        .then(setCategories)
        .catch((loadError) => setCategoryError(messageOf(loadError)))
        .finally(() => setCategoriesLoading(false));
    }

    if (resource === 'products' || resource === 'categories') {
      const request = resource === 'categories'
        ? getEntriesPaged('categories', { pageSize: 100, parent: 'root' })
        : getEntries('categories');
      request
        .then((result) => {
          const entries = 'data' in result ? result.data : result;
          const categories = resource === 'categories'
            ? Array.from(new Map(entries.map((category) => [String(category.documentId ?? category.id), category])).values())
            : entries;
          setCategories(categories);
        })
        .catch((loadError) => setCategoryError(messageOf(loadError)))
        .finally(() => setCategoriesLoading(false));
    }
  }, [resource]);

  function setValue(name: string, value: FieldValue) {
    if (name === 'slug') setSlugTouched(true);
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (!entry && !slugTouched && (name === 'title' || name === 'name') && typeof value === 'string') next.slug = slugify(value);
      return resource === 'products' && (name === 'price' || name === 'originalPrice' || name === 'discount' || name === 'discountEndDate')
        ? applyPricing(next, name)
        : next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setJsonError('');
    setUploading(true);
    try {
      formData(resource, values, selectedCategories, relatedProducts.map((product) => product.id));
      const mediaFolder = resource === 'categories' ? 'category' : resource === 'blogs' || resource === 'blog-categories' ? 'blog' : 'product';
      const updatedValues = { ...values };
      if (primaryFiles.length) {
        const [url] = await uploadImages(primaryFiles, mediaFolder);
        updatedValues.image = url;
        setValue('image', url);
        setPrimaryFiles([]);
      }
      if (galleryFiles.length) {
        const urls = await uploadImages(galleryFiles, mediaFolder);
        updatedValues.images = [...imageUrls(values.images), ...urls].join('\n');
        setValue('images', updatedValues.images);
        setGalleryFiles([]);
      }
      const data = formData(resource, updatedValues, selectedCategories, relatedProducts.map((product) => product.id));
      if (!entry && resource !== 'pages') data.publishedAt = new Date().toISOString();
      await onSave(data);
    } catch (submitError) {
      setJsonError(messageOf(submitError));
    } finally {
      setUploading(false);
    }
  }

  const title = entry ? `Modifier ${resources[resource].singular}` : `Ajouter ${resources[resource].singular}`;
  return (
    <Modal
      titleId="editor-title"
      label={`Modifier ${resources[resource].singular}`}
      className="editor-dialog"
      onClose={onClose}
      dismissible={!busy}
    >
      <div className="editor-header">
        <div><p className="eyebrow">{isOrder ? 'Suivi des commandes' : 'Catalogue boutique'}</p><h2 id="editor-title">{title}</h2></div>
        <button className="modal-close" onClick={onClose} aria-label="Fermer" disabled={busy}><X size={18} /></button>
      </div>
      <form onSubmit={submit}>
        <fieldset className="editor-fields" disabled={busy}>
          {resource === 'products' && (
            <ProductFields
              values={values}
              setValue={setValue}
              categories={categories}
              categoryError={categoryError}
              selectedCategories={selectedCategories}
              setSelectedCategories={setSelectedCategories}
              primaryFiles={primaryFiles}
              setPrimaryFiles={setPrimaryFiles}
              galleryFiles={galleryFiles}
              setGalleryFiles={setGalleryFiles}
              relatedProducts={relatedProducts}
              setRelatedProducts={setRelatedProducts}
              currentId={entry ? String(entry.documentId ?? entry.id) : undefined}
            />
          )}
          {resource === 'categories' && (
            <CategoryFields
              values={values}
              setValue={setValue}
              categories={categories}
              entry={entry}
              loading={categoriesLoading}
              error={categoryError}
              primaryFiles={primaryFiles}
              setPrimaryFiles={setPrimaryFiles}
            />
          )}
          {resource === 'blogs' && (
            <BlogFields
              values={values}
              setValue={setValue}
              categories={categories}
              loading={categoriesLoading}
              error={categoryError}
              primaryFiles={primaryFiles}
              setPrimaryFiles={setPrimaryFiles}
              galleryFiles={galleryFiles}
              setGalleryFiles={setGalleryFiles}
            />
          )}
          {resource === 'blog-categories' && (
            <BlogCategoryFields
              values={values}
              setValue={setValue}
              primaryFiles={primaryFiles}
              setPrimaryFiles={setPrimaryFiles}
            />
          )}
          {resource === 'pages' && <PageFields values={values} setValue={setValue} disabled={busy} />}
          {resource === 'orders' && <OrderFields values={values} setValue={setValue} entry={entry} />}
        </fieldset>
        {(jsonError || error) && <div className="form-error" role="alert">{jsonError || error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className="primary-button save-button" disabled={busy || (resource === 'categories' && (categoriesLoading || Boolean(categoryError)))}>{saving ? 'Enregistrement…' : uploading ? 'Envoi des photos…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  );
}
