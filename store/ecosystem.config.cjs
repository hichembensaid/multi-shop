// pm2 : pm2 start ecosystem.config.cjs --env production
module.exports = {
  apps: [
    {
      name: 'store-ssr',
      script: 'dist/store/server/server.mjs',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 4000,
        // Adresse interne de Strapi (appels /api et /uploads faits par le serveur SSR).
        API_ORIGIN: 'http://localhost:1337',
        // Domaines autorisés (anti-SSRF), séparés par des virgules. À adapter.
        SSR_ALLOWED_HOSTS: 'www.lart-du-meuble.tn,lart-du-meuble.tn',
        // URL publique (https, sans slash final) utilisée pour canonical, og:url et JSON-LD.
        SITE_URL: 'https://www.lart-du-meuble.tn',
      },
    },
  ],
};

