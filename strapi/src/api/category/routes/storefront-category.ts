export default {
  routes: [
    {
      method: 'GET',
      path: '/storefront/categories',
      handler: 'api::category.category.navigation',
      config: { auth: false },
    },
  ],
};
