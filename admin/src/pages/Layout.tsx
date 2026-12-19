import { useEffect, useState } from 'react';
import { getLayout, saveLayout, type AnnouncementConfig } from '../api';
import { messageOf } from '../utils';

const EMPTY: AnnouncementConfig = { enabled: false, message: '', linkLabel: '', linkUrl: '', tone: 'info', dismissible: false };

export default function LayoutPage() {
  const [bar, setBar] = useState<AnnouncementConfig>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getLayout()
      .then(layout => setBar({ ...EMPTY, ...layout.announcement }))
      .catch(failure => setError(messageOf(failure)))
      .finally(() => setLoading(false));
  }, []);

  const set = <K extends keyof AnnouncementConfig>(key: K, value: AnnouncementConfig[K]) => setBar(current => ({ ...current, [key]: value }));

  async function submit() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await saveLayout({ announcement: bar });
      setBar({ ...EMPTY, ...saved.announcement });
      setNotice('Mise en page enregistrée.');
      window.setTimeout(() => setNotice(''), 3500);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSaving(false);
    }
  }

  return <div className="page-content">
    <div className="page-heading resource-heading">
      <div>
        <p className="eyebrow">Gestion de la boutique</p>
        <h1>Mise en page</h1>
        <p className="page-subtitle">Éléments affichés sur toutes les pages du site. Le menu latéral se règle dans « Navigation ».</p>
      </div>
    </div>
    {notice && <div className="notice-success" role="status">{notice}</div>}
    {error && <div className="notice-error" role="alert">{error}</div>}
    {loading ? <div className="table-state">Chargement…</div> : <>
      <section className="panel settings-panel" aria-labelledby="layout-announcement">
        <h2 id="layout-announcement">Bandeau d’annonce</h2>
        <p className="home-help">Bandeau fin affiché en haut du site pour une promotion ou une information importante.</p>
        <div className="form-grid">
          <label className="checkbox-field field-wide"><input type="checkbox" checked={bar.enabled} onChange={event => set('enabled', event.target.checked)} /><span>Afficher le bandeau</span></label>
          <label className="form-field field-wide"><span>Message</span>
            <input value={bar.message} maxLength={300} onChange={event => set('message', event.target.value)} placeholder="Ex. : Livraison offerte dès 100 DT" />
          </label>
          <label className="form-field"><span>Libellé du lien (optionnel)</span>
            <input value={bar.linkLabel} maxLength={60} onChange={event => set('linkLabel', event.target.value)} placeholder="Ex. : J’en profite" />
          </label>
          <label className="form-field"><span>Adresse du lien</span>
            <input value={bar.linkUrl} maxLength={500} onChange={event => set('linkUrl', event.target.value)} placeholder="/boutique ou https://…" />
          </label>
          <label className="form-field"><span>Style</span>
            <select value={bar.tone} onChange={event => set('tone', event.target.value as AnnouncementConfig['tone'])}>
              <option value="info">Information</option>
              <option value="promo">Promotion</option>
              <option value="alert">Alerte</option>
            </select>
          </label>
          <label className="checkbox-field"><input type="checkbox" checked={bar.dismissible} onChange={event => set('dismissible', event.target.checked)} /><span>Le visiteur peut fermer le bandeau</span></label>
        </div>
      </section>
      <div className="modal-actions">
        <button type="button" className="primary-button save-button" onClick={submit} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </>}
  </div>;
}
