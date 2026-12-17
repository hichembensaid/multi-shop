import type { Core } from '@strapi/strapi';
import {
  BOOKING_STATUSES, BookingError, DEFAULT_CONFIG, MAX_RANGE_DAYS, addDays, buildDay, daysBetween, isDate,
  isTime, nowIn, toMinutes, validateConfig, validateSchedules,
  type BookingConfig, type BookingStatus, type Day, type ScheduleRow,
} from './booking';
import { resolveShop } from './shop-context';

const SETTING_UID = 'api::booking-setting.booking-setting';
const SCHEDULE_UID = 'api::booking-schedule.booking-schedule';
const BOOKING_UID = 'api::booking.booking';
const ACTIVE = ['pending', 'confirmed'];

// Verrou en mémoire par boutique : sérialise la vérification de capacité et l'écriture dans ce processus.
const locks = new Map<string, Promise<void>>();
async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = previous.then(() => new Promise<void>((resolve) => { release = resolve; }));
  locks.set(key, current);
  await previous;
  try {
    return await task();
  } finally {
    release();
    if (locks.get(key) === current) locks.delete(key);
  }
}

export async function tenantOf(strapi: Core.Strapi, ctx: any): Promise<string> {
  const shop = await resolveShop(strapi, ctx);
  if (!shop?.tenant) throw new BookingError(403, 'Aucune boutique n\'est associée à cette requête.');
  return shop.tenant;
}

export async function loadConfig(strapi: Core.Strapi, tenant: string): Promise<BookingConfig> {
  const row = await strapi.db.query(SETTING_UID as any).findOne({ where: { tenant } });
  if (!row) return { ...DEFAULT_CONFIG };
  return {
    slotDuration: row.slotDuration, autoConfirm: row.autoConfirm === true, timezone: row.timezone || DEFAULT_CONFIG.timezone,
    maxAdvanceDays: row.maxAdvanceDays, enabled: row.enabled !== false,
  };
}

export async function loadSchedules(strapi: Core.Strapi, tenant: string): Promise<ScheduleRow[]> {
  const rows = await strapi.db.query(SCHEDULE_UID as any).findMany({ where: { tenant }, orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }] });
  return rows.map((row: any) => ({ weekday: row.weekday, startTime: row.startTime, endTime: row.endTime, capacity: row.capacity }));
}

export async function saveConfig(strapi: Core.Strapi, tenant: string, body: Record<string, unknown>) {
  const config = validateConfig(body);
  const schedules = validateSchedules(body.schedules);
  const settings = strapi.documents(SETTING_UID as any);
  const existing = await settings.findFirst({ filters: { tenant } });
  if (existing) await settings.update({ documentId: existing.documentId, data: config as any });
  else await settings.create({ data: { ...config, tenant } as any });
  await strapi.db.query(SCHEDULE_UID as any).deleteMany({ where: { tenant } });
  const documents = strapi.documents(SCHEDULE_UID as any);
  for (const row of schedules) await documents.create({ data: { ...row, tenant } as any });
  return { config, schedules };
}

async function activeBookings(strapi: Core.Strapi, tenant: string, from: string, to: string) {
  return strapi.db.query(BOOKING_UID as any).findMany({
    where: { tenant, date: { $gte: from, $lte: to }, status: { $in: ACTIVE } },
    select: ['date', 'startTime', 'endTime', 'status'],
  }) as Promise<{ date: string; startTime: string; endTime: string; status: string }[]>;
}

export function parseRange(query: Record<string, unknown>) {
  const from = String(query.from ?? query.date ?? '');
  const to = String(query.to ?? query.date ?? from);
  if (!isDate(from) || !isDate(to) || to < from) throw new BookingError(400, 'Période invalide (format attendu : AAAA-MM-JJ).');
  if (daysBetween(from, to) >= MAX_RANGE_DAYS) throw new BookingError(400, `La période ne peut pas dépasser ${MAX_RANGE_DAYS} jours.`);
  return { from, to };
}

export async function getAvailability(strapi: Core.Strapi, tenant: string, from: string, to: string) {
  const [config, schedules, bookings] = await Promise.all([
    loadConfig(strapi, tenant), loadSchedules(strapi, tenant), activeBookings(strapi, tenant, from, to),
  ]);
  const now = nowIn(config.timezone);
  const days: Day[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) days.push(buildDay(date, config, schedules, bookings, now));
  return { config: { slotDuration: config.slotDuration, autoConfirm: config.autoConfirm, enabled: config.enabled }, days };
}

