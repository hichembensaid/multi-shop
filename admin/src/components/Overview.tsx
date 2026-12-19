import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Leaf, PackageOpen, Shapes, ClipboardList } from 'lucide-react';
import { getOverview, type ResourceKey } from '../api';
import { messageOf } from '../utils';
import OrdersTable from './OrdersTable';
import { compareOrdersNewestFirst, formatPrice } from './resourceUtils';

type ViewKey = 'overview' | ResourceKey;

export default function Overview({ onNavigate }: { onNavigate: (view: ViewKey) => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getOverview>> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getOverview().then(setData).catch((loadError) => setError(messageOf(loadError)));
  }, []);

  const products = data?.products ?? 0;
  const categories = data?.categories ?? 0;
  const orders = data?.orders ?? [];
  const totalRevenue = orders.reduce((total, order) => total + (order.totalCents ?? 0), 0);
  const latestOrders = [...orders].sort(compareOrdersNewestFirst).slice(0, 5);

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Votre boutique, en un regard</p>
          <h1>Bonjour, bienvenue sur HbsPanel.</h1>
          <p className="page-subtitle">Voici ce qui se passe dans votre maison aujourd’hui.</p>
        </div>
        <span className="date-stamp">{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date())}</span>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="metric-grid" aria-label="Résumé de la boutique">
        <Metric icon={PackageOpen} label="Produits en catalogue" value={data ? products.toString() : '—'} note="Références disponibles" tone="green" />
        <Metric icon={Shapes} label="Catégories" value={data ? categories.toString() : '—'} note="Univers de la boutique" tone="sand" />
        <Metric icon={ClipboardList} label="Commandes" value={data ? orders.length.toString() : '—'} note="Toutes périodes" tone="clay" />
        <Metric icon={ArrowUpRight} label="Chiffre des commandes" value={data ? formatPrice(totalRevenue) : '—'} note="Total enregistré" tone="blue" />
      </section>
      <section className="overview-grid">
        <div className="panel orders-panel">
          <div className="panel-heading">
            <div><h2>Commandes récentes</h2><p>Les dernières commandes de la boutique</p></div>
            <button className="text-button" onClick={() => onNavigate('orders')}>Voir les commandes <ArrowUpRight size={15} /></button>
          </div>
          <OrdersTable orders={latestOrders} loading={!data && !error} compact />
        </div>
        <div className="panel catalog-panel">
          <div className="panel-heading"><div><h2>Dans la boutique</h2><p>Accès rapide au catalogue</p></div></div>
          <div className="catalog-links">
            <CatalogLink icon={PackageOpen} label="Produits" count={data ? products : null} onClick={() => onNavigate('products')} />
            <CatalogLink icon={Shapes} label="Catégories" count={data ? categories : null} onClick={() => onNavigate('categories')} />
          </div>
          <div className="catalog-note"><span className="note-mark"><Leaf size={17} /></span><span>Un catalogue clair aide vos clients à trouver la bonne pièce.</span></div>
        </div>
      </section>
    </div>
  );
}

function Metric({ icon: Icon, label, value, note, tone }: {
  icon: typeof PackageOpen;
  label: string;
  value: string;
  note: string;
  tone: string;
}) {
  return (
    <div className={`metric-card tone-${tone}`}>
      <div className="metric-top"><span className="metric-icon"><Icon size={18} /></span><span className="metric-note-icon"><ArrowDownRight size={16} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-label">{label}</div>
      <div className="metric-note">{note}</div>
    </div>
  );
}

function CatalogLink({ icon: Icon, label, count, onClick }: {
  icon: typeof PackageOpen;
  label: string;
  count: number | null;
  onClick: () => void;
}) {
  return (
    <button className="catalog-link" onClick={onClick}>
      <span className="catalog-icon"><Icon size={18} /></span><span>{label}</span>
      {count !== null && <small>{count}</small>}
      <ArrowUpRight className="catalog-arrow" size={16} />
    </button>
  );
}
