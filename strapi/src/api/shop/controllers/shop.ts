import { factories, type Core } from '@strapi/strapi';
import { requestUserId } from '../../../utils/shop-context';
import { roleIdFor } from '../../../utils/roles';

const USER_UID = 'plugin::users-permissions.user';
const SHOP_UID = 'api::shop.shop';
const SHOP_STATUSES = ['pending', 'active', 'suspended', 'archived'];
const PLANS = ['free', 'standard', 'premium'];
const USER_TYPES = ['admin', 'shop'];

const shopView = (s: any) => ({
  id: s.id, name: s.name, slug: s.slug, tenant: s.tenant, domain: s.domain ?? null, subdomain: s.subdomain ?? null,
  shopStatus: s.shopStatus, plan: s.plan, isDefault: Boolean(s.isDefault), createdAt: s.createdAt,
  owner: s.owner ? { id: s.owner.id, username: s.owner.username, email: s.owner.email } : null,
});

const userView = (u: any) => ({
  id: u.id, username: u.username, email: u.email, userType: u.userType, blocked: Boolean(u.blocked),
  confirmed: Boolean(u.confirmed), createdAt: u.createdAt,
  shop: u.shop ? { id: u.shop.id, name: u.shop.name, slug: u.shop.slug } : null,
});

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : undefined);
const optionalText = (value: unknown) => (typeof value === 'string' ? value.trim() || null : undefined);
const defined = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));

