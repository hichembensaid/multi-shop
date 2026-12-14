import { useEffect, useState } from 'react';
import { getEntries, type Entry } from '../api';
import { ChevronFirst, ChevronLast, Plus, Search, Trash2, X } from 'lucide-react';
import { resources, type ResourceKey } from '../api';
import OrdersTable from './OrdersTable';
import Modal from './Modal';
import ResourceTable from './ResourceTable';
import EntryDetails from './EntryDetails';
import EntryEditor from './EntryEditor';
import DuplicateProductDialog from './DuplicateProductDialog';
import { displayName } from './resourceUtils';
import { messageOf } from '../utils';
import { useResourceEntries } from '../hooks/useResourceEntries';
import { useResourceMutation } from '../hooks/useResourceMutation';
import { useResourceManagerState } from '../hooks/useResourceManagerState';
import { useParentCategories } from '../hooks/useParentCategories';
import { categoryParentId } from './resourceUtils';

export default function ResourceManager({ resource }: { resource: ResourceKey }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [parentFilter, setParentFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [hierarchyEntries, setHierarchyEntries] = useState<Entry[]>([]);
  const [blogCategories, setBlogCategories] = useState<Entry[]>([]);
  const [duplicating, setDuplicating] = useState<Entry | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState('');
  const pageSize = 10;
  const { categories: parentCategories, error: parentCategoriesError } = useParentCategories(resource === 'categories', true);
  const { categories: allCategories, error: allCategoriesError } = useParentCategories(resource === 'products', true);
  const selectedCategoryIds = parentFilter;

  const { entries, pagination, error, setError, refresh } = useResourceEntries(resource, {
    page,
    pageSize,
    search: query,
    status: statusFilter,
    parent: selectedCategoryIds,
  });

  const { saving, actionError, notice, save, remove, clearActionError } = useResourceMutation(resource, refresh);
  const {
    selected, setSelected, editing, setEditing, creating, deleting, setDeleting,
    openCreate, closeEditor,
  } = useResourceManagerState(clearActionError);

  async function saveEntry(data: Record<string, unknown>) {
    const result = await save(data, editing);
    if (result === true) {
      closeEditor();
      if (resource === 'categories') {
        getEntries('categories').then(setHierarchyEntries).catch(() => undefined);
      }
    } else if (typeof result === 'object' && result.refreshError) {
      setError(result.refreshError);
      closeEditor();
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const result = await remove(deleting);
    if (result === true) {
      setDeleting(null);
      if (resource === 'categories') {
        getEntries('categories').then(setHierarchyEntries).catch(() => undefined);
      }
    } else if (typeof result === 'object' && result.refreshError) {
      setError(result.refreshError);
      setDeleting(null);
    }
  }

  const filtered = entries ?? [];
  const pageCount = pagination?.pageCount ?? 1;
  const currentPage = pagination?.page ?? page;
  const pagedEntries = filtered;

  useEffect(() => setPage(1), [query, statusFilter, parentFilter, resource]);

  useEffect(() => {
    if (resource !== 'blogs') {
      setBlogCategories([]);
      return;
    }
    getEntries('blog-categories').then(setBlogCategories).catch(() => setBlogCategories([]));
  }, [resource]);

  useEffect(() => {
    if (resource !== 'categories') {
      setHierarchyEntries([]);
      return;
    }
    getEntries('categories')
      .then(setHierarchyEntries)
      .catch(() => setHierarchyEntries(entries ?? []));
  }, [resource]);

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <p className="eyebrow">Gestion de la boutique</p>
          <h1>{resources[resource].label}</h1>
          <p className="page-subtitle">Consultez et gérez les éléments enregistrés dans Strapi.</p>
        </div>
        <div className="heading-actions">
          <span className="result-count">{pagination ? `${pagination.total} élément${pagination.total > 1 ? 's' : ''}` : 'Chargement…'}</span>
          <button className="primary-button add-button" onClick={openCreate}>
            <Plus size={16} /> Ajouter
          </button>
        </div>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      {actionError && !creating && !editing && !deleting && <div className="notice-error" role="alert">{actionError}</div>}
      {(notice || duplicateNotice) && <div className="notice-success" role="status">{notice || duplicateNotice}</div>}
      <section className="panel resource-panel">
        <div className="resource-toolbar">
          <div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Rechercher un(e) ${resources[resource].singular}`} aria-label="Rechercher" /></div>
          {resource === 'orders' && (
            <select className="status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrer par statut">
              <option value="all">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="confirmed">Confirmée</option>
              <option value="processing">En préparation</option>
              <option value="shipped">Expédiée</option>
              <option value="delivered">Livrée</option>
              <option value="cancelled">Annulée</option>
            </select>
          )}
          {resource === 'products' && (
            <select
              className="status-filter"
              value={parentFilter}
              onChange={(event) => setParentFilter(event.target.value)}
              aria-label="Filtrer par catégorie parente"
              disabled={Boolean(allCategoriesError)}
            >
              <option value="all">Toutes les catégories</option>
              {allCategories
                .filter((category) => !categoryParentId(category))
                .map((category) => (
                  <option
                    key={category.documentId ?? category.id}
                    value={String(category.documentId ?? category.id)}
                  >
                    {category.name || 'Catégorie sans nom'}
                  </option>
                ))}
            </select>
          )}
          {resource === 'categories' && (
            <select
              className="status-filter"
              value={parentFilter}
              onChange={(event) => setParentFilter(event.target.value)}
              aria-label="Filtrer par catégorie parente"
              disabled={Boolean(parentCategoriesError)}
            >
              <option value="all">Toutes les catégories</option>
              {parentCategories.map((category) => (
                <option
                  key={category.documentId ?? category.id}
                  value={String(category.documentId ?? category.id)}
                >
                  {category.name || 'Catégorie sans nom'}
                </option>
              ))}
            </select>
          )}
          {resource === 'blogs' && (
            <select className="status-filter" value={parentFilter} onChange={(event) => setParentFilter(event.target.value)} aria-label="Filtrer par catégorie de blog">
              <option value="all">Toutes les catégories</option>
              {blogCategories.map((category) => (
                <option key={category.documentId ?? category.id} value={String(category.documentId ?? category.id)}>
                  {category.name || 'Catégorie sans nom'}
                </option>
              ))}
            </select>
          )}
        </div>
        {resource === 'orders' ? (
          <OrdersTable
            orders={pagedEntries}
            loading={!entries && !error}
            onView={setSelected}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        ) : (
          <ResourceTable
            resource={resource}
            entries={filtered}
            hierarchyEntries={hierarchyEntries.length ? hierarchyEntries : entries ?? []}
            loading={!entries && !error}
            editable
            onView={setSelected}
            onEdit={setEditing}
            onDelete={setDeleting}
            onDuplicate={setDuplicating}
          />
        )}
        {pagination && pagination.total > 0 && (
          <div className="pagination-controls" aria-label={`Pagination des ${resources[resource].label.toLocaleLowerCase('fr')}`}>
            <span>{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, pagination.total)} sur {pagination.total}</span>
            <button type="button" className="pagination-edge" onClick={() => setPage(1)} disabled={currentPage === 1} aria-label="Première page" title="Première page"><ChevronFirst size={15} /></button>
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage === 1}>Précédent</button>
            <span>Page {currentPage} / {pageCount}</span>
            <button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage === pageCount}>Suivant</button>
            <button type="button" className="pagination-edge" onClick={() => setPage(pageCount)} disabled={currentPage === pageCount} aria-label="Dernière page" title="Dernière page"><ChevronLast size={15} /></button>
          </div>
        )}
      </section>
      {(creating || editing) && (
        <EntryEditor
          resource={resource}
          entry={editing ?? undefined}
          saving={saving}
          error={actionError}
          onClose={closeEditor}
          onSave={saveEntry}
        />
      )}
      {duplicating && (
        <DuplicateProductDialog
          entry={duplicating}
          onClose={() => setDuplicating(null)}
          onDuplicated={async () => {
            setDuplicating(null);
            setDuplicateNotice('Produit dupliqué : la copie est inactive.');
            window.setTimeout(() => setDuplicateNotice(''), 3500);
            await refresh().catch((refreshError) => setError(messageOf(refreshError)));
          }}
        />
      )}
      {selected && <EntryDetails entry={selected} resource={resource} onClose={() => setSelected(null)} />}
      {deleting && (
        <Modal
          titleId="delete-title"
          label="Confirmation de suppression"
          className="confirm-dialog"
          onClose={() => { if (!saving) setDeleting(null); }}
          dismissible={!saving}
          alert
        >
          <button className="modal-close" onClick={() => setDeleting(null)} aria-label="Fermer" disabled={saving}><X size={18} /></button>
          <div className="delete-icon"><Trash2 size={20} /></div>
          <h2 id="delete-title">Supprimer cet élément ?</h2>
          <p>« {displayName(deleting, resource)} » sera supprimé définitivement de la boutique.</p>
          {resource !== 'orders' && resource !== 'pages' && <p>Ses photos seront également supprimées définitivement, même si elles sont utilisées ailleurs.</p>}
          {actionError && <div className="form-error" role="alert">{actionError}</div>}
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDeleting(null)} disabled={saving}>Annuler</button>
            <button className="danger-button" onClick={confirmDelete} disabled={saving}>{saving ? 'Suppression…' : 'Supprimer'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}


