import { useEffect, useRef, useState } from 'react';
import { Copy, Trash2, Upload } from 'lucide-react';
import { deleteMedia, getMedia, uploadMedia, type MediaItem, type Pagination } from '../api';
import { resolveImage } from '../components/resourceUtils';
import { messageOf } from '../utils';
import './media.css';

const formatSize = (kb: number) => kb >= 1024 ? `${(kb / 1024).toFixed(1)} Mo` : `${Math.round(kb)} Ko`;

export default function MediaPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMedia(page, query).then((response) => {
      if (!active) return;
      const lastPage = Math.max(1, response.meta.pagination.pageCount);
      if (page > lastPage) { setPage(lastPage); return; }
      setItems(response.data);
      setPagination(response.meta.pagination);
      setError('');
    }).catch((loadError: unknown) => {
      if (active) setError(messageOf(loadError));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [page, query, revision]);

  async function onFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (input.current) input.current.value = '';
    if (!files.length || busy) return;
    if (files.some((file) => !file.type.startsWith('image/') || file.type === 'image/svg+xml')) {
      setError('Choisissez des photos au format image. Les fichiers SVG ne sont pas autorisés.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await uploadMedia(files);
      setNotice(`${files.length} photo${files.length > 1 ? 's' : ''} ajoutée${files.length > 1 ? 's' : ''}.`);
      setPage(1);
      setRevision((value) => value + 1);
    } catch (uploadError) {
      setError(messageOf(uploadError));
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: MediaItem) {
    if (busy || !window.confirm(`Supprimer « ${item.name} » ? Cette action est définitive.`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await deleteMedia(item.id);
      setRevision((value) => value + 1);
    } catch (deleteError) {
      setError(messageOf(deleteError));
    } finally {
      setBusy(false);
    }
  }

  async function copy(item: MediaItem) {
    try {
      await navigator.clipboard.writeText(resolveImage(item.url));
      setNotice('URL copiée.');
    } catch {
      setError('Copie impossible : sélectionnez l’URL manuellement.');
    }
  }

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <p className="eyebrow">Contenu</p>
          <h1>Médiathèque</h1>
          <p className="page-subtitle">Les photos du site, enregistrées telles qu’envoyées (sans miniature ni redimensionnement).</p>
        </div>
        <div>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(event) => onFiles(event.target.files)} />
          <button type="button" className="primary-button" disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={16} /> {busy ? 'Envoi…' : 'Ajouter des photos'}
          </button>
        </div>
      </div>
      {notice && <div className="notice-success" role="status">{notice}</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="panel">
        <div className="media-toolbar">
          <input type="search" placeholder="Rechercher par nom…" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher une photo" />
          {pagination && <span>{pagination.total} photo{pagination.total > 1 ? 's' : ''}</span>}
        </div>
        {loading ? <div className="table-state">Chargement…</div>
          : items.length === 0 ? <div className="table-state">Aucune photo.</div>
          : (
            <ul className="media-grid">
              {items.map((item) => (
                <li key={item.id} className="media-card">
                  <a href={resolveImage(item.url)} target="_blank" rel="noreferrer" className="media-thumb">
                    <img src={resolveImage(item.url)} alt={item.name} loading="lazy" />
                  </a>
                  <div className="media-meta">
                    <strong title={item.name}>{item.name}</strong>
                    <span>{item.width && item.height ? `${item.width}×${item.height} · ` : ''}{formatSize(item.size)}</span>
                  </div>
                  <div className="media-actions">
                    <button type="button" className="row-action" aria-label={`Copier l’URL de ${item.name}`} onClick={() => copy(item)}><Copy size={15} /></button>
                    <button type="button" className="row-action row-action-delete" aria-label={`Supprimer ${item.name}`} disabled={busy} onClick={() => remove(item)}><Trash2 size={15} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        {pagination && pagination.pageCount > 1 && (
          <div className="pagination-controls">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
            <span>Page {pagination.page} / {pagination.pageCount}</span>
            <button type="button" disabled={page >= pagination.pageCount} onClick={() => setPage(page + 1)}>Suivant</button>
          </div>
        )}
      </section>
    </div>
  );
}
