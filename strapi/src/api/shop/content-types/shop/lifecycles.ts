import { errors } from '@strapi/utils';

type OwnerInput = unknown;

function ownerId(owner: OwnerInput): number | string | null | undefined {
  if (owner === undefined) return undefined;
  if (owner === null) return null;
  if (typeof owner === 'number' || typeof owner === 'string') return owner;
  const value = owner as { id?: number | string; documentId?: string; connect?: unknown[]; set?: unknown[] };
  if (value.id !== undefined) return value.id;
  const list = (value.connect ?? value.set) as Array<number | string | { id?: number | string }> | undefined;
  if (Array.isArray(list)) {
    if (!list.length) return null;
    const first = list[0];
    return typeof first === 'object' ? first.id : first;
  }
  return undefined;
}

// Seul un utilisateur de type "shop" peut être propriétaire d'une boutique.
async function assertShopUser(data: { owner?: OwnerInput } | undefined) {
  const id = ownerId(data?.owner);
  if (id === undefined || id === null) return;
  const user = await strapi.db.query('plugin::users-permissions.user').findOne({ where: { id } });
  if (!user) throw new errors.ValidationError('Utilisateur propriétaire introuvable.');
  if (user.userType !== 'shop') {
    throw new errors.ValidationError('Le propriétaire d\'une boutique doit être un utilisateur de type "shop".');
  }
}

export default {
  async beforeCreate(event: { params: { data?: { owner?: OwnerInput } } }) {
    await assertShopUser(event.params.data);
  },
  async beforeUpdate(event: { params: { data?: { owner?: OwnerInput } } }) {
    await assertShopUser(event.params.data);
  },
};
