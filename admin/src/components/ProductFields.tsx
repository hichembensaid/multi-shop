import type { Entry } from '../api';
import { FormField, FormSection, ImageUploadField, type FieldValue } from './formFields';
import { categoryParentId, recordString } from './resourceUtils';
import { hasActiveDiscountEnd } from './resourceFormData';
import PageContentEditor from './PageContentEditor';
import RelatedProductsPicker, { type RelatedProduct } from './RelatedProductsPicker';

export default function ProductFields({
  values, setValue, categories, categoryError, selectedCategories, setSelectedCategories,
  primaryFiles, setPrimaryFiles, galleryFiles, setGalleryFiles, relatedProducts, setRelatedProducts, currentId,
}: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  categories: Entry[];
  categoryError: string;
  selectedCategories: string[];
  setSelectedCategories: (categories: string[]) => void;
  primaryFiles: File[];
  setPrimaryFiles: (files: File[]) => void;
  galleryFiles: File[];
  setGalleryFiles: (files: File[]) => void;
  relatedProducts: RelatedProduct[];
  setRelatedProducts: (products: RelatedProduct[]) => void;
  currentId?: string;
}) {
  return <>
    <FormSection title="Informations du produit">
      <FormField label="Nom du produit" name="title" value={values.title} onChange={setValue} required />
      <FormField label="Slug" name="slug" value={values.slug} onChange={setValue} placeholder="ex. fauteuil-en-chene" />
      <FormField label="Référence externe" name="externalId" value={values.externalId} onChange={setValue} />
      <FormField label="Tags (séparés par des virgules)" name="tags" value={values.tags} onChange={setValue} />
      <PageContentEditor label="Description" placeholder="Décrivez le produit…"
        value={String(values.description || '[]')} onChange={value => setValue('description', value)} />
    </FormSection>
    <FormSection title="Prix et disponibilité">
      <FormField label="Prix initial (DT)" name="originalPrice" value={values.originalPrice} onChange={setValue} type="number" step="0.01" min="0" />
      <FormField label="Remise (%)" name="discount" value={values.discount} onChange={setValue} type="number" step="1" min="0" max="100" />
      <FormField label="Fin de la remise" name="discountEndDate" value={values.discountEndDate} onChange={setValue} type="datetime-local" />
      <FormField label="Prix affiché (DT)" name="price" value={values.price} onChange={setValue} type="number" step="0.01" min="0" />
      {Number(values.discount) > 0 && !hasActiveDiscountEnd(values.discountEndDate) && (
        <p className="form-section-note field-wide" role="status">
          La remise est inactive tant qu’aucune date de fin à venir n’est renseignée : le prix affiché reste le prix initial.
        </p>
      )}
      <label className="form-field"><span>Disponibilité</span><select value={String(values.stockStatus)} onChange={(event) => setValue('stockStatus', event.target.value)}>
        <option value="in_stock">En stock</option><option value="out_of_stock">Épuisé</option><option value="pre_order">Précommande</option>
      </select></label>
      <FormField label="Quantité en stock" name="stockQuantity" value={values.stockQuantity} onChange={setValue} type="number" step="1" min="0" placeholder="ex. 25" />
      <label className="checkbox-field"><input type="checkbox" checked={Boolean(values.isActive)} onChange={(event) => setValue('isActive', event.target.checked)} /><span>Produit actif</span></label>
    </FormSection>
    <FormSection title="Classement">
      <div className="form-field field-wide">
        <span>Catégories et sous-catégories</span>
        {categoryError
          ? <p className="category-load-error" role="alert">{categoryError}</p>
          : <CategorySelector categories={categories} selected={selectedCategories} onChange={setSelectedCategories} />}
      </div>
    </FormSection>
    <FormSection title="Produits liés">
      <RelatedProductsPicker selected={relatedProducts} onChange={setRelatedProducts} currentId={currentId} />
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

function CategorySelector({ categories, selected, onChange }: {
  categories: Entry[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  const records = categories.map((category) => ({
    id: String(category.documentId ?? category.id),
    parentId: categoryParentId(category),
    label: recordString(category.name) || 'Catégorie sans nom',
  }));
  const ids = new Set(records.map((category) => category.id));
  const childrenByParent = new Map<string, typeof records>();

  for (const category of records) {
    if (!category.parentId || !ids.has(category.parentId)) continue;
    const children = childrenByParent.get(category.parentId) ?? [];
    children.push(category);
    childrenByParent.set(category.parentId, children);
  }

  const roots = records.filter((category) => !category.parentId || !ids.has(category.parentId));
  if (!roots.length) return <p className="category-empty">Aucune catégorie disponible. Créez d’abord vos catégories.</p>;

  function toggle(id: string) {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  }

  const selectedCount = records.filter((category) => selected.includes(category.id)).length;

  return (
    <div className="category-picker">
      <div className="category-picker-bar">
        <span>{selectedCount ? `${selectedCount} sélectionnée${selectedCount > 1 ? 's' : ''}` : 'Aucune sélection'}</span>
        {selectedCount > 0 && <button type="button" className="text-button" onClick={() => onChange([])}>Tout effacer</button>}
      </div>
      <div className="category-scroll"><div className="category-tree">
        {roots.map((root) => {
          const children = childrenByParent.get(root.id) ?? [];
          return (
            <div className="category-group" key={root.id}>
              <label className="category-option category-option-root">
                <input type="checkbox" checked={selected.includes(root.id)} onChange={() => toggle(root.id)} />
                <span>{root.label}</span>
              </label>
              {children.length > 0 && (
                <div className="category-children">
                  {children.map((child) => (
                    <label className={`category-chip${selected.includes(child.id) ? ' category-chip-selected' : ''}`} key={child.id}>
                      <input type="checkbox" checked={selected.includes(child.id)} onChange={() => toggle(child.id)} />
                      <span>{child.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div></div>
    </div>
  );
}
