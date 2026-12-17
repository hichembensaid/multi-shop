import type { Core } from '@strapi/strapi';

const ACTIONS = ['find', 'findOne', 'update', 'confirm', 'reject', 'cancel', 'getConfig', 'saveConfig', 'slots'];

// Les routes d'administration des réservations sont réservées aux rôles qui gèrent déjà les commandes.
export async function prepareBookingPermissions(strapi: Core.Strapi) {
  const permissions = strapi.db.query('plugin::users-permissions.permission');
  const managers = await permissions.findMany({
    where: { action: 'api::order.order.find' }, populate: ['role'],
  });
  for (const manager of managers) {
    if (!manager.role || manager.role.type === 'public') continue;
    for (const operation of ACTIONS) {
      const action = `api::booking.booking.${operation}`;
      const role = manager.role.id;
      if (!await permissions.findOne({ where: { action, role } })) {
        await permissions.create({ data: { action, role } });
      }
    }
  }
}
