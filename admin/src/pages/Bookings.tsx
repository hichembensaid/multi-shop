import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  changeBookingStatus, getBookingConfig, getBookings, getBookingSlots, saveBookingConfig, updateBooking,
  type Booking, type BookingConfig, type BookingDay, type BookingStatus, type Pagination,
} from '../api';
import { messageOf } from '../utils';
import './bookings.css';

const statusLabels: Record<BookingStatus, string> = {
  pending: 'En attente', confirmed: 'Confirmée', rejected: 'Refusée', cancelled: 'Annulée',
};
const statusClass: Record<BookingStatus, string> = {
  pending: 'status-sand', confirmed: 'status-green', rejected: 'booking-rejected', cancelled: 'status-muted',
};
const weekdays = [
  { value: 1, label: 'Lundi' }, { value: 2, label: 'Mardi' }, { value: 3, label: 'Mercredi' }, { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' }, { value: 6, label: 'Samedi' }, { value: 0, label: 'Dimanche' },
];
const durations = [10, 15, 20, 30, 45, 60, 90, 120];
const formatDate = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(new Date(`${value}T00:00:00`));
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

type Tab = 'bookings' | 'slots' | 'config';

export default function Bookings() {
  const [tab, setTab] = useState<Tab>('bookings');
  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <h1>Réservations</h1>
          <p className="page-subtitle">Gérez les demandes de rendez-vous, les créneaux et les horaires de réservation.</p>
        </div>
      </div>
      <div className="booking-tabs" role="tablist">
        {([['bookings', 'Demandes'], ['slots', 'Créneaux'], ['config', 'Horaires et capacité']] as const).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'bookings' && <BookingList />}
      {tab === 'slots' && <SlotOverview />}
      {tab === 'config' && <BookingSettings />}
    </div>
  );
}

