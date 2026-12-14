export default {
  routes: [
    {
      method: 'GET', path: '/storefront/messages/challenge', handler: 'message.challenge',
      config: { auth: false },
    },
    {
      method: 'POST', path: '/storefront/messages', handler: 'message.submit',
      config: { auth: false },
    },
    {
      method: 'GET', path: '/messages', handler: 'message.find',
      config: { auth: {} },
    },
    {
      method: 'GET', path: '/messages/:id', handler: 'message.findOne',
      config: { auth: {} },
    },
    {
      method: 'PUT', path: '/messages/:id/read', handler: 'message.markRead',
      config: { auth: {} },
    },
  ],
};
