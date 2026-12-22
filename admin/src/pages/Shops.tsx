import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Palette, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  createShop, deleteShop, getManagedShops, getManagedUsers, getSelectedShop, setSelectedShop, updateShop,
  type ManagedShop, type ManagedUser, type ShopPlan, type ShopStatus,
} from '../api';
import Modal from '../components/Modal';
import SiteBundleDialog from '../components/SiteBundleDialog';
import { messageOf } from '../utils';

type Draft = {
  name: string; tenant: string; domain: string; subdomain: string;
  shopStatus: ShopStatus; plan: ShopPlan; ownerId: string;
  ownerUsername: string; ownerEmail: string; ownerPassword: string;
};
const emptyDraft: Draft = {
  name: '', tenant: '', domain: '', subdomain: '', shopStatus: 'active', plan: 'free', ownerId: '',
  ownerUsername: '', ownerEmail: '', ownerPassword: '',
};
const statusLabels: Record<ShopStatus, string> = { pending: 'En attente', active: 'Active', suspended: 'Suspendue', archived: 'Archivée' };
const planLabels: Record<ShopPlan, string> = { free: 'Gratuit', standard: 'Standard', premium: 'Premium' };
const statusClass: Record<ShopStatus, string> = { pending: 'status-sand', active: 'status-green', suspended: 'status-sand', archived: 'status-muted' };
const formatSize = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} Mo` : `${Math.round(kb)} Ko`);

export default function Shops() {
  const [shops, setShops] = useState<ManagedShop[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<ManagedShop | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [removing, setRemoving] = useState<ManagedShop | null>(null);
  const [removeConfirm, setRemoveConfirm] = useState('');
  const [removeOwner, setRemoveOwner] = useState(false);
  const [removingBusy, setRemovingBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [bundleShop, setBundleShop] = useState<ManagedShop | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [s, u] = await Promise.all([getManagedShops(), getManagedUsers()]);
      setShops(s);
      setUsers(u);
    } catch (e) { setError(messageOf(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function open(shop: ManagedShop | 'new') {
    setFormError('');
    setEditing(shop);
    setDraft(shop === 'new' ? emptyDraft : {
      name: shop.name, tenant: shop.tenant, domain: shop.domain ?? '', subdomain: shop.subdomain ?? '',
      shopStatus: shop.shopStatus, plan: shop.plan, ownerId: shop.owner ? String(shop.owner.id) : '',
            ownerUsername: '', ownerEmail: '', ownerPassword: '',
          });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError('');
    try {
      const common = {
        name: draft.name, domain: draft.domain, subdomain: draft.subdomain,
        shopStatus: draft.shopStatus, plan: draft.plan, ownerId: draft.ownerId || null,
      };
      if (editing === 'new') {
        const newOwner = !draft.ownerId && draft.ownerEmail
          ? { username: draft.ownerUsername, email: draft.ownerEmail, password: draft.ownerPassword } : undefined;
        await createShop({ ...common, tenant: draft.tenant, newOwner });
      }
      else await updateShop(editing.id, common);
      setEditing(null);
      await load();
    } catch (e) { setFormError(messageOf(e)); } finally { setSaving(false); }
  }

  function openRemoval(shop: ManagedShop) {
    setRemoveError('');
    setRemoveConfirm('');
    setRemoveOwner(false);
    setRemoving(shop);
  }

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (!removing || removeConfirm !== removing.tenant) return;
    setRemovingBusy(true);
    setRemoveError('');
    try {
      await deleteShop(removing.id, { confirm: removeConfirm, deleteOwner: removeOwner });
      const wasSelected = getSelectedShop() === removing.slug;
      setRemoving(null);
      if (wasSelected) {
        setSelectedShop(null);
        window.location.reload();
        return;
      }
      await load();
    } catch (e) { setRemoveError(messageOf(e)); } finally { setRemovingBusy(false); }
  }

  const isNew = editing === 'new';
  const currentId = editing && editing !== 'new' ? editing.id : null;
  const ownedElsewhere = new Set(shops.filter((s) => s.owner && s.id !== currentId).map((s) => s.owner!.id));
  const owners = users.filter((u) => u.userType === 'shop' && !ownedElsewhere.has(u.id));

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <h1>Boutiques</h1>
          <p className="page-subtitle">Créez et gérez les boutiques, leur statut, leur domaine et leur propriétaire.</p>
        </div>
        <div className="heading-actions">
          <span className="result-count">{shops.length} boutique{shops.length > 1 ? 's' : ''}</span>
          <button className="secondary-button" disabled={loading} onClick={() => void load()}><RefreshCw size={16} /> Actualiser</button>
          <button className="primary-button" onClick={() => open('new')}><Plus size={16} /> Nouvelle boutique</button>
        </div>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="panel resource-panel" aria-busy={loading}>
        {loading ? <div className="table-state" role="status">Chargement…</div> : !shops.length ? <div className="table-state">Aucune boutique.</div> : (
          <div className="table-scroll" role="region" aria-label="Liste des boutiques" tabIndex={0}>
            <table>
              <thead><tr><th>Boutique</th><th>Domaine</th><th>Propriétaire</th><th>Plan</th><th>Produits</th><th>Catégories</th><th>Commandes</th><th>Photos</th><th>Création</th><th>Statut</th><th>Actions</th></tr></thead>
              <tbody>{shops.map((shop) => (
                <tr key={shop.id}>
                  <td><strong>{shop.name}{shop.isDefault ? ' (par défaut)' : ''}</strong><span className="message-email">{shop.slug} · {shop.tenant}</span></td>
                  <td>{shop.domain || shop.subdomain || '—'}</td>
                  <td>{shop.owner ? <>{shop.owner.username}<span className="message-email">{shop.owner.email}</span></> : '—'}</td>
                  <td>{planLabels[shop.plan] ?? shop.plan}</td>
                  <td>{shop.stats?.products ?? '—'}</td>
                  <td>{shop.stats?.categories ?? '—'}</td>
                  <td>{shop.stats?.orders ?? '—'}</td>
                  <td>{shop.stats ? <>{shop.stats.files}<span className="message-email">{formatSize(shop.stats.filesSizeKb)}</span></> : '—'}</td>
                  <td>{shop.createdAt ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(shop.createdAt)) : '—'}</td>
                  <td><span className={`status-pill ${statusClass[shop.shopStatus]}`}>{statusLabels[shop.shopStatus] ?? shop.shopStatus}</span></td>
                  <td><div className="row-actions">
                    <button className="row-action" onClick={() => setBundleShop(shop)} aria-label={`Refonte de ${shop.name}`} title="Export / import de refonte"><Palette size={16} /></button>
                    <button className="row-action" onClick={() => open(shop)} aria-label={`Modifier ${shop.name}`} title="Modifier"><Pencil size={16} /></button>
                    {!shop.isDefault && <button className="row-action row-action-delete" onClick={() => openRemoval(shop)} aria-label={`Supprimer ${shop.name}`} title="Supprimer"><Trash2 size={16} /></button>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {bundleShop && <SiteBundleDialog shop={bundleShop} onClose={() => setBundleShop(null)} onApplied={() => void load()} />}
      {removing && (
        <Modal className="details-dialog" label="Suppression de la boutique" titleId="shop-delete-title" onClose={() => !removingBusy && setRemoving(null)}>
          <form onSubmit={(event) => void remove(event)}>
            <div className="message-detail-heading">
              <h2 id="shop-delete-title">Supprimer {removing.name}</h2>
              <button type="button" className="icon-button" onClick={() => setRemoving(null)} disabled={removingBusy} aria-label="Fermer"><X size={20} /></button>
            </div>
            {removeError && <div className="notice-error" role="alert">{removeError}</div>}
            <p>Cette action est <strong>définitive</strong> : produits, catégories, commandes, messages, réservations, blog, pages, réglages, page d’accueil, ainsi que tous les fichiers et photos de la boutique seront supprimés.</p>
            <div className="form-section-fields">
              <label className="form-field"><span>Pour confirmer, saisissez l’identifiant « {removing.tenant} »</span>
                <input required autoComplete="off" value={removeConfirm} onChange={(e) => setRemoveConfirm(e.target.value)} /></label>
              {removing.owner?.id !== undefined && (
                <label className="form-field"><span>
                  <input type="checkbox" checked={removeOwner} onChange={(e) => setRemoveOwner(e.target.checked)} /> Supprimer aussi le compte du propriétaire ({removing.owner.username})
                </span></label>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setRemoving(null)} disabled={removingBusy}>Annuler</button>
              <button type="submit" className="primary-button save-button" disabled={removingBusy || removeConfirm !== removing.tenant}>{removingBusy ? 'Suppression…' : 'Supprimer définitivement'}</button>
            </div>
          </form>
        </Modal>
      )}
      {editing && (
        <Modal className="details-dialog" label="Boutique" titleId="shop-dialog-title" onClose={() => setEditing(null)}>
          <form onSubmit={(event) => void save(event)}>
            <div className="message-detail-heading">
              <h2 id="shop-dialog-title">{isNew ? 'Nouvelle boutique' : `Modifier ${editing.name}`}</h2>
              <button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Fermer"><X size={20} /></button>
            </div>
            {formError && <div className="notice-error" role="alert">{formError}</div>}
            <div className="form-section-fields">
              <label className="form-field"><span>Nom</span>
                <input required minLength={2} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
              <label className="form-field"><span>Identifiant (tenant){isNew ? '' : ' — non modifiable'}</span>
                <input required disabled={!isNew} pattern="[a-z0-9][a-z0-9\-]{1,59}" value={draft.tenant} onChange={(e) => setDraft({ ...draft, tenant: e.target.value.toLowerCase() })} /></label>
              <label className="form-field"><span>Domaine</span>
                <input value={draft.domain} placeholder="maboutique.tn" onChange={(e) => setDraft({ ...draft, domain: e.target.value })} /></label>
              <label className="form-field"><span>Sous-domaine</span>
                <input value={draft.subdomain} onChange={(e) => setDraft({ ...draft, subdomain: e.target.value })} /></label>
              <label className="form-field"><span>Statut</span>
                <select value={draft.shopStatus} onChange={(e) => setDraft({ ...draft, shopStatus: e.target.value as ShopStatus })}>
                  {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
              <label className="form-field"><span>Plan</span>
                <select value={draft.plan} onChange={(e) => setDraft({ ...draft, plan: e.target.value as ShopPlan })}>
                  {Object.entries(planLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
              <label className="form-field"><span>Propriétaire</span>
                <select value={draft.ownerId} onChange={(e) => setDraft({ ...draft, ownerId: e.target.value })}>
                  <option value="">Aucun</option>
                  {owners.map((u) => <option key={u.id} value={u.id}>{u.username} ({u.email})</option>)}
                </select></label>
              {isNew && !draft.ownerId && (<>
                <label className="form-field"><span>Nouveau propriétaire — nom d’utilisateur</span>
                  <input minLength={3} autoComplete="off" value={draft.ownerUsername} onChange={(e) => setDraft({ ...draft, ownerUsername: e.target.value })} /></label>
                <label className="form-field"><span>Nouveau propriétaire — e-mail</span>
                  <input type="email" autoComplete="off" value={draft.ownerEmail} onChange={(e) => setDraft({ ...draft, ownerEmail: e.target.value })} /></label>
                <label className="form-field"><span>Nouveau propriétaire — mot de passe</span>
                  <input type="password" minLength={6} autoComplete="new-password" required={!!draft.ownerEmail} value={draft.ownerPassword} onChange={(e) => setDraft({ ...draft, ownerPassword: e.target.value })} /></label>
              </>)}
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
