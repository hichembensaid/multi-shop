export default {
  routes: [
    {
      method: 'POST',
      path: '/storefront/orders',
      handler: 'api::order.order.checkout',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/orders',
      handler: 'api::order.order.find',
      config: { auth: {} }
    },
    {
      method: 'GET',
      path: '/orders/:id',
      handler: 'api::order.order.findOne',
      config: { auth: {} }
    },
    {
      method: 'POST',
      path: '/orders',
      handler: 'api::order.order.create',
      config: { auth: {} }
    },
    {
      method: 'PUT',
      path: '/orders/:id',
      handler: 'api::order.order.update',
      config: { auth: {} }
    },
    {
      method: 'DELETE',
      path: '/orders/:id',
      handler: 'api::order.order.delete',
      config: { auth: {} }
    }
  ]
};