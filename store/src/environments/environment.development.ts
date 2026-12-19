// Valeurs publiques uniquement. En dev, proxy.conf.json relaie /api et /uploads vers Strapi (pas de CORS).
export const environment = {
  production: false,
  apiUrl: '/api',
  mediaUrl: '',
  /** Origines de l'admin autorisées à envoyer un aperçu de page (postMessage). */
  adminOrigins: ['http://localhost:5173'],
};
