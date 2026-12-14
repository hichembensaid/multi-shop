import type { Entry } from '../api';
import { FormField, type FieldValue } from './formFields';
import DeliveryNoteDownload from './DeliveryNoteDownload';

type StatusHistoryItem = { from: string; status: string; date: string };

export default function OrderFields({ values, setValue, entry }: {
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
  entry?: Entry;
}) {
  const customer = parseDisplayObject(values.customer);
  const shipping = parseDisplayObject(values.shipping);
  const items = parseDisplayArray(values.items);
  const shippingAddress = firstText(customer, ['shippingAddress', 'address']);
  const shippingMode = firstText(shipping, ['method', 'name', 'mode']);
  const history = normalizeStatusHistory(entry?.statusHistory, entry);

  return <>
    <section className="order-status-block field-wide">
      <label className="form-field">
        <span>Statut de la commande</span>
        <select className="order-status-select" value={String(values.orderStatus)} onChange={(event) => setValue('orderStatus', event.target.value)}>
          <option value="pending">En attente</option>
          <option value="confirmed">Confirmée</option>
          <option value="processing">En préparation</option>
          <option value="shipped">Expédiée</option>
          <option value="delivered">Livrée</option>
          <option value="cancelled">Annulée</option>
        </select>
      </label>
    </section>

    <section className="order-card field-wide">
      <h3>Informations commande</h3>
      <div className="order-description-grid">
        <OrderDescription label="Référence" value={values.externalId} />
        <OrderDescription label="Paiement" value={values.paymentMethod} />
      </div>
    </section>

    <section className="order-card field-wide">
      <h3>Client</h3>
      <div className="order-description-grid">
        <OrderDescription label="Nom" value={firstText(customer, ['fullName', 'name'])} />
        <OrderDescription label="Email" value={firstText(customer, ['email'])} />
        <OrderDescription label="Téléphone" value={firstText(customer, ['phone', 'telephone'])} />
        <OrderDescription label="Adresse" value={shippingAddress} />
        <FormField label="Matricule fiscal (facultatif)" name="fiscalId" value={values.fiscalId} onChange={setValue} placeholder="Ex : 1234567/A/M/000" />
        <FormField label="CIN (facultatif)" name="cin" value={values.cin} onChange={setValue} placeholder="8 chiffres" />
      </div>
    </section>

    <section className="order-card field-wide">
      <h3>Livraison</h3>
      <OrderDescription label="Mode de livraison" value={shippingMode} />
      <OrderDescription label="Adresse" value={firstText(shipping, ['address'])} />
      <OrderDescription label="Ville" value={firstText(shipping, ['city'])} />
      <OrderDescription label="Gouvernorat" value={firstText(shipping, ['governorate'])} />
      <OrderDescription label="Remarque" value={firstText(shipping, ['note'])} />
    </section>

    <section className="order-card field-wide">
      <h3>Articles</h3>
      <div className="order-items-summary">
        {items.length ? items.map((item, index) => {
          const name = firstText(item, ['name', 'title']) || `Article ${index + 1}`;
          const quantity = firstText(item, ['quantity']);
          const price = itemPrice(item);
          return <div className="order-item-summary" key={index}>
            <strong>{name}</strong>
            <span>{quantity !== '—' ? `Quantité : ${quantity}` : ''}{quantity !== '—' && price ? ' · ' : ''}{price}</span>
          </div>;
        }) : <p className="form-section-note">Aucun article.</p>}
      </div>
    </section>

    <section className="order-card field-wide">
      <h3>Montants</h3>
      <div className="order-description-grid">
        <OrderDescription label="Sous-total" value={values.subtotal ? `${values.subtotal} DT` : '—'} />
        <OrderDescription label="Total" value={values.total ? `${values.total} DT` : '—'} />
      </div>
    </section>

    <section className="order-card order-history field-wide">
      <h3>Historique des états</h3>
      {history.length ? (
        <ol className="order-history-list">
          {history.map((item, index) => (
            <li key={`${item.date}-${item.status}-${index}`}>
              <time>{item.date ? formatStatusDate(item.date) : 'Date non renseignée'}</time>
              <span className="status-pill status-green">
                {item.from ? `${statusLabel(item.from)} → ${statusLabel(item.status)}` : statusLabel(item.status)}
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="form-section-note">Aucun historique disponible.</p>}
    </section>
    {entry && <DeliveryNoteDownload entry={entry} />}
  </>;
}

function normalizeStatusHistory(value: unknown, entry?: Entry): StatusHistoryItem[] {
  let raw: unknown = value;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const object = raw as Record<string, unknown>;
    raw = 'data' in object ? object.data : object;
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const object = raw as Record<string, unknown>;
    if ('attributes' in object) raw = object.attributes;
  }
  if (!Array.isArray(raw)) raw = [];

  const items = (raw as unknown[]).flatMap((item): StatusHistoryItem[] => {
    if (!item || typeof item !== 'object') return [];
    let record = item as Record<string, unknown>;
    if ('attributes' in record && record.attributes && typeof record.attributes === 'object') {
      record = record.attributes as Record<string, unknown>;
    }
    const status = typeof record.status === 'string'
      ? record.status
      : typeof record.orderStatus === 'string'
        ? record.orderStatus
        : typeof record.state === 'string'
          ? record.state
          : typeof record.label === 'string'
            ? record.label
            : '';
    const date = typeof record.at === 'string'
      ? record.at
      : typeof record.date === 'string'
        ? record.date
        : typeof record.createdAt === 'string'
          ? record.createdAt
          : typeof record.updatedAt === 'string'
            ? record.updatedAt
            : typeof record.timestamp === 'string'
              ? record.timestamp
              : '';
    const from = typeof record.from === 'string' ? record.from.trim() : '';
    return status.trim() ? [{ from, status: status.trim(), date }] : [];
  });

  if (!items.length && entry?.orderStatus?.trim()) {
    items.push({
      from: '',
      status: entry.orderStatus.trim(),
      date: entry.updatedAt || entry.createdAt || '',
    });
  }

  return items.sort((a, b) => {
    const left = a.date ? new Date(a.date).getTime() : 0;
    const right = b.date ? new Date(b.date).getTime() : 0;
    return (Number.isNaN(left) ? 0 : left) - (Number.isNaN(right) ? 0 : right);
  });
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: 'En attente', confirmed: 'Confirmée', processing: 'En préparation',
    shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée',
  };
  return labels[status] || status;
}

function formatStatusDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function parseDisplayObject(value: FieldValue | undefined): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(value ?? '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function parseDisplayArray(value: FieldValue | undefined): Record<string, unknown>[] {
  try {
    const parsed = JSON.parse(String(value ?? '[]'));
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') as Record<string, unknown>[] : [];
  } catch {
    return [];
  }
}

function firstText(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '—';
}

function itemPrice(item: Record<string, unknown>): string {
  const cents = typeof item.priceCents === 'number' ? item.priceCents : undefined;
  const price = typeof item.price === 'number' ? item.price : undefined;
  if (typeof cents === 'number') return `${(cents / 100).toFixed(2)} DT`;
  if (typeof price === 'number') return `${price.toFixed(2)} DT`;
  return '';
}

function OrderDescription({ label, value }: { label: string; value?: FieldValue }) {
  return <dl className="order-description">
    <dt>{label}</dt>
    <dd>{String(value ?? '—') || '—'}</dd>
  </dl>;
}
