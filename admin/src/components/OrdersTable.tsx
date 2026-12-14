import { Eye, Pencil, Trash2 } from 'lucide-react';
import type { Entry } from '../api';

function formatPrice(cents?: number) {
  if (typeof cents !== 'number') return '—';
  const dinars = cents / 100;
  const hasFraction = cents % 100 !== 0;
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(dinars)} DT`;
}

function formatDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date);
}

function statusLabel(value?: string) {
  const labels: Record<string, string> = {
    pending: 'En attente', confirmed: 'Confirmée', processing: 'En préparation',
    shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée',
  };
  return value ? labels[value] ?? value : 'Non renseigné';
}

function statusTone(value?: string) {
  if (value === 'delivered' || value === 'confirmed') return 'status-green';
  if (value === 'cancelled') return 'status-muted';
  return 'status-sand';
}

function customerName(order: Entry) {
  const customer = order.customer && typeof order.customer === 'object'
    ? order.customer as Record<string, unknown> : {};
  if (typeof customer.fullName === 'string' && customer.fullName.trim()) return customer.fullName.trim();
  const name = [customer.firstName, customer.lastName].filter((value): value is string => typeof value === 'string' && value.trim() !== '').join(' ').trim();
  if (name) return name;
  return typeof customer.email === 'string' && customer.email.trim() ? customer.email.trim() : 'Client';
}

function itemsSummary(order: Entry) {
  if (!Array.isArray(order.items)) return '—';
  const quantity = order.items.reduce((total, item) => {
    if (!item || typeof item !== 'object') return total;
    const value = (item as Record<string, unknown>).quantity;
    return total + (typeof value === 'number' && Number.isFinite(value) ? value : 1);
  }, 0);
  return `${order.items.length} article${order.items.length > 1 ? 's' : ''} · ${quantity} unité${quantity > 1 ? 's' : ''}`;
}

function paymentLabel(order: Entry) {
  const payment = order.payment && typeof order.payment === 'object'
    ? order.payment as Record<string, unknown>
    : {};
  const value = payment.status ?? payment.method ?? order.paymentStatus ?? order.paymentMethod;
  if (typeof value !== 'string' || !value.trim()) return 'Non renseigné';
  const labels: Record<string, string> = {
    paid: 'Payé', unpaid: 'Non payé', pending: 'En attente', cash_on_delivery: 'À la livraison', cod: 'À la livraison', card: 'Carte', cash: 'Espèces', flouci: 'Flouci', edinar: 'E-Dinar', bank_transfer: 'Virement',
  };
  return labels[value] ?? value;
}

export default function OrdersTable({
  orders, loading, compact = false, onView, onEdit, onDelete,
}: {
  orders: Entry[];
  loading: boolean;
  compact?: boolean;
  onView?: (entry: Entry) => void;
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
}) {
  if (loading) return <div className="table-state">Chargement des commandes…</div>;
  if (!orders.length) return <div className="table-state">Aucune commande pour le moment.</div>;
  return (
    <div>
      <div className="table-scroll" role="region" aria-label="Commandes" tabIndex={0}>
      <table className={compact ? '' : 'orders-table'}>
        <thead><tr>
          <th>Référence</th><th>Client</th><th>Date</th><th>Articles</th>{!compact && <th>Paiement</th>}<th>Montant</th><th>Statut</th>{!compact && <th>Actions</th>}
        </tr></thead>
        <tbody>{orders.map((order) => {
          return (
            <tr key={order.documentId ?? order.id}>
              <td><strong className="order-reference">#{String(order.externalId ?? order.id).slice(-8)}</strong></td>
              <td>{customerName(order)}</td>
              <td className="muted-cell">{formatDate(order.createdAt)}</td>
              <td className="muted-cell">{itemsSummary(order)}</td>
              {!compact && <td>{paymentLabel(order)}</td>}
              <td>{formatPrice(order.totalCents)}</td>
              <td><span className={`status-pill ${statusTone(order.orderStatus)}`}>{statusLabel(order.orderStatus)}</span></td>
              {!compact && onView && onEdit && onDelete && (
                <td><div className="row-actions">
                  <button className="row-action" title="Consulter" aria-label="Consulter" onClick={() => onView(order)}><Eye size={15} /></button>
                  <button className="row-action" title="Modifier" aria-label="Modifier" onClick={() => onEdit(order)}><Pencil size={14} /></button>
                  <button className="row-action row-action-delete" title="Supprimer" aria-label="Supprimer" onClick={() => onDelete(order)}><Trash2 size={14} /></button>
                </div></td>
              )}
            </tr>
          );
        })}</tbody>
      </table>
      </div>
      {compact && <div className="table-foot">Les commandes sont consultables depuis leur espace dédié.</div>}
    </div>
  );
}
