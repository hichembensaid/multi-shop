const route = (method: 'GET' | 'POST' | 'PUT', path: string, handler: string) => ({
  method, path, handler: `api::shop.shop.${handler}`, config: { auth: false },
});

// Authentification gérée dans le contrôleur (requireAdmin) : réservé aux utilisateurs de type "admin".
export default {
  routes: [
    route('GET', '/manage/shops', 'manageList'),
    route('POST', '/manage/shops', 'manageCreateShop'),
    route('PUT', '/manage/shops/:id', 'manageUpdateShop'),
    route('POST', '/manage/shops/:id/delete', 'manageDeleteShop'),
    route('GET', '/manage/shops/:id/site-export', 'manageSiteExport'),
    route('POST', '/manage/shops/:id/site-import', 'manageSiteImport'),
    route('GET', '/manage/shops/:id/site-backups', 'manageSiteBackups'),
    route('POST', '/manage/shops/:id/site-restore', 'manageSiteRestore'),
    route('GET', '/manage/users', 'manageListUsers'),
    route('POST', '/manage/users', 'manageCreateUser'),
    route('PUT', '/manage/users/:id', 'manageUpdateUser'),
  ],
};
