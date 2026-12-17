'use strict';

// Crée (ou promeut) un utilisateur "admin" : accès à toutes les boutiques depuis l'admin.
// Usage : ADMIN_PASSWORD=... node scripts/create-admin-user.cjs [email] [username]
const path = require('node:path');

const email = process.argv[2] || 'admin@example.com';
const username = process.argv[3] || 'admin';
const password = process.env.ADMIN_PASSWORD || 'Admin#2026!';

async function main() {
  const { createStrapi } = require('@strapi/strapi');
  const app = await createStrapi({ appDir: path.resolve(__dirname, '..'), distDir: path.resolve(__dirname, '..', 'dist') }).load();
  try {
    const users = app.db.query('plugin::users-permissions.user');
    const existing = await users.findOne({ where: { email } });
    if (existing) {
      await users.update({ where: { id: existing.id }, data: { userType: 'admin' } });
      console.log(`Utilisateur ${email} promu admin.`);
      return;
    }
    const role = await app.db.query('plugin::users-permissions.role').findOne({ where: { type: 'authenticated' } });
    await app.plugin('users-permissions').service('user').add({
      username, email, password, provider: 'local', confirmed: true, blocked: false, role: role.id, userType: 'admin',
    });
    console.log(`Admin créé : ${email} / ${password}`);
  } finally {
    await app.destroy();
  }
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
