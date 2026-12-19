import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Store, UserX, Users as UsersIcon, CheckCircle2 } from 'lucide-react';
import { getManagedShops, getManagedUsers, setSelectedShop, type ManagedShop, type ManagedUser, type ShopStatus } from '../api';
import { messageOf } from '../utils';

const statusLabels: Record<ShopStatus, string> = { pending: 'En attente', active: 'Active', suspended: 'Suspendue', archived: 'Archivée' };
const statusClass: Record<ShopStatus, string> = { pending: 'status-sand', active: 'status-green', suspended: 'status-sand', archived: 'status-muted' };
const planLabels = { free: 'Gratuit', standard: 'Standard', premium: 'Premium' } as const;

export default function AdminOverview({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [shops, setShops] = useState<ManagedShop[] | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([getManagedShops(), getManagedUsers()])
      .then(([s, u]) => { setShops(s); setUsers(u); })
      .catch((e) => setError(messageOf(e)));
  }, []);

  const stats = useMemo(() => {
    const list = shops ?? [];
    const count = (status: ShopStatus) => list.filter((s) => s.shopStatus === status).length;
    return {
      total: list.length,
      active: count('active'),
      pending: count('pending'),
      suspended: count('suspended') + count('archived'),
      noOwner: list.filter((s) => !s.owner).length,
      owners: users.filter((u) => u.userType === 'shop').length,
      blocked: users.filter((u) => u.blocked).length,
      plans: (Object.keys(planLabels) as (keyof typeof planLabels)[]).map((plan) => ({
        plan, count: list.filter((s) => s.plan === plan).length,
      })),
    };
  }, [shops, users]);

  const recent = useMemo(
    () => [...(shops ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    [shops],
  );
  const attention = useMemo(
    () => (shops ?? []).filter((s) => s.shopStatus !== 'active' || !s.owner).slice(0, 6),
    [shops],
  );
  const loaded = shops !== null;
  const val = (n: number) => (loaded ? n.toString() : '—');

  function manage(shop: ManagedShop) {
    setSelectedShop(shop.slug);
    window.location.assign('/products');
  }

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration de la plateforme</p>
          <h1>Boutiques et propriétaires</h1>
          <p className="page-subtitle">Suivez l’ensemble des boutiques hébergées, leur statut et leurs comptes.</p>
        </div>
        <span className="date-stamp">{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date())}</span>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="metric-grid" aria-label="Résumé de la plateforme">
        <Metric icon={Store} label="Boutiques" value={val(stats.total)} note={`${stats.pending} en attente`} tone="green" />
        <Metric icon={CheckCircle2} label="Boutiques actives" value={val(stats.active)} note="En ligne" tone="blue" />
        <Metric icon={UsersIcon} label="Propriétaires" value={val(stats.owners)} note={`${stats.noOwner} boutique(s) sans propriétaire`} tone="sand" />
        <Metric icon={UserX} label="Suspendues / archivées" value={val(stats.suspended)} note={`${stats.blocked} compte(s) bloqué(s)`} tone="clay" />
      </section>
      <section className="overview-grid">
        <div className="panel orders-panel">
          <div className="panel-heading">
            <div><h2>Dernières boutiques</h2><p>Boutiques créées récemment</p></div>
            <button className="text-button" onClick={() => onNavigate('/shops')}>Gérer les boutiques <ArrowUpRight size={15} /></button>
          </div>
          {!loaded && !error ? <div className="table-state" role="status">Chargement…</div> : !recent.length ? <div className="table-state">Aucune boutique.</div> : (
            <div className="table-scroll" role="region" aria-label="Dernières boutiques" tabIndex={0}>
              <table>
                <thead><tr><th>Boutique</th><th>Propriétaire</th><th>Plan</th><th>Statut</th><th>Actions</th></tr></thead>
                <tbody>{recent.map((shop) => (
                  <tr key={shop.id}>
                    <td><strong>{shop.name}</strong><span className="message-email">{shop.domain || shop.subdomain || shop.slug}</span></td>
                    <td>{shop.owner ? shop.owner.username : '—'}</td>
                    <td>{planLabels[shop.plan] ?? shop.plan}</td>
                    <td><span className={`status-pill ${statusClass[shop.shopStatus]}`}>{statusLabels[shop.shopStatus] ?? shop.shopStatus}</span></td>
                    <td><button className="text-button" onClick={() => manage(shop)}>Ouvrir <ArrowUpRight size={15} /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div className="panel catalog-panel">
          <div className="panel-heading"><div><h2>Répartition par plan</h2><p>Abonnements des boutiques</p></div></div>
          <div className="catalog-links">
            {stats.plans.map(({ plan, count }) => (
              <div className="catalog-link" key={plan}>
                <span>{planLabels[plan]}</span>{loaded && <small>{count}</small>}
              </div>
            ))}
          </div>
          <div className="panel-heading"><div><h2>À surveiller</h2><p>Boutiques inactives ou sans propriétaire</p></div></div>
          <div className="catalog-links">
            {loaded && !attention.length && <div className="table-state">Tout est en ordre.</div>}
            {attention.map((shop) => (
              <button className="catalog-link" key={shop.id} onClick={() => onNavigate('/shops')}>
                <span>{shop.name}</span>
                <small>{shop.owner ? statusLabels[shop.shopStatus] : 'Sans propriétaire'}</small>
                <ArrowUpRight className="catalog-arrow" size={16} />
              </button>
            ))}
          </div>
          <div className="catalog-note">
            <button className="text-button" onClick={() => onNavigate('/users')}>Gérer les utilisateurs <ArrowUpRight size={15} /></button>
          </div>
        </div>
      </section>
    </div>
  );
}

function Metric({ icon: Icon, label, value, note, tone }: {
  icon: typeof Store; label: string; value: string; note: string; tone: string;
}) {
  return (
    <div className={`metric-card tone-${tone}`}>
      <div className="metric-top"><span className="metric-icon"><Icon size={18} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-label">{label}</div>
      <div className="metric-note">{note}</div>
    </div>
  );
}
