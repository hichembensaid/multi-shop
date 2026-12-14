export default {
  routes: [
    {
      method: 'GET',
      path: '/blogs',
      handler: 'api::blog.blog.find',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/blogs/:id',
      handler: 'api::blog.blog.findOne',
      config: { auth: false }
    },
    {
      method: 'POST',
      path: '/blogs',
      handler: 'api::blog.blog.create',
      config: { auth: {} }
    },
    {
      method: 'PUT',
      path: '/blogs/:id',
      handler: 'api::blog.blog.update',
      config: { auth: {} }
    },
    {
      method: 'DELETE',
      path: '/blogs/:id',
      handler: 'api::blog.blog.delete',
      config: { auth: {} }
    }
  ]
};
