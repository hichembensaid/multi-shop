export default {
  routes: [
    {
      method: 'GET', path: '/storefront/bookings/availability', handler: 'booking.availability',
      config: { auth: false },
    },
    {
      method: 'POST', path: '/storefront/bookings', handler: 'booking.submit',
      config: { auth: false },
    },
    {
      method: 'GET', path: '/bookings/config', handler: 'booking.getConfig',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/bookings/config', handler: 'booking.saveConfig',
      config: { auth: {} },
    },
    {
      method: 'GET', path: '/bookings/slots', handler: 'booking.slots',
      config: { auth: {} },
    },
    {
      method: 'GET', path: '/bookings', handler: 'booking.find',
      config: { auth: {} },
    },
    {
      method: 'GET', path: '/bookings/:id', handler: 'booking.findOne',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/bookings/:id', handler: 'booking.update',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/bookings/:id/confirm', handler: 'booking.confirm',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/bookings/:id/reject', handler: 'booking.reject',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/bookings/:id/cancel', handler: 'booking.cancel',
      config: { auth: {} },
    },
  ],
};
