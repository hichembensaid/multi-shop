import type { Core } from '@strapi/strapi';

export async function prepareMessagePermissions(strapi: Core.Strapi) {
  const permissions = strapi.db.query('plugin::users-permissions.permission');
  // Reuse the existing management boundary, not the general authenticated role.
  const managers = await permissions.findMany({
    where: { action: 'api::order.order.find' }, populate: ['role'],
  });
  for (const manager of managers) {
    if (!manager.role || manager.role.type === 'public') continue;
    for (const operation of ['find', 'findOne', 'markRead']) {
      const action = `api::message.message.${operation}`;
      const role = manager.role.id;
      if (!await permissions.findOne({ where: { action, role } })) {
        await permissions.create({ data: { action, role } });
      }
    }
  }
}
