// Valeurs publiques uniquement : tout ce fichier est visible dans le navigateur. Aucun secret ni token ici.
export const environment = {
  production: true,
  /** Production : l'API Strapi est sur son propre domaine (CORS autorise https://www.lart-du-meuble.tn). */
  apiUrl: 'https://api.lart-du-meuble.tn/api',
  /** Origine des médias (/uploads/...). */
  mediaUrl: 'https://api.lart-du-meuble.tn',
  /** Origines de l'admin autorisées à envoyer un aperçu de page (postMessage). À renseigner avec le domaine de l'admin. */
  adminOrigins: [] as string[],
};
