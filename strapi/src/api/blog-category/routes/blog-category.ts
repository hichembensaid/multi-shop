export default {
  routes: [
    {
      method: 'GET',
      path: '/blog-categories',
      handler: 'api::blog-category.blog-category.find',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/blog-categories/:id',
      handler: 'api::blog-category.blog-category.findOne',
      config: { auth: false }
    },
    {
      method: 'POST',
      path: '/blog-categories',
      handler: 'api::blog-category.blog-category.create',
      config: { auth: {} }
    },
    {
      method: 'PUT',
      path: '/blog-categories/:id',
      handler: 'api::blog-category.blog-category.update',
      config: { auth: {} }
    },
    {
      method: 'DELETE',
      path: '/blog-categories/:id',
      handler: 'api::blog-category.blog-category.delete',
      config: { auth: {} }
    }
  ]
};
