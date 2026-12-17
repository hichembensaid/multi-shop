import { factories } from '@strapi/strapi';
import { BookingError } from '../../../utils/booking';
import {
  createBooking, getAdminSlots, getAvailability, loadConfig, loadSchedules, parseBookingRequest, parseRange,
  saveConfig, tenantOf,   transitionBooking, updateBooking,
} from '../../../utils/booking-store';
import { ContactRateLimiter, contactClientIp } from '../../../utils/contact-protection';

const submissions = new ContactRateLimiter(10, 300, 10 * 60 * 1000);

function fail(ctx: any, error: unknown) {
  if (!(error instanceof BookingError)) throw error;
  ctx.status = error.status;
  const name = error.status === 400 ? 'ValidationError' : error.status === 404 ? 'NotFoundError' : error.status === 403 ? 'ForbiddenError' : 'ConflictError';
  return { error: { status: error.status, name, message: error.message } };
}

export default factories.createCoreController('api::booking.booking', ({ strapi }) => {
  const guarded = (handler: (ctx: any) => Promise<unknown>) => async (ctx: any) => {
    try {
      return await handler(ctx);
    } catch (error) {
      return fail(ctx, error);
    }
  };
  const transition = (action: 'confirm' | 'reject' | 'cancel') => guarded(async (ctx) => ({
    data: await transitionBooking(strapi, ctx.params.id, action),
  }));

  return {
    availability: guarded(async (ctx) => {
      const { from, to } = parseRange(ctx.query);
      ctx.set('Cache-Control', 'no-store');
      return { data: await getAvailability(strapi, await tenantOf(strapi, ctx), from, to) };
    }),

    submit: guarded(async (ctx) => {
      const body = ctx.request.body;
      if (body?.website) throw new BookingError(400, 'La vérification anti-robot est invalide.');
      const retryAfter = submissions.take(contactClientIp(ctx));
      if (retryAfter) {
        ctx.set('Retry-After', String(retryAfter));
        ctx.status = 429;
        return { error: { status: 429, name: 'TooManyRequestsError', message: 'Trop de demandes. Réessayez dans quelques minutes.' } };
      }
      const input = parseBookingRequest(body);
      const booking = await createBooking(strapi, await tenantOf(strapi, ctx), input);
      ctx.status = 201;
      // La réponse publique ne renvoie que ce qui est nécessaire au récapitulatif.
      return {
        data: {
          documentId: booking.documentId, status: booking.status, date: booking.date,
          startTime: booking.startTime, endTime: booking.endTime,
        },
      };
    }),

    async find(ctx) {
      if (!ctx.query.sort) ctx.query.sort = ['date:desc', 'startTime:desc'];
      return super.find(ctx);
    },

    update: guarded(async (ctx) => {
      const body = ctx.request.body?.data ?? ctx.request.body;
      if (!body || typeof body !== 'object') throw new BookingError(400, 'Données invalides.');
      return { data: await updateBooking(strapi, ctx.params.id, body) };
    }),

    confirm: transition('confirm'),
    reject: transition('reject'),
    cancel: transition('cancel'),

    getConfig: guarded(async (ctx) => {
      const tenant = await tenantOf(strapi, ctx);
      return { data: { ...(await loadConfig(strapi, tenant)), schedules: await loadSchedules(strapi, tenant) } };
    }),

    saveConfig: guarded(async (ctx) => {
      const body = ctx.request.body?.data ?? ctx.request.body;
      if (!body || typeof body !== 'object') throw new BookingError(400, 'Configuration invalide.');
      const { config, schedules } = await saveConfig(strapi, await tenantOf(strapi, ctx), body);
      return { data: { ...config, schedules } };
    }),

    slots: guarded(async (ctx) => {
      const { from, to } = parseRange(ctx.query);
      return { data: await getAdminSlots(strapi, await tenantOf(strapi, ctx), from, to) };
    }),
  };
});
