export default {
  routes: [
    {
      method: 'GET',
      path: '/products',
      handler: 'api::product.product.find',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/products/:id',
      handler: 'api::product.product.findOne',
      config: { auth: false }
    },
    {
      method: 'POST',
      path: '/products',
      handler: 'api::product.product.create',
      config: { auth: {} }
    },
    {
      method: 'POST',
      path: '/products/:id/duplicate',
      handler: 'api::product.product.duplicate',
      config: { auth: {} }
    },
    {
      method: 'PUT',
      path: '/products/:id',
      handler: 'api::product.product.update',
      config: { auth: {} }
    },
    {
      method: 'DELETE',
      path: '/products/:id',
      handler: 'api::product.product.delete',
      config: { auth: {} }
    }
  ]
};