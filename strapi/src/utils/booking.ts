export class BookingError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const BOOKING_STATUSES = ['pending', 'confirmed', 'rejected', 'cancelled'] as const;
export type BookingStatus = typeof BOOKING_STATUSES[number];
export const SLOT_DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120] as const;
export const MAX_RANGE_DAYS = 62;

export type BookingConfig = {
  slotDuration: number; autoConfirm: boolean; timezone: string; maxAdvanceDays: number; enabled: boolean;
};
export type ScheduleRow = { weekday: number; startTime: string; endTime: string; capacity: number };
export type BookingLike = { date: string; startTime: string; endTime: string; status: string };

export const DEFAULT_CONFIG: BookingConfig = {
  slotDuration: 30, autoConfirm: false, timezone: 'Africa/Tunis', maxAdvanceDays: 90, enabled: true,
};

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isTime = (value: unknown): value is string => typeof value === 'string' && TIME_RE.test(value);
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

// 0 = dimanche ... 6 = samedi (comme Date#getUTCDay)
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function validTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// Date et heure actuelles dans le fuseau de la boutique.
export function nowIn(timezone: string, at = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export type SlotReason = 'closed' | 'past' | 'too_far' | 'full';
export type Slot = {
  startTime: string; endTime: string; capacity: number; booked: number; pending: number;
  available: boolean; reason: SlotReason | null;
};
export type DayStatus = 'available' | 'full' | 'closed' | 'unavailable';
export type Day = { date: string; status: DayStatus; availableSlots: number; slots: Slot[] };

export function validateSchedules(rows: unknown): ScheduleRow[] {
  if (!Array.isArray(rows) || rows.length > 70) throw new BookingError(400, 'Les horaires sont invalides.');
  const result = rows.map((row): ScheduleRow => {
    const { weekday, startTime, endTime, capacity } = (row ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(weekday) || (weekday as number) < 0 || (weekday as number) > 6) {
      throw new BookingError(400, 'Jour de la semaine invalide.');
    }
    if (!isTime(startTime) || !isTime(endTime) || startTime === '24:00' || toMinutes(startTime) >= toMinutes(endTime)) {
      throw new BookingError(400, 'Chaque plage horaire doit avoir une heure de fin postérieure à l\'heure de début.');
    }
    if (!Number.isInteger(capacity) || (capacity as number) < 1 || (capacity as number) > 100) {
      throw new BookingError(400, 'La capacité d\'un créneau doit être comprise entre 1 et 100.');
    }
    return { weekday: weekday as number, startTime, endTime, capacity: capacity as number };
  });
  const sorted = [...result].sort((a, b) => a.weekday - b.weekday || toMinutes(a.startTime) - toMinutes(b.startTime));
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].weekday === sorted[i - 1].weekday && toMinutes(sorted[i].startTime) < toMinutes(sorted[i - 1].endTime)) {
      throw new BookingError(400, 'Les plages horaires d\'un même jour ne doivent pas se chevaucher.');
    }
  }
  return sorted;
}

export function validateConfig(body: Record<string, unknown>): BookingConfig {
  const { slotDuration, autoConfirm, timezone, maxAdvanceDays, enabled } = body;
  if (!Number.isInteger(slotDuration) || (slotDuration as number) < 5 || (slotDuration as number) > 480) {
    throw new BookingError(400, 'La durée d\'un créneau doit être comprise entre 5 et 480 minutes.');
  }
  if (!Number.isInteger(maxAdvanceDays) || (maxAdvanceDays as number) < 1 || (maxAdvanceDays as number) > 365) {
    throw new BookingError(400, 'Le délai maximal de réservation doit être compris entre 1 et 365 jours.');
  }
  if (!validTimezone(timezone)) throw new BookingError(400, 'Fuseau horaire invalide.');
  return {
    slotDuration: slotDuration as number, autoConfirm: autoConfirm === true, timezone,
    maxAdvanceDays: maxAdvanceDays as number, enabled: enabled !== false,
  };
}

export function buildDay(
  date: string, config: BookingConfig, schedules: ScheduleRow[], bookings: BookingLike[], now = nowIn(config.timezone),
): Day {
  if (!config.enabled || !schedules.length) return { date, status: 'closed', availableSlots: 0, slots: [] };
  const rows = schedules.filter((row) => row.weekday === weekdayOf(date));
  // La grille commence à la plus ancienne ouverture de la semaine ; les créneaux hors horaires du jour sont grisés.
  const gridStart = Math.min(...schedules.map((row) => toMinutes(row.startTime)));
  const gridEnd = Math.max(...schedules.map((row) => toMinutes(row.endTime)));
  const dayBookings = bookings.filter((b) => b.date === date);
  const tooFar = daysBetween(now.date, date) > config.maxAdvanceDays;
  const slots: Slot[] = [];
  for (let start = gridStart; start + config.slotDuration <= gridEnd; start += config.slotDuration) {
    const end = start + config.slotDuration;
    const row = rows.find((r) => start >= toMinutes(r.startTime) && end <= toMinutes(r.endTime));
    const overlapping = dayBookings.filter((b) => toMinutes(b.startTime) < end && toMinutes(b.endTime) > start);
    const booked = overlapping.filter((b) => b.status === 'confirmed').length;
    const pending = overlapping.filter((b) => b.status === 'pending').length;
    const capacity = row?.capacity ?? 0;
    const reason: SlotReason | null = !row ? 'closed'
      : date < now.date || (date === now.date && start <= now.minutes) ? 'past'
      : tooFar ? 'too_far'
      : booked >= capacity ? 'full' : null;
    slots.push({
      startTime: toTime(start), endTime: toTime(end), capacity, booked, pending, available: reason === null, reason,
    });
  }
  const availableSlots = slots.filter((slot) => slot.available).length;
  const status: DayStatus = availableSlots > 0 ? 'available'
    : !rows.length ? 'closed'
    : date < now.date || tooFar ? 'unavailable'
    : slots.some((slot) => slot.reason === 'full') ? 'full' : 'unavailable';
  return { date, status, availableSlots, slots };
}
