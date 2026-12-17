import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { createUser, getManagedShops, getManagedUsers, updateUser, type ManagedShop, type ManagedUser } from '../api';
import Modal from '../components/Modal';
import { messageOf } from '../utils';

type Draft = { username: string; email: string; password: string; userType: 'admin' | 'shop'; blocked: boolean; shopId: string };
const emptyDraft: Draft = { username: '', email: '', password: '', userType: 'shop', blocked: false, shopId: '' };

export default function Users() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [shops, setShops] = useState<ManagedShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<ManagedUser | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [u, s] = await Promise.all([getManagedUsers(), getManagedShops()]);
      setUsers(u);
      setShops(s);
    } catch (e) { setError(messageOf(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function open(user: ManagedUser | 'new') {
    setFormError('');
    setEditing(user);
    setDraft(user === 'new' ? emptyDraft : {
      username: user.username, email: user.email, password: '', userType: user.userType,
      blocked: user.blocked, shopId: user.shop ? String(user.shop.id) : '',
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError('');
    try {
      if (editing === 'new') {
        await createUser({ username: draft.username, email: draft.email, password: draft.password, userType: draft.userType, shopId: draft.shopId || undefined });
      } else {
        await updateUser(editing.id, {
          username: draft.username, email: draft.email, userType: draft.userType, blocked: draft.blocked,
          ...(draft.password ? { password: draft.password } : {}),
        });
      }
      setEditing(null);
      await load();
    } catch (e) { setFormError(messageOf(e)); } finally { setSaving(false); }
  }

  async function toggleBlocked(user: ManagedUser) {
    setError('');
    try {
      await updateUser(user.id, { blocked: !user.blocked });
      await load();
    } catch (e) { setError(messageOf(e)); }
  }

  const freeShops = shops.filter((s) => !s.owner);
  const isNew = editing === 'new';

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <h1>Utilisateurs</h1>
          <p className="page-subtitle">Comptes administrateurs et propriétaires de boutiques.</p>
        </div>
        <div className="heading-actions">
          <span className="result-count">{users.length} utilisateur{users.length > 1 ? 's' : ''}</span>
          <button className="secondary-button" disabled={loading} onClick={() => void load()}><RefreshCw size={16} /> Actualiser</button>
          <button className="primary-button" onClick={() => open('new')}><Plus size={16} /> Nouvel utilisateur</button>
        </div>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="panel resource-panel" aria-busy={loading}>
        {loading ? <div className="table-state" role="status">Chargement…</div> : !users.length ? <div className="table-state">Aucun utilisateur.</div> : (
          <div className="table-scroll" role="region" aria-label="Liste des utilisateurs" tabIndex={0}>
            <table>
              <thead><tr><th>Utilisateur</th><th>Type</th><th>Boutique</th><th>Statut</th><th>Actions</th></tr></thead>
              <tbody>{users.map((user) => (
                <tr key={user.id}>
                  <td><strong>{user.username}</strong><span className="message-email">{user.email}</span></td>
                  <td>{user.userType === 'admin' ? 'Administrateur' : 'Boutique'}</td>
                  <td>{user.shop?.name ?? '—'}</td>
                  <td><span className={`status-pill ${user.blocked ? 'status-sand' : 'status-green'}`}>{user.blocked ? 'Bloqué' : 'Actif'}</span></td>
                  <td><div className="row-actions">
                    <button className="row-action" onClick={() => open(user)} aria-label={`Modifier ${user.username}`} title="Modifier"><Pencil size={16} /></button>
                    <button className="secondary-button" onClick={() => void toggleBlocked(user)}>{user.blocked ? 'Débloquer' : 'Bloquer'}</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {editing && (
        <Modal className="details-dialog" label="Utilisateur" titleId="user-dialog-title" onClose={() => setEditing(null)}>
          <form onSubmit={(event) => void save(event)}>
            <div className="message-detail-heading">
              <h2 id="user-dialog-title">{isNew ? 'Nouvel utilisateur' : `Modifier ${editing.username}`}</h2>
              <button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Fermer"><X size={20} /></button>
            </div>
            {formError && <div className="notice-error" role="alert">{formError}</div>}
            <div className="form-section-fields">
              <label className="form-field"><span>Nom d’utilisateur</span>
                <input required minLength={3} value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} /></label>
              <label className="form-field"><span>E-mail</span>
                <input required type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
              <label className="form-field"><span>{isNew ? 'Mot de passe' : 'Nouveau mot de passe (optionnel)'}</span>
                <input type="password" autoComplete="new-password" required={isNew} minLength={8} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} /></label>
              <label className="form-field"><span>Type</span>
                <select value={draft.userType} onChange={(e) => setDraft({ ...draft, userType: e.target.value as Draft['userType'] })}>
                  <option value="shop">Boutique</option>
                  <option value="admin">Administrateur</option>
                </select></label>
              {isNew && draft.userType === 'shop' && (
                <label className="form-field"><span>Boutique à rattacher</span>
                  <select value={draft.shopId} onChange={(e) => setDraft({ ...draft, shopId: e.target.value })}>
                    <option value="">Aucune</option>
                    {freeShops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select></label>
              )}
              {!isNew && (
                <label className="form-field"><span>Compte bloqué</span>
                  <select value={draft.blocked ? '1' : '0'} onChange={(e) => setDraft({ ...draft, blocked: e.target.value === '1' })}>
                    <option value="0">Non</option>
                    <option value="1">Oui</option>
                  </select></label>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setEditing(null)}>Annuler</button>
              <button type="submit" className="primary-button save-button" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
