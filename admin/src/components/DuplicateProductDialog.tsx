import { useState } from 'react';
import { X } from 'lucide-react';
import { duplicateProduct, type Entry } from '../api';
import { messageOf } from '../utils';
import Modal from './Modal';
import { slugify } from './resourceUtils';

export default function DuplicateProductDialog({ entry, onClose, onDuplicated }: {
  entry: Entry;
  onClose: () => void;
  onDuplicated: () => Promise<void>;
}) {
  const [title, setTitle] = useState(`${entry.title ?? ''} (copie)`);
  const [slug, setSlug] = useState(() => slugify(`${entry.title ?? ''} copie`));
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await duplicateProduct(entry, { title: title.trim(), slug: slug.trim() });
    } catch (duplicateError) {
      setError(messageOf(duplicateError));
      setSaving(false);
      return;
    }
    await onDuplicated();
  }

  return (
    <Modal
      titleId="duplicate-title"
      label="Dupliquer le produit"
      className="confirm-dialog"
      onClose={() => { if (!saving) onClose(); }}
      dismissible={!saving}
    >
      <button className="modal-close" onClick={onClose} aria-label="Fermer" disabled={saving}><X size={18} /></button>
      <h2 id="duplicate-title">Dupliquer ce produit</h2>
      <p>« {entry.title} » sera copié avec ses photos (copies indépendantes). La copie sera créée inactive.</p>
      <form onSubmit={submit}>
        <fieldset className="editor-fields" disabled={saving}>
          <label className="form-field field-wide">
            <span>Titre<i> *</i></span>
            <input
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (!slugTouched) setSlug(slugify(event.target.value));
              }}
            />
          </label>
          <label className="form-field field-wide">
            <span>Slug<i> *</i></span>
            <input
              required
              value={slug}
              onChange={(event) => { setSlugTouched(true); setSlug(event.target.value); }}
            />
          </label>
        </fieldset>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Annuler</button>
          <button type="submit" className="primary-button save-button" disabled={saving}>{saving ? 'Duplication…' : 'Dupliquer'}</button>
        </div>
      </form>
    </Modal>
  );
}