const clean = (value: unknown, max: number, label: string, required: boolean) => {
  if (value == null || value === '') {
    if (required) throw new BookingError(400, `Le champ « ${label} » est obligatoire.`);
    return '';
  }
  if (typeof value !== 'string' || value.length > max) throw new BookingError(400, `Le champ « ${label} » est invalide.`);
  const text = value.trim();
  if (required && !text) throw new BookingError(400, `Le champ « ${label} » est obligatoire.`);
  return text;
};

export function parseBookingRequest(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BookingError(400, 'Les informations de réservation sont invalides.');
  const body = value as Record<string, unknown>;
  const lastName = clean(body.lastName, 100, 'Nom', true);
  const firstName = clean(body.firstName, 100, 'Prénom', true);
  const phone = clean(body.phone, 30, 'Téléphone', true);
  const email = clean(body.email, 120, 'E-mail', false);
  const reason = clean(body.reason, 500, 'Motif', false);
  const digits = phone.replace(/\D/g, '').length;
  if (!/^\+?[0-9 ().-]+$/.test(phone) || digits < 6 || digits > 15) throw new BookingError(400, 'Veuillez saisir un numéro de téléphone valide.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BookingError(400, 'Veuillez saisir une adresse e-mail valide.');
  if (!isDate(body.date)) throw new BookingError(400, 'Date invalide.');
  if (!isTime(body.startTime) || body.startTime === '24:00') throw new BookingError(400, 'Heure de début invalide.');
  return { lastName, firstName, phone, email: email || null, reason: reason || null, date: body.date, startTime: body.startTime };
}

const publicBooking = (row: any) => ({
  documentId: row.documentId, lastName: row.lastName, firstName: row.firstName, phone: row.phone, email: row.email,
  reason: row.reason, date: row.date, startTime: row.startTime, endTime: row.endTime, status: row.status,
  editState: row.editState ?? 'initial',
  createdAt: row.createdAt, updatedAt: row.updatedAt,
});
export { publicBooking };

export async function createBooking(strapi: Core.Strapi, tenant: string, input: ReturnType<typeof parseBookingRequest>) {
  return withLock(tenant, async () => {
    const { days, config } = await getAvailability(strapi, tenant, input.date, input.date);
    const slot = days[0].slots.find((entry) => entry.startTime === input.startTime);
    if (!config.enabled) throw new BookingError(409, 'Les réservations sont momentanément fermées.');
    if (!slot || slot.reason === 'closed') throw new BookingError(409, 'Ce créneau est en dehors des horaires de réservation.');
    if (slot.reason === 'past' || slot.reason === 'too_far') throw new BookingError(409, 'Ce créneau n\'est plus disponible à la réservation.');
    if (!slot.available) throw new BookingError(409, 'Ce créneau est complet. Veuillez en choisir un autre.');

    const duplicate = await strapi.db.query(BOOKING_UID as any).count({
      where: { tenant, date: input.date, startTime: slot.startTime, phone: input.phone, status: { $in: ACTIVE } },
    });
    if (duplicate) throw new BookingError(409, 'Une demande existe déjà pour ce créneau avec ce numéro de téléphone.');

    const status: BookingStatus = config.autoConfirm ? 'confirmed' : 'pending';
    const created = await strapi.documents(BOOKING_UID as any).create({
      data: { ...input, endTime: slot.endTime, status, tenant } as any,
    });
    if (status === 'confirmed') {
      // Garde-fou si plusieurs processus Strapi tournent : on recompte après écriture.
      const after = await getAvailability(strapi, tenant, input.date, input.date);
      const current = after.days[0].slots.find((entry) => entry.startTime === slot.startTime);
      if (current && current.booked > current.capacity) {
        await strapi.documents(BOOKING_UID as any).delete({ documentId: created.documentId });
        throw new BookingError(409, 'Ce créneau vient d\'être complété. Veuillez en choisir un autre.');
      }
    }
    return publicBooking(created);
  });
}

const TRANSITIONS: Record<'confirm' | 'reject' | 'cancel', { from: BookingStatus[]; to: BookingStatus }> = {
  confirm: { from: ['pending'], to: 'confirmed' },
  reject: { from: ['pending'], to: 'rejected' },
  cancel: { from: ['pending', 'confirmed'], to: 'cancelled' },
};

export async function transitionBooking(strapi: Core.Strapi, documentId: string, action: keyof typeof TRANSITIONS) {
  const documents = strapi.documents(BOOKING_UID as any);
  const current: any = await documents.findOne({ documentId });
  if (!current) throw new BookingError(404, 'Réservation introuvable.');
  const rule = TRANSITIONS[action];
  if (!(rule.from as string[]).includes(current.status)) {
    throw new BookingError(409, `Cette réservation est déjà « ${current.status} » : action impossible.`);
  }
  return withLock(current.tenant, async () => {
    if (action === 'confirm') {
      const { days } = await getAvailability(strapi, current.tenant, current.date, current.date);
      const config = await loadConfig(strapi, current.tenant);
      const now = nowIn(config.timezone);
      const slot = days[0].slots.find((entry) => toMinutes(entry.startTime) < toMinutes(current.endTime) && toMinutes(entry.endTime) > toMinutes(current.startTime));
      const capacity = slot?.capacity || 1;
      if (slot && slot.booked >= capacity) throw new BookingError(409, 'Ce créneau est déjà complet : impossible de confirmer cette demande.');
      if (current.date < now.date) throw new BookingError(409, 'Ce rendez-vous est passé : impossible de le confirmer.');
    }
    const updated = await documents.update({ documentId, data: { status: rule.to } as any });
    return publicBooking({ ...current, ...updated });
  });
}

export async function updateBooking(strapi: Core.Strapi, documentId: string, input: Record<string, unknown>) {
  const documents = strapi.documents(BOOKING_UID as any);
  const current: any = await documents.findOne({ documentId });
  if (!current) throw new BookingError(404, 'Réservation introuvable.');
  const date = input.date ?? current.date;
  const startTime = input.startTime ?? current.startTime;
  const status = input.status ?? current.status;
  if (!isDate(date)) throw new BookingError(400, 'Date invalide.');
  if (!isTime(startTime) || startTime === '24:00') throw new BookingError(400, 'Heure invalide.');
  if (!isBookingStatus(status)) throw new BookingError(400, 'Statut invalide.');
  return withLock(current.tenant, async () => {
    const { days } = await getAvailability(strapi, current.tenant, date, date);
    const slot = days[0].slots.find((entry) => entry.startTime === startTime);
    const moved = date !== current.date || startTime !== current.startTime;
    let endTime = current.endTime;
    if (moved) {
      if (!slot || slot.reason === 'closed') throw new BookingError(409, 'Ce créneau est en dehors des horaires de réservation.');
      endTime = slot.endTime;
    }
    const wasConfirmed = current.status === 'confirmed';
    if (status === 'confirmed' && (moved || !wasConfirmed)) {
      const target = slot ?? days[0].slots.find((entry) => toMinutes(entry.startTime) < toMinutes(endTime) && toMinutes(entry.endTime) > toMinutes(startTime));
      if (target && target.booked >= (target.capacity || 1)) throw new BookingError(409, 'Ce créneau est déjà complet.');
    }
    const data: Record<string, unknown> = { date, startTime, endTime, status };
    if (moved) data.editState = 'edited';
    const updated = await documents.update({ documentId, data: data as any });
    return publicBooking({ ...current, ...updated });
  });
}

export const isBookingStatus = (value: unknown): value is BookingStatus => BOOKING_STATUSES.includes(value as BookingStatus);

export async function getAdminSlots(strapi: Core.Strapi, tenant: string, from: string, to: string) {
  const availability = await getAvailability(strapi, tenant, from, to);
  const rows: any[] = await strapi.db.query(BOOKING_UID as any).findMany({
    where: { tenant, date: { $gte: from, $lte: to }, status: { $in: ACTIVE } }, orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }],
  });
  const days = availability.days.map((day) => ({
    ...day,
    slots: day.slots.map((slot) => ({
      ...slot,
      bookings: rows.filter((b) => b.date === day.date && toMinutes(b.startTime) < toMinutes(slot.endTime) && toMinutes(b.endTime) > toMinutes(slot.startTime)).map(publicBooking),
    })),
  }));
  return { config: availability.config, days };
}
