import { Copy, Eye, PackageOpen, Pencil, Trash2 } from 'lucide-react';
import { resources, type Entry, type ResourceKey } from '../api';
import {
  categoryParentId,
  displayName,
  formatDate,
  formatPrice,
  isOnPromotion,
  orderedCategories,
  productCategoryNames,
  recordString,
  relationRecords,
  resolveImage,
  stockLabel,
} from './resourceUtils';

export default function ResourceTable({
  resource, entries, hierarchyEntries = entries, loading, editable, onView, onEdit, onDelete, onDuplicate,
}: {
  resource: ResourceKey;
  entries: Entry[];
  hierarchyEntries?: Entry[];
  loading: boolean;
  editable: boolean;
  onView: (entry: Entry) => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
  onDuplicate?: (entry: Entry) => void;
}) {
  if (loading) return <div className="table-state">Chargement du catalogue…</div>;
  if (!entries.length) return <div className="table-state">Aucun élément ne correspond à cette recherche.</div>;
  const visibleIds = new Set(entries.map((entry) => String(entry.documentId ?? entry.id)));
  const rows = resource === 'categories'
    ? orderedCategories(hierarchyEntries).filter(({ category }) => visibleIds.has(String(category.documentId ?? category.id)))
    : entries.map((category) => ({ category, depth: 0 }));

  return (
    <div className="table-scroll" role="region" aria-label={resources[resource].label} tabIndex={0}>
      <table>
        <thead><tr>
          <th>{headerLabel(resource)}</th>
          {resource === 'products' && <><th>Catégorie</th><th>Sous-catégorie</th><th>Prix</th><th>Prix promo</th><th>Disponibilité</th><th>Statut</th></>}
          {resource === 'blogs' && <><th>Catégorie</th><th>Auteur</th><th>Publié le</th><th>À la une</th></>}
          {(resource === 'categories' || resource === 'blog-categories' || resource === 'pages') && <th>Statut</th>}
          <th>Créé le</th>
          <th>Actions</th>
        </tr></thead>
        <tbody>{rows.map(({ category: entry, depth }) => {
          const title = displayName(entry, resource);
          const image = typeof entry.image === 'string' ? entry.image : '';
          const parent = relationRecords(entry.parent)[0];
          const parentName = parent && recordString(parent.name);
          return (
            <tr key={entry.documentId ?? entry.id}>
              <td><div
                className={`entry-cell${resource === 'categories' ? ' category-table-entry' : ''}`}
                style={resource === 'categories' ? { paddingLeft: depth * 24 } : undefined}
              >
                {resource === 'categories' && categoryParentId(entry) && <span className="category-branch" aria-hidden="true">↳</span>}
                {image ? <img src={resolveImage(image)} alt="" /> : <span className="entry-placeholder"><PackageOpen size={17} /></span>}
                <div>
                  <strong>{resource === 'categories' && typeof entry.icon === 'string' && entry.icon.trim() && <i className={`category-table-icon ${tablerClass(entry.icon)}`} aria-hidden="true" />}{title}</strong>
                  {resource === 'categories' && <small className="category-table-context">
                    {categoryParentId(entry) ? `Sous-catégorie${parentName ? ` de ${parentName}` : ''}` : 'Catégorie principale'}
                  </small>}
                  {resource === 'pages' && entry.slug && <small className="category-table-context">/{entry.slug}</small>}
                </div>
              </div></td>
              {resource === 'products' && <>
                <td><CategoryNames names={productCategoryNames(entry.categories).categories} /></td>
                <td><CategoryNames names={productCategoryNames(entry.categories).subcategories} /></td>
                <td>{formatPrice(typeof entry.originalPriceCents === 'number' ? entry.originalPriceCents : entry.priceCents)}</td>
                <td>{isOnPromotion(entry) ? <strong className="promo-price">{formatPrice(entry.priceCents)}</strong> : <span className="muted-cell">—</span>}</td>
                <td><span className={`status-pill ${entry.stockStatus === 'out_of_stock' ? 'status-muted' : 'status-green'}`}>{stockLabel(entry.stockStatus)}</span>{typeof entry.stockQuantity === 'number' && <small className="muted-cell"> · {entry.stockQuantity}</small>}</td>
                <td><span className={`status-pill ${entry.isActive === false ? 'status-muted' : 'status-green'}`}>{entry.isActive === false ? 'Inactif' : 'Actif'}</span></td>
              </>}
              {resource === 'blogs' && <>
                <td>{recordString(relationRecords(entry.category)[0]?.name) || <span className="muted-cell">—</span>}</td>
                <td>{recordString(entry.authorName) || <span className="muted-cell">—</span>}</td>
                <td className="muted-cell">{formatDate(typeof entry.publishedDate === 'string' ? entry.publishedDate : undefined)}</td>
                <td>{entry.isFeatured === true ? <span className="status-pill status-green">À la une</span> : <span className="muted-cell">—</span>}</td>
              </>}
              {(resource === 'categories' || resource === 'blog-categories') && <td><span className={`status-pill ${entry.isActive === false ? 'status-muted' : 'status-green'}`}>{entry.isActive === false ? 'Inactive' : 'Active'}</span></td>}
              {resource === 'pages' && <td><span className={`status-pill ${entry.isActive === false ? 'status-muted' : 'status-green'}`}>{entry.isActive === false ? 'Masquée' : 'Publiée'}</span></td>}
              <td className="muted-cell">{formatDate(entry.createdAt)}</td>
              <td><RowActions entry={entry} editable={editable} onView={onView} onEdit={onEdit} onDelete={onDelete} onDuplicate={resource === 'products' ? onDuplicate : undefined} /></td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

// Accepte « ti ti-bed » comme « ti-bed ».
function tablerClass(icon: string) {
  const value = icon.trim();
  return value.startsWith('ti ') ? value : `ti ${value}`;
}

function headerLabel(resource: ResourceKey) {
  if (resource === 'products') return 'Produit';
  if (resource === 'blogs') return 'Article';
  if (resource === 'pages') return 'Page';
  return 'Catégorie';
}

function CategoryNames({ names }: { names: string[] }) {
  if (!names.length) return <span className="muted-cell">—</span>;
  return (
    <div className="category-names">
      {names.map((name) => <span className="category-name" key={name}>{name}</span>)}
    </div>
  );
}

function RowActions({ entry, editable, onView, onEdit, onDelete, onDuplicate }: {
  entry: Entry;
  editable: boolean;
  onView: (entry: Entry) => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
  onDuplicate?: (entry: Entry) => void;
}) {
  return (
    <div className="row-actions">
      <button className="row-action" title="Consulter" aria-label="Consulter" onClick={() => onView(entry)}><Eye size={15} /></button>
      {editable && <>
        {onDuplicate && <button className="row-action" title="Dupliquer" aria-label="Dupliquer" onClick={() => onDuplicate(entry)}><Copy size={14} /></button>}
        <button className="row-action" title="Modifier" aria-label="Modifier" onClick={() => onEdit(entry)}><Pencil size={14} /></button>
        <button className="row-action row-action-delete" title="Supprimer" aria-label="Supprimer" onClick={() => onDelete(entry)}><Trash2 size={14} /></button>
      </>}
    </div>
  );
}