export default factories.createCoreController('api::shop.shop', ({ strapi }: { strapi: Core.Strapi }) => {
  // Retourne l'utilisateur admin de la requête, ou répond 401/403 et retourne null.
  async function requireAdmin(ctx: any) {
    const userId = await requestUserId(strapi, ctx);
    const user = userId ? await strapi.db.query(USER_UID).findOne({ where: { id: userId } }) : null;
    if (!user) { ctx.unauthorized('Authentification requise.'); return null; }
    if (user.userType !== 'admin' || user.blocked) { ctx.forbidden('Réservé aux administrateurs.'); return null; }
    return user;
  }

  return {
    // Liste des boutiques (sélecteur et gestion de l'admin, réservé aux utilisateurs admin).
    async manageList(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shops = await strapi.db.query(SHOP_UID).findMany({ orderBy: { name: 'asc' }, populate: { owner: true } });
      ctx.body = { data: shops.map(shopView) };
    },

    async manageCreateShop(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const body = ctx.request.body?.data ?? {};
      const name = text(body.name);
      const tenant = text(body.tenant)?.toLowerCase();
      if (!name || name.length < 2) return ctx.badRequest('Le nom de la boutique est obligatoire.');
      if (!tenant || !/^[a-z0-9][a-z0-9-]{1,59}$/.test(tenant)) return ctx.badRequest('Identifiant (tenant) invalide : 2 à 60 caractères a-z, 0-9, tiret.');
      const slug = (text(body.slug) || name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!slug) return ctx.badRequest('Slug invalide.');
      const shopStatus = body.shopStatus ?? 'pending';
      const plan = body.plan ?? 'free';
      if (!SHOP_STATUSES.includes(shopStatus) || !PLANS.includes(plan)) return ctx.badRequest('Statut ou plan invalide.');
      const shops = strapi.db.query(SHOP_UID);
      if (await shops.findOne({ where: { $or: [{ slug }, { tenant }] } })) {
        return ctx.badRequest('Une boutique avec ce slug ou cet identifiant existe déjà.');
      }
      const created = await shops.create({
        data: {
          name, slug, tenant, shopStatus, plan,
          domain: optionalText(body.domain) ?? null, subdomain: optionalText(body.subdomain) ?? null,
          owner: body.ownerId ? Number(body.ownerId) : null,
        },
        populate: { owner: true },
      });
      ctx.body = { data: shopView(created) };
    },

    async manageUpdateShop(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const id = Number(ctx.params.id);
      const shops = strapi.db.query(SHOP_UID);
      const current = await shops.findOne({ where: { id } });
      if (!current) return ctx.notFound('Boutique introuvable.');
      const body = ctx.request.body?.data ?? {};
      if (body.shopStatus !== undefined && !SHOP_STATUSES.includes(body.shopStatus)) return ctx.badRequest('Statut invalide.');
      if (body.plan !== undefined && !PLANS.includes(body.plan)) return ctx.badRequest('Plan invalide.');
      if (current.isDefault && body.shopStatus && body.shopStatus !== 'active') {
        return ctx.badRequest('La boutique par défaut doit rester active.');
      }
      const name = text(body.name);
      if (name !== undefined && name.length < 2) return ctx.badRequest('Le nom de la boutique est trop court.');
      const data = defined({
        name, shopStatus: body.shopStatus, plan: body.plan,
        domain: optionalText(body.domain), subdomain: optionalText(body.subdomain),
        owner: body.ownerId === undefined ? undefined : body.ownerId ? Number(body.ownerId) : null,
      });
      const updated = await shops.update({ where: { id }, data, populate: { owner: true } });
      ctx.body = { data: shopView(updated) };
    },

    async manageListUsers(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const users = await strapi.db.query(USER_UID).findMany({ orderBy: { id: 'asc' }, populate: { shop: true } });
      ctx.body = { data: users.map(userView) };
    },

    async manageCreateUser(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const body = ctx.request.body?.data ?? {};
      const username = text(body.username);
      const email = text(body.email)?.toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const userType = body.userType ?? 'shop';
      if (!username || username.length < 3) return ctx.badRequest('Nom d’utilisateur : 3 caractères minimum.');
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) return ctx.badRequest('Adresse e-mail invalide.');
      if (password.length < 6) return ctx.badRequest('Mot de passe : 6 caractères minimum.');
      if (!USER_TYPES.includes(userType)) return ctx.badRequest('Type d’utilisateur invalide.');
      const users = strapi.db.query(USER_UID);
      if (await users.findOne({ where: { $or: [{ username }, { email }] } })) {
        return ctx.badRequest('Nom d’utilisateur ou e-mail déjà utilisé.');
      }
      const created = await strapi.plugin('users-permissions').service('user').add({
        username, email, password, userType, provider: 'local', confirmed: true, blocked: false,
        role: await roleIdFor(strapi, userType),
      });
      if (body.shopId && userType === 'shop') {
        await strapi.db.query(SHOP_UID).update({ where: { id: Number(body.shopId) }, data: { owner: created.id } });
      }
      const full = await users.findOne({ where: { id: created.id }, populate: { shop: true } });
      ctx.body = { data: userView(full) };
    },

    async manageUpdateUser(ctx) {
      const admin = await requireAdmin(ctx);
      if (!admin) return;
      const id = Number(ctx.params.id);
      const users = strapi.db.query(USER_UID);
      const current = await users.findOne({ where: { id } });
      if (!current) return ctx.notFound('Utilisateur introuvable.');
      const body = ctx.request.body?.data ?? {};
      if (body.userType !== undefined && !USER_TYPES.includes(body.userType)) return ctx.badRequest('Type invalide.');
      if (id === admin.id && (body.blocked === true || (body.userType && body.userType !== 'admin'))) {
        return ctx.badRequest('Vous ne pouvez pas bloquer ou rétrograder votre propre compte.');
      }
      const username = text(body.username);
      const email = text(body.email)?.toLowerCase();
      if (username !== undefined && username.length < 3) return ctx.badRequest('Nom d’utilisateur : 3 caractères minimum.');
      if (email !== undefined && !/^\S+@\S+\.\S+$/.test(email)) return ctx.badRequest('Adresse e-mail invalide.');
      if (body.password && (typeof body.password !== 'string' ||       body.password.length < 6)) {
              return ctx.badRequest('Mot de passe : 6 caractères minimum.');
      }
      if (username || email) {
        const clash = await users.findOne({
          where: { id: { $ne: id }, $or: [...(username ? [{ username }] : []), ...(email ? [{ email }] : [])] },
        });
        if (clash) return ctx.badRequest('Nom d’utilisateur ou e-mail déjà utilisé.');
      }
      const data = defined({
        username, email, userType: body.userType,
        blocked: typeof body.blocked === 'boolean' ? body.blocked : undefined,
        password: body.password || undefined,
        role: body.userType ? await roleIdFor(strapi, body.userType) : undefined,
      });
      if (Object.keys(data).length) await strapi.plugin('users-permissions').service('user').edit(id, data);
      if (body.userType === 'admin') {
        await strapi.db.query(SHOP_UID).update({ where: { owner: id }, data: { owner: null } });
      }
      const full = await users.findOne({ where: { id }, populate: { shop: true } });
      ctx.body = { data: userView(full) };
    },
  };
});
