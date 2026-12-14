export default {
  routes: [
    { method: 'GET', path: '/seo/robots.txt', handler: 'api::seo.seo.robots', config: { auth: false } },
    { method: 'GET', path: '/seo/llms.txt', handler: 'api::seo.seo.llms', config: { auth: false } },
    { method: 'GET', path: '/seo/sitemap.xml', handler: 'api::seo.seo.sitemap', config: { auth: false } },
    // Prévisualisation (admin) : renvoie la liste des URLs du sitemap.
    { method: 'GET', path: '/seo/sitemap-urls', handler: 'api::seo.seo.urls', config: { auth: {} } },
  ],
};

