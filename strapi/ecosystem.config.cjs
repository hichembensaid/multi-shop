module.exports = {
  apps: [
    {
      name: 'strapi',
      script: 'node_modules/@strapi/strapi/bin/strapi.js',
      args: 'start',
      cwd: __dirname,
      instances: 1,          // garder UN seul processus (compteurs anti-spam locaux)
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '1G',
      env: { NODE_ENV: 'production' },
    },
  ],
};
