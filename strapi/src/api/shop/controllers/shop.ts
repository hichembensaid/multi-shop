import { factories, type Core } from '@strapi/strapi';
import { requestUserId } from '../../../utils/shop-context';
import { roleIdFor } from '../../../utils/roles';
import { provisionShop } from '../../../utils/provision-shop';
import { deleteShop, type ShopDeletion } from '../../../utils/delete-shop';
import { createSiteFolder, removeSiteFolder } from '../../../utils/site-folder';
import { seedDemoShop } from '../../../utils/seed-demo';
import { applyBundle, BundleError, exportSiteBundle, parseBundle } from '../../../utils/site-bundle';
import { BackupError, listBackups, restoreBackup } from '../../../utils/site-backup';
import { readFileSync, rmSync } from 'node:fs';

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

  // Réglages et pages par défaut, créés hors contexte de requête : le middleware de tenant forcerait sinon
  // la boutique de l'en-tête x-shop-slug. Un échec est journalisé sans annuler la création de la boutique.
  async function initializeShop(tenant: string) {
    try {
      const shop = (await strapi.documents(SHOP_UID).findFirst({ filters: { tenant } })) as any;
      if (shop) await strapi.requestContext.run(undefined as any, () => provisionShop(strapi, shop));
      if (shop) {
        try {
          await strapi.requestContext.run(undefined as any, () => seedDemoShop(strapi, shop));
        } catch (error) {
          strapi.log.error(`Données fictives de la boutique ${tenant} non créées.`, error);
        }
      }
    } catch (error) {
      strapi.log.error(`Initialisation de la boutique ${tenant} (réglages, pages) échouée.`, error);
    }
  }

  // Compteurs par boutique (documents distincts, brouillon/publié confondus) et fichiers téléversés dans /uploads/<slug|tenant>/.
  async function countDocuments(uid: string, tenant: string) {
    const rows = await strapi.db.query(uid as any).findMany({ where: { tenant }, select: ['documentId'] });
    return new Set(rows.map((row: any) => row.documentId)).size;
  }

  async function shopStats(shop: any) {
    const tenant = shop.tenant as string | null;
    const names = [...new Set([shop.slug, tenant])].filter(Boolean) as string[];
    const [products, categories, orders, pages, blogs, messages, bookings] = tenant
      ? await Promise.all(['api::product.product', 'api::category.category', 'api::order.order', 'api::page.page',
        'api::blog.blog', 'api::message.message', 'api::booking.booking'].map((uid) => countDocuments(uid, tenant)))
      : [0, 0, 0, 0, 0, 0, 0];
    const files = names.length
      ? await strapi.db.query('plugin::upload.file').findMany({
        where: { $or: names.map((name) => ({ url: { $startsWith: `/uploads/${name}/` } })) }, select: ['size'],
      })
      : [];
    const filesSizeKb = files.reduce((total: number, file: any) => total + (Number(file.size) || 0), 0);
    return { products, categories, orders, pages, blogs, messages, bookings, files: files.length, filesSizeKb: Math.round(filesSizeKb) };
  }

  return {
    async manageList(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shops = await strapi.db.query(SHOP_UID).findMany({ orderBy: { name: 'asc' }, populate: { owner: true } });
      const data = await Promise.all(shops.map(async (shop: any) => ({ ...shopView(shop), stats: await shopStats(shop) })));
      ctx.body = { data };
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
      let ownerId: number | null = body.ownerId ? Number(body.ownerId) : null;
      const newOwner = body.newOwner;
      if (newOwner && !ownerId) {
        const username = text(newOwner.username);
        const email = text(newOwner.email)?.toLowerCase();
        const password = typeof newOwner.password === 'string' ? newOwner.password : '';
        if (!username || username.length < 3) return ctx.badRequest('Nom d’utilisateur : 3 caractères minimum.');
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) return ctx.badRequest('Adresse e-mail invalide.');
        if (password.length < 6) return ctx.badRequest('Mot de passe : 6 caractères minimum.');
        if (await strapi.db.query(USER_UID).findOne({ where: { $or: [{ username }, { email }] } })) {
          return ctx.badRequest('Nom d’utilisateur ou e-mail déjà utilisé.');
        }
        const user = await strapi.plugin('users-permissions').service('user').add({
          username, email, password, userType: 'shop', provider: 'local', confirmed: true, blocked: false,
          role: await roleIdFor(strapi, 'shop'),
        });
        ownerId = user.id;
      }
      const created = await shops.create({
        data: {
          name, slug, tenant, shopStatus, plan,
          domain: optionalText(body.domain) ?? null, subdomain: optionalText(body.subdomain) ?? null,
          owner: ownerId,
        },
        populate: { owner: true },
      });
      await initializeShop(tenant);
      createSiteFolder(strapi, created);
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
      const hasSettings = await strapi.db.query('api::setting.setting').count({ where: { shop: id } });
      if (!hasSettings) await initializeShop(updated.tenant);
      ctx.body = { data: shopView(updated) };
    },

    // Suppression définitive : contenus, réglages, fichiers. Exige l'identifiant (tenant) de la boutique en confirmation.
    async manageDeleteShop(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const id = Number(ctx.params.id);
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { id }, populate: { owner: true } });
      if (!shop) return ctx.notFound('Boutique introuvable.');
      if (shop.isDefault) return ctx.badRequest('La boutique par défaut ne peut pas être supprimée.');
      const body = ctx.request.body?.data ?? {};
      if (body.confirm !== shop.tenant) return ctx.badRequest('Confirmation invalide : saisissez l’identifiant de la boutique.');
      try {
        const result = await (strapi.requestContext.run(undefined as any, (() => deleteShop(strapi, shop, { deleteOwner: body.deleteOwner === true })) as any) as unknown as Promise<ShopDeletion>);
        ctx.body = { data: result };
        removeSiteFolder(strapi, shop);
      } catch (error) {
        strapi.log.error(`Suppression de la boutique ${shop.tenant} échouée.`, error);
        return ctx.internalServerError('La suppression de la boutique a échoué. Consultez les logs Strapi.');
      }
    },

    async manageSiteExport(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { id: Number(ctx.params.id) } });
      if (!shop) return ctx.notFound('Boutique introuvable.');
      try {
        const zip = await exportSiteBundle(strapi, shop);
        ctx.set('Content-Type', 'application/zip');
        ctx.set('Content-Disposition', `attachment; filename="${shop.tenant}-refonte.zip"`);
        ctx.body = zip;
      } catch (error) {
        if (error instanceof BundleError) return error.status === 409 ? ctx.conflict(error.message) : ctx.badRequest(error.message);
        strapi.log.error(`Export du site ${shop.tenant} échoué.`, error);
        return ctx.internalServerError('L’export a échoué. Consultez les logs Strapi.');
      }
    },

    // Valide le ZIP (apply != "true") ou l'applique : le contenu de la boutique est alors remplacé par le seed.
    // Les CSS validées sont renvoyées pour être déposées dans le dépôt (non écrites sur le serveur).
    async manageSiteImport(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { id: Number(ctx.params.id) } });
      if (!shop) return ctx.notFound('Boutique introuvable.');
      const upload = ctx.request.files?.file;
      const file = Array.isArray(upload) ? upload[0] : upload;
      if (!file?.filepath) return ctx.badRequest('Fichier ZIP manquant (champ « file »).');
      try {
        const bundle = parseBundle(new Uint8Array(readFileSync(file.filepath)), shop);
        const apply = String(ctx.request.body?.apply) === 'true';
        let applied = false;
        if (apply && !bundle.errors.length) {
          await applyBundle(strapi, shop, bundle);
          applied = true;
        }
        ctx.body = {
          data: { applied, errors: bundle.errors, warnings: bundle.warnings, summary: bundle.summary, styles: bundle.styles },
        };
      } catch (error) {
        if (error instanceof BundleError) return error.status === 409 ? ctx.conflict(error.message) : ctx.badRequest(error.message);
        strapi.log.error(`Import du site ${shop.tenant} échoué.`, error);
        return ctx.internalServerError('L’import a échoué. Consultez les logs Strapi.');
      } finally {
        rmSync(file.filepath, { force: true });
      }
    },

    // Sauvegardes automatiques (créées avant chaque import ou restauration) et restauration.
    async manageSiteBackups(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { id: Number(ctx.params.id) } });
      if (!shop) return ctx.notFound('Boutique introuvable.');
      ctx.body = { data: listBackups(shop) };
    },

    async manageSiteRestore(ctx) {
      if (!(await requireAdmin(ctx))) return;
      const shop = await strapi.db.query(SHOP_UID).findOne({ where: { id: Number(ctx.params.id) } });
      if (!shop) return ctx.notFound('Boutique introuvable.');
      try {
        ctx.body = { data: await restoreBackup(strapi, shop, String(ctx.request.body?.name ?? '')) };
      } catch (error) {
        if (error instanceof BackupError) {
          if (error.status === 404) return ctx.notFound(error.message);
          return error.status === 409 ? ctx.conflict(error.message) : ctx.badRequest(error.message);
        }
        strapi.log.error(`Restauration du site ${shop.tenant} échouée.`, error);
        return ctx.internalServerError('La restauration a échoué. Consultez les logs Strapi.');
      }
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
