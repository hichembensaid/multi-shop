// Valeurs publiques uniquement. En dev, proxy.conf.json relaie /api et /uploads vers Strapi (pas de CORS).
export const environment = {
  production: false,
  apiUrl: '/api',
  mediaUrl: '',
};