function BookingList() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [revision, setRevision] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getBookings(page, status).then((response) => {
      if (!active) return;
      const lastPage = Math.max(1, response.meta.pagination.pageCount);
      if (page > lastPage) { setPage(lastPage); return; }
      setBookings(response.data);
      setPagination(response.meta.pagination);
    }).catch((reason: unknown) => { if (active) setError(messageOf(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, revision]);

  async function act(booking: Booking, action: 'confirm' | 'reject' | 'cancel') {
    setBusy(booking.documentId);
    setError('');
    try {
      await changeBookingStatus(booking.documentId, action);
      setRevision((value) => value + 1);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="heading-actions booking-toolbar">
        <label>Statut{' '}
          <select value={status} onChange={(event) => { setStatus(event.target.value as BookingStatus | ''); setPage(1); }}>
            <option value="">Tous</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <span className="result-count">{pagination ? `${pagination.total} réservation${pagination.total > 1 ? 's' : ''}` : 'Chargement...'}</span>
        <button className="primary-button" disabled={loading} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={16} /> Actualiser</button>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="panel resource-panel" aria-busy={loading}>
        {loading ? <div className="table-state" role="status">Chargement des réservations...</div>
          : !bookings.length ? <div className="table-state">Aucune réservation.</div> : (
            <div className="table-scroll">
              <table className="messages-table">
                <thead><tr><th>Client</th><th>Rendez-vous</th><th>Motif</th><th>Statut</th><th>Actions</th></tr></thead>
                <tbody>{bookings.map((booking) => (
                  <tr key={booking.documentId}>
                    <td><strong>{booking.lastName} {booking.firstName}</strong>
                      <span className="message-email"><a href={`tel:${booking.phone}`}>{booking.phone}</a></span>
                      {booking.email && <span className="message-email"><a href={`mailto:${booking.email}`}>{booking.email}</a></span>}</td>
                    <td>{formatDate(booking.date)}<span className="message-email">{booking.startTime} – {booking.endTime}</span>
                      <span className={`status-pill ${booking.editState === 'edited' ? 'status-sand' : 'status-muted'}`}>{booking.editState === 'edited' ? 'Éditée' : 'Initiale'}</span></td>
                    <td className="booking-reason">{booking.reason || '—'}</td>
                    <td><span className={`status-pill ${statusClass[booking.status]}`}>{statusLabels[booking.status]}</span></td>
                    <td className="booking-actions">
                      {booking.status === 'pending' && <>
                        <button className="row-action" disabled={busy !== null} title="Confirmer" aria-label={`Confirmer la réservation de ${booking.lastName}`} onClick={() => void act(booking, 'confirm')}><Check size={16} /></button>
                        <button className="row-action row-action-delete" disabled={busy !== null} title="Refuser" aria-label={`Refuser la réservation de ${booking.lastName}`} onClick={() => void act(booking, 'reject')}><X size={16} /></button>
                      </>}
                      {(booking.status === 'pending' || booking.status === 'confirmed') && (
                        <button className="booking-cancel" disabled={busy !== null} onClick={() => void act(booking, 'cancel')}>Annuler</button>
                      )}
                      <button className="row-action" disabled={busy !== null} title="Modifier" aria-label={`Modifier la réservation de ${booking.lastName}`} onClick={() => setEditing(booking)}><Pencil size={16} /></button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        {!loading && pagination && pagination.total > 0 && (
          <nav className="pagination-controls" aria-label="Pagination des réservations">
            <button disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Précédent</button>
            <span>Page {page} / {pagination.pageCount}</span>
            <button disabled={page >= pagination.pageCount} onClick={() => setPage((value) => value + 1)}>Suivant</button>
          </nav>
        )}
      </section>
      {editing && <EditBookingDialog booking={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRevision((value) => value + 1); }} />}
    </>
  );
}

function EditBookingDialog({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(booking.date);
  const [startTime, setStartTime] = useState(booking.startTime);
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [times, setTimes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!date) return;
    let active = true;
    getBookingSlots(date, date).then((days) => {
      if (active) setTimes((days[0]?.slots ?? []).filter((slot) => slot.reason !== 'closed').map((slot) => slot.startTime));
    }).catch(() => { if (active) setTimes([]); });
    return () => { active = false; };
  }, [date]);

  const options = [...new Set([...(date === booking.date ? [booking.startTime] : []), ...times])].sort();

  async function save() {
    if (!date || !startTime) { setError('Date et heure obligatoires.'); return; }
    setSaving(true);
    setError('');
    try {
      await updateBooking(booking.documentId, { date, startTime, status });
      onSaved();
    } catch (reason) {
      setError(messageOf(reason));
      setSaving(false);
    }
  }

  return (
    <div className="booking-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Modifier la réservation">
      <div className="booking-dialog">
        <h2>Modifier la réservation</h2>
        <p className="page-subtitle">{booking.lastName} {booking.firstName}</p>
        {error && <div className="notice-error" role="alert">{error}</div>}
        <label>Date <input type="date" value={date} onChange={(event) => { setDate(event.target.value); setStartTime(''); }} /></label>
        <label>Heure
          <select value={startTime} onChange={(event) => setStartTime(event.target.value)}>
            <option value="" disabled>Choisir…</option>
            {options.map((time) => <option key={time} value={time}>{time}</option>)}
          </select>
        </label>
        <label>Statut
          <select value={status} onChange={(event) => setStatus(event.target.value as BookingStatus)}>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="booking-dialog-actions">
          <button onClick={onClose} disabled={saving}>Fermer</button>
          <button className="primary-button" onClick={() => void save()} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </div>
    </div>
  );
}

function SlotOverview() {
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<BookingDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!date) return;
    let active = true;
    setLoading(true);
    setError('');
    getBookingSlots(date, date).then((days) => { if (active) setDay(days[0] ?? null); })
      .catch((reason: unknown) => { if (active) setError(messageOf(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date, revision]);

  return (
    <>
      <div className="heading-actions booking-toolbar">
        <label>Date <input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <button className="primary-button" disabled={loading} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={16} /> Actualiser</button>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="panel resource-panel" aria-busy={loading}>
        {loading ? <div className="table-state" role="status">Chargement des créneaux...</div>
          : !day?.slots.length ? <div className="table-state">Aucun créneau configuré. Définissez les horaires dans « Horaires et capacité ».</div> : (
            <ul className="booking-slot-list">
              {day.slots.map((slot) => {
                const closed = slot.reason === 'closed';
                const ratio = slot.capacity ? Math.min(100, Math.round((slot.booked / slot.capacity) * 100)) : 0;
                return (
                  <li key={slot.startTime} className={closed ? 'slot-closed' : ''}>
                    <strong>{slot.startTime} – {slot.endTime}</strong>
                    {closed ? <span className="muted-cell">Fermé</span> : <>
                      <div className="slot-meter" role="img" aria-label={`${slot.booked} sur ${slot.capacity} places confirmées`}><span style={{ width: `${ratio}%` }} /></div>
                      <span>{slot.booked}/{slot.capacity} confirmé{slot.booked > 1 ? 's' : ''}{slot.pending > 0 && ` · ${slot.pending} en attente`}</span>
                      <span className={`status-pill ${slot.reason === 'full' ? 'booking-rejected' : slot.reason ? 'status-muted' : 'status-green'}`}>
                        {slot.reason === 'full' ? 'Complet' : slot.reason ? 'Indisponible' : 'Disponible'}
                      </span>
                    </>}
                    {slot.bookings.length > 0 && (
                      <ul className="slot-bookings">{slot.bookings.map((booking) => (
                        <li key={booking.documentId}>{booking.lastName} {booking.firstName} · {booking.phone} <em>({statusLabels[booking.status]})</em></li>
                      ))}</ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </>
  );
}

function BookingSettings() {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    getBookingConfig().then(setConfig).catch((reason: unknown) => setError(messageOf(reason)));
  }, []);
  useEffect(load, [load]);

  if (!config) return error ? <div className="notice-error" role="alert">{error}</div> : <div className="table-state" role="status">Chargement...</div>;

  const update = (patch: Partial<BookingConfig>) => { setConfig({ ...config, ...patch }); setNotice(''); };
  const updateRow = (index: number, patch: Partial<BookingConfig['schedules'][number]>) =>
    update({ schedules: config.schedules.map((row, i) => i === index ? { ...row, ...patch } : row) });

  async function save() {
    if (!config) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      setConfig(await saveBookingConfig(config));
      setNotice('Configuration enregistrée.');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel booking-config">
      {error && <div className="notice-error" role="alert">{error}</div>}
      {notice && <div className="booking-notice" role="status">{notice}</div>}
      <div className="booking-config-grid">
        <label><input type="checkbox" checked={config.enabled} onChange={(event) => update({ enabled: event.target.checked })} /> Réservations ouvertes</label>
        <label><input type="checkbox" checked={config.autoConfirm} onChange={(event) => update({ autoConfirm: event.target.checked })} /> Confirmer automatiquement les demandes</label>
        <label>Durée d’un créneau
          <select value={config.slotDuration} onChange={(event) => update({ slotDuration: Number(event.target.value) })}>
            {[...new Set([...durations, config.slotDuration])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value} min</option>)}
          </select>
        </label>
        <label>Réservation possible jusqu’à (jours)
          <input type="number" min={1} max={365} value={config.maxAdvanceDays} onChange={(event) => update({ maxAdvanceDays: Number(event.target.value) })} />
        </label>
        <label>Fuseau horaire
          <input type="text" value={config.timezone} onChange={(event) => update({ timezone: event.target.value })} />
        </label>
      </div>
      <h2 className="booking-config-title">Jours et horaires</h2>
      <p className="page-subtitle">Chaque plage définit les horaires réservables et le nombre de rendez-vous simultanés par créneau (1 = un seul rendez-vous).</p>
      {weekdays.map(({ value, label }) => {
        const rows = config.schedules.map((row, index) => ({ row, index })).filter(({ row }) => row.weekday === value);
        return (
          <div key={value} className="booking-day-row">
            <strong>{label}</strong>
            <div>
              {!rows.length && <span className="muted-cell">Fermé</span>}
              {rows.map(({ row, index }) => (
                <div key={index} className="booking-range">
                  <input type="time" aria-label={`${label} début`} value={row.startTime} onChange={(event) => updateRow(index, { startTime: event.target.value })} />
                  <span>à</span>
                  <input type="time" aria-label={`${label} fin`} value={row.endTime} onChange={(event) => updateRow(index, { endTime: event.target.value })} />
                  <label>Capacité <input type="number" min={1} max={100} value={row.capacity} onChange={(event) => updateRow(index, { capacity: Number(event.target.value) })} /></label>
                  <button className="row-action row-action-delete" title="Supprimer la plage" aria-label={`Supprimer la plage du ${label}`} onClick={() => update({ schedules: config.schedules.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
                </div>
              ))}
              <button className="booking-add" onClick={() => update({ schedules: [...config.schedules, { weekday: value, startTime: '08:00', endTime: '18:00', capacity: 1 }] })}><Plus size={14} /> Ajouter une plage</button>
            </div>
          </div>
        );
      })}
      <div className="booking-save"><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button></div>
    </section>
  );
}
