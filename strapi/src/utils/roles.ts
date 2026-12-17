import type { Core } from '@strapi/strapi';

const ROLE_UID = 'plugin::users-permissions.role';
const PERMISSION_UID = 'plugin::users-permissions.permission';
const USER_UID = 'plugin::users-permissions.user';

const ROLES = {
  admin: { name: 'Admin', description: 'Administrateur : tous les droits sur l\'API.' },
  shop: { name: 'Shop', description: 'Boutique : accès limité aux données de sa boutique.' },
} as const;

// Actions interdites au rôle boutique : tables shop et user, rôles et permissions.
const isRestricted = (action: string) =>
  action.startsWith('api::shop.shop.')
  || (action.startsWith('plugin::users-permissions.user.') && action !== 'plugin::users-permissions.user.me')
  || action.startsWith('plugin::users-permissions.role.')
  || action.startsWith('plugin::users-permissions.permissions.');

async function ensureRole(strapi: Core.Strapi, type: keyof typeof ROLES) {
  const roles = strapi.db.query(ROLE_UID);
  const existing = await roles.findOne({ where: { type } });
  if (existing) return existing;
  return roles.create({ data: { ...ROLES[type], type } });
}

async function syncPermissions(strapi: Core.Strapi, roleId: number, actions: Set<string>) {
  const permissions = strapi.db.query(PERMISSION_UID);
  const current = await permissions.findMany({ where: { role: roleId } });
  const have = new Set<string>(current.map((p: any) => p.action));
  for (const action of actions) {
    if (!have.has(action)) await permissions.create({ data: { action, role: roleId } });
  }
  for (const p of current as any[]) {
    if (!actions.has(p.action)) await permissions.delete({ where: { id: p.id } });
  }
}

// Crée les rôles « admin » et « shop », aligne leurs permissions sur le rôle « authenticated »
// (la boutique sans accès aux tables shop/user, l'admin avec tout) et affecte chaque utilisateur selon son userType.
export async function prepareRoles(strapi: Core.Strapi) {
  const roles = strapi.db.query(ROLE_UID);
  const authenticated = await roles.findOne({ where: { type: 'authenticated' } });
  if (!authenticated) return;
  const base = await strapi.db.query(PERMISSION_UID).findMany({ where: { role: authenticated.id } });
  const baseActions = base.map((p: any) => p.action as string);

  const adminRole = await ensureRole(strapi, 'admin');
  const shopRole = await ensureRole(strapi, 'shop');

  const adminActions = new Set(baseActions);
  for (const action of ['find', 'findOne', 'create', 'update', 'delete']) {
    adminActions.add(`api::shop.shop.${action}`);
  }
  for (const action of ['find', 'findOne', 'count', 'create', 'update', 'destroy', 'me']) {
    adminActions.add(`plugin::users-permissions.user.${action}`);
  }
  await syncPermissions(strapi, adminRole.id, adminActions);
  await syncPermissions(strapi, shopRole.id, new Set(baseActions.filter((a) => !isRestricted(a))));

  const users = strapi.db.query(USER_UID);
  for (const [userType, role] of [['admin', adminRole], ['shop', shopRole]] as const) {
    const rows = await users.findMany({ where: { userType }, populate: { role: true } });
    for (const row of rows as any[]) {
      if (row.role?.id !== role.id) await users.update({ where: { id: row.id }, data: { role: role.id } });
    }
  }
}

export async function roleIdFor(strapi: Core.Strapi, userType: 'admin' | 'shop'): Promise<number | undefined> {
  return (await strapi.db.query(ROLE_UID).findOne({ where: { type: userType } }))?.id;
}
