export default {
  routes: [
    '/storefront/catalog',
    '/storefront/catalog/:parent/:second/:third',
    '/storefront/catalog/:parent/:second',
    '/storefront/catalog/:parent',
  ].map((path) => ({
    method: 'GET',
    path,
    handler: 'api::product.storefront-product.resolve',
    config: { auth: false },
  })),
};
