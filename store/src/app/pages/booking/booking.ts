import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { StrapiClient } from '../../core/api/strapi-client';
import { ApiError } from '../../core/api/api-error';

export interface BookingSlot {
  startTime: string; endTime: string; capacity: number; booked: number; pending: number;
  available: boolean; reason: 'closed' | 'past' | 'too_far' | 'full' | null;
}
export interface BookingDay {
  date: string; status: 'available' | 'full' | 'closed' | 'unavailable'; availableSlots: number; slots: BookingSlot[];
}
interface Availability { config: { slotDuration: number; autoConfirm: boolean; enabled: boolean }; days: BookingDay[] }
interface BookingReceipt { documentId: string; status: 'pending' | 'confirmed'; date: string; startTime: string; endTime: string }
interface CalendarCell { date: string; day: number; disabled: boolean; status: BookingDay['status'] }

const pad = (value: number) => String(value).padStart(2, '0');
const iso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const todayIso = () => {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
};

@Component({
  selector: 'app-booking',
  imports: [ReactiveFormsModule],
  templateUrl: './booking.html',
  host: { class: 'page-information page-booking page-content-wide', style: 'display: block' },
  styles: `
    :host { --bk-accent: #b4541f; --bk-accent-soft: #f6e4d8; --bk-ink: #2a2622; --bk-muted: #7a736b; --bk-line: #e8e1d8; --bk-ok: #2f7d4a; }
    .booking-layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(320px, 1fr); gap: 24px; align-items: start; width: 100%; }
    .booking-layout > .card { min-width: 0; border: 1px solid var(--bk-line); border-radius: 16px; background: #fff; box-shadow: 0 6px 24px rgba(60, 40, 20, .06); }
    .booking-layout .card-body { padding: 24px; }
    .booking-side { position: sticky; top: 16px; }
    .calendar-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
    .calendar-head h2 { margin: 0; text-transform: capitalize; font-size: 1.4rem; font-weight: 700; color: var(--bk-ink); }
    .calendar-head .btn { width: 40px; height: 40px; padding: 0; display: grid; place-items: center; border-radius: 50%; font-size: 1.4rem; line-height: 1; border: 1px solid var(--bk-line); background: #fff; color: var(--bk-ink); }
    .calendar-head .btn:hover:not(:disabled) { background: var(--bk-accent-soft); }
    .calendar-head .btn:disabled { opacity: .35; }
    .calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
    .calendar-weekday { text-align: center; font-weight: 600; font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; color: var(--bk-muted); padding: 4px 0 8px; }
    .calendar-empty { display: block; }
    .calendar-cell { aspect-ratio: 1 / 1; min-height: 0; width: 100%; padding: 8px; border: 1px solid var(--bk-line); border-radius: 12px; background: #fff; color: var(--bk-ink); text-align: left; display: flex; flex-direction: column; justify-content: space-between; font-weight: 600; transition: border-color .15s, background .15s, transform .15s; }
    .calendar-cell small { font-size: .68rem; font-weight: 500; color: var(--bk-ok); line-height: 1.1; }
    .calendar-cell:hover:not(:disabled) { border-color: var(--bk-accent); background: var(--bk-accent-soft); transform: translateY(-1px); }
    .calendar-cell.is-selected { border-color: var(--bk-accent); background: var(--bk-accent); color: #fff; box-shadow: 0 4px 14px rgba(180, 84, 31, .35); }
    .calendar-cell.is-selected small { color: #fff; }
    .calendar-cell:disabled { color: #b3ada5; background: #f5f2ee; border-color: transparent; cursor: not-allowed; font-weight: 400; }
    .calendar-cell:disabled small { color: #b3ada5; }
    .booking-legend { display: flex; flex-wrap: wrap; gap: 16px; list-style: none; padding: 0; margin: 18px 0 0; font-size: .8rem; color: var(--bk-muted); }
    .booking-legend li { display: flex; align-items: center; gap: 6px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
    .dot-ok { background: var(--bk-ok); } .dot-full { background: #d9a441; } .dot-off { background: #cfc8bf; }
    .booking-placeholder { text-align: center; padding: 32px 8px; color: var(--bk-muted); }
    .booking-placeholder span { display: block; font-size: 2.4rem; margin-bottom: 10px; }
    .booking-date { text-transform: capitalize; font-size: 1.15rem; font-weight: 700; margin: 0 0 16px; color: var(--bk-ink); }
    .slot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
    .slot-button { padding: 10px 6px; border: 1px solid var(--bk-accent); border-radius: 10px; color: var(--bk-accent); background: #fff; font-weight: 600; font-size: .92rem; transition: background .15s; }
    .slot-button:hover:not(:disabled) { background: var(--bk-accent-soft); }
    .slot-button.is-selected { color: #fff; background: var(--bk-accent); }
    .slot-button:disabled { color: #b3ada5; border-color: transparent; background: #f5f2ee; cursor: not-allowed; text-decoration: line-through; }
    .booking-hint { font-size: .8rem; color: var(--bk-muted); margin: 12px 0 0; }
    .booking-form { margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--bk-line); }
    .booking-chosen { background: var(--bk-accent-soft); border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .booking-form label { font-size: .85rem; font-weight: 600; margin-bottom: 4px; display: block; }
    .booking-form .form-control { width: 100%; border-radius: 10px; }
    @media (max-width: 960px) {
      .booking-layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
      .booking-side { position: static; }
    }
    @media (max-width: 560px) {
      .booking-layout .card-body { padding: 14px; }
      .calendar-grid { gap: 4px; }
      .calendar-cell { padding: 4px; border-radius: 8px; font-size: .85rem; }
      .calendar-cell small { display: none; }
      .calendar-head h2 { font-size: 1.15rem; }
      .form-row { grid-template-columns: 1fr; gap: 0; }
      .slot-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    }
    .booking-receipt { padding: 18px; border-radius: 10px; }
    .booking-receipt.is-confirmed { background: #e4f1e4; color: #1f4d2c; }
    .booking-receipt.is-pending { background: #f7eed6; color: #765616; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Booking {
  private readonly api = inject(StrapiClient);
  private readonly today = todayIso();
  protected readonly weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  private readonly initial = new Date();
  protected readonly year = signal(this.initial.getFullYear());
  protected readonly month = signal(this.initial.getMonth());
  protected readonly days = signal<Map<string, BookingDay>>(new Map());
  protected readonly enabled = signal(true);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly selectedDate = signal<string | null>(null);
  protected readonly selectedSlot = signal<BookingSlot | null>(null);
  protected readonly sending = signal(false);
  protected readonly notice = signal('');
  protected readonly receipt = signal<BookingReceipt | null>(null);

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(this.year(), this.month(), 1)));
  protected readonly canGoBack = computed(() => iso(this.year(), this.month(), 1) > `${this.today.slice(0, 8)}01`);
  protected readonly cells = computed<(CalendarCell | null)[]>(() => {
    const year = this.year();
    const month = this.month();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    const cells: (CalendarCell | null)[] = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= count; day++) {
      const date = iso(year, month, day);
      const status = this.days().get(date)?.status ?? (date < this.today ? 'unavailable' : 'closed');
      cells.push({ date, day, status, disabled: status !== 'available' });
    }
    return cells;
  });
  protected readonly slots = computed(() => {
    const date = this.selectedDate();
    return date ? this.days().get(date)?.slots ?? [] : [];
  });
  protected readonly selectedLabel = computed(() => this.dateLabel(this.selectedDate()));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    lastName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    firstName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    phone: ['', [Validators.required, Validators.pattern(/^\+?[0-9 ().-]{6,30}$/)]],
    email: ['', [Validators.email, Validators.maxLength(120)]],
    reason: ['', [Validators.maxLength(500)]],
    website: [''],
  });

  constructor() {
    void this.load();
  }

  protected dateLabel(date: string | null): string {
    return date ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(new Date(`${date}T00:00:00`)) : '';
  }

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected async load(): Promise<void> {
    const year = this.year();
    const month = this.month();
    const last = new Date(year, month + 1, 0).getDate();
    this.loading.set(true);
    this.loadError.set('');
    try {
      const data = await firstValueFrom(this.api.one<Availability>('storefront/bookings/availability', {
        extra: { from: iso(year, month, 1), to: iso(year, month, last) },
      }));
      if (year !== this.year() || month !== this.month()) return;
      this.enabled.set(data.config.enabled);
      this.days.set(new Map(data.days.map((day) => [day.date, day])));
      const slot = this.selectedSlot();
      if (slot && !this.slots().some((entry) => entry.startTime === slot.startTime && entry.available)) this.selectedSlot.set(null);
    } catch (error) {
      this.loadError.set(error instanceof ApiError ? error.message : 'Les disponibilités sont indisponibles.');
    } finally {
      this.loading.set(false);
    }
  }

  protected shift(delta: number): void {
    const date = new Date(this.year(), this.month() + delta, 1);
    this.year.set(date.getFullYear());
    this.month.set(date.getMonth());
    this.selectedDate.set(null);
    this.selectedSlot.set(null);
    this.days.set(new Map());
    void this.load();
  }

  protected pick(cell: CalendarCell): void {
    if (cell.disabled) return;
    this.selectedDate.set(cell.date);
    this.selectedSlot.set(null);
    this.receipt.set(null);
    this.notice.set('');
  }

  protected chooseSlot(slot: BookingSlot): void {
    if (!slot.available) return;
    this.selectedSlot.set(slot);
    this.notice.set('');
  }

  protected slotLabel(slot: BookingSlot): string {
    return slot.reason === 'full' ? 'Complet' : slot.reason === 'closed' ? 'Fermé' : slot.reason ? 'Indisponible' : 'Disponible';
  }

  protected async submit(): Promise<void> {
    const date = this.selectedDate();
    const slot = this.selectedSlot();
    if (this.sending() || !date || !slot) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notice.set('Veuillez corriger les champs signalés.');
      return;
    }
    const values = this.form.getRawValue();
    this.sending.set(true);
    this.notice.set('');
    try {
      const receipt = await firstValueFrom(this.api.post<BookingReceipt>('storefront/bookings', {
        lastName: values.lastName.trim(), firstName: values.firstName.trim(), phone: values.phone.trim(),
        email: values.email.trim(), reason: values.reason.trim(), website: values.website,
        date, startTime: slot.startTime,
      }));
      this.receipt.set(receipt);
      this.form.reset();
      this.selectedSlot.set(null);
      await this.load();
      setTimeout(() => document.querySelector('.booking-receipt')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.notice.set(error.message);
      // Un créneau devenu complet doit apparaître grisé immédiatement.
      if (error.status === 409) {
        this.selectedSlot.set(null);
        await this.load();
      }
    } finally {
      this.sending.set(false);
    }
  }
}
