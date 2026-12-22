import { factories } from '@strapi/strapi';
import type { Modules } from '@strapi/strapi';
import { removeImages } from '../../../utils/removed-images';
import { parseLayout, publicLayout, type SiteLayout } from '../../../utils/site-layout';
import { resolveShop, resolveShopByHost, shopFilter } from '../../../utils/shop-context';

const IMAGE_FIELDS = ['logo', 'favicon'] as const;
const THEME_FIELDS = ['themeColor', 'themeAccent'] as const;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function imageUrls(entry: Record<string, unknown> | null | undefined) {
  return new Set(
    IMAGE_FIELDS.map((field) => entry?.[field]).filter((url): url is string => typeof url === 'string' && Boolean(url)),
  );
}

export default factories.createCoreController('api::setting.setting', ({ strapi }) => ({
  async find(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    if (!setting) return ctx.notFound('Paramètres introuvables.');
    // Le bandeau désactivé ne doit pas fuiter : il n'est servi que par /layout.
    delete (setting as Record<string, unknown>).layout;
    return this.transformResponse(await this.sanitizeOutput(setting, ctx));
  },

  // Identité visuelle de la boutique de l'hôte (vitrine générique) ; 404 si l'hôte ne correspond à aucune boutique.
  async theme(ctx) {
    const shop = await resolveShopByHost(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    const color = (value: unknown) => (typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : null);
    ctx.body = {
      data: {
        slug: shop.slug, name: shop.name,
        themeColor: color(setting?.themeColor), themeAccent: color(setting?.themeAccent),
      },
    };
  },

  // Mise en page globale publique (bandeau d'annonce) de la boutique de l'hôte.
  async layout(ctx) {
    const shop = await resolveShopByHost(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    ctx.body = { data: publicLayout(setting?.layout as SiteLayout | null) };
  },

  // CSS de refonte importée depuis l'admin, injectée par la vitrine après les feuilles du dépôt.
  async styles(ctx) {
    const shop = await resolveShopByHost(strapi, ctx);
    if (!shop) return ctx.notFound('Boutique introuvable.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    const css = (setting as { customCss?: string | null } | null)?.customCss;
    ctx.body = { data: { css: typeof css === 'string' ? css : '' } };
  },

  async manageLayout(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const setting = await strapi.documents('api::setting.setting').findFirst({ filters: shopFilter(shop) });
    return { data: (setting?.layout as SiteLayout | null) ?? {}, shop: { slug: shop.slug } };
  },

  async saveLayout(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const parsed = parseLayout(ctx.request.body?.data);
    if ('error' in parsed) return ctx.badRequest(parsed.error);
    const documents = strapi.documents('api::setting.setting');
    const setting = await documents.findFirst({ filters: shopFilter(shop) });
    if (!setting) return ctx.notFound('Paramètres introuvables.');
    await documents.update({ documentId: setting.documentId, data: { layout: parsed.layout } as never });
    return { data: parsed.layout };
  },

  async update(ctx) {
    const shop = await resolveShop(strapi, ctx);
    if (!shop) return ctx.forbidden('Aucune boutique n\'est associée à cet utilisateur.');
    const input = ctx.request.body?.data;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return ctx.badRequest('Missing "data" object in the request body.');
    }
    delete input.shop;
    delete input.customCss;
    for (const field of THEME_FIELDS) {
      if (input[field] === '' || input[field] === undefined) continue;
      if (input[field] !== null && !HEX_COLOR.test(String(input[field]))) {
        return ctx.badRequest('Couleur invalide : format attendu #RRGGBB.');
      }
    }
    const documents = strapi.documents('api::setting.setting');
    const previous = await documents.findFirst({ filters: shopFilter(shop) });
    await this.validateInput(input, ctx);
    const data = await this.sanitizeInput(input, ctx) as Modules.Documents.Params.Data.Input<'api::setting.setting'>;
    const saved = previous
      ? await documents.update({ documentId: previous.documentId, data })
      : await documents.create({ data: { ...data, shop: shop.documentId } as typeof data });
    if (saved) {
      try {
        await removeImages(strapi, imageUrls(previous), imageUrls({ ...previous, ...input }));
      } catch (error) {
        strapi.log.error('Settings saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Paramètres enregistrés, mais la suppression physique des anciennes images a échoué. Consultez les logs Strapi.');
      }
    }
    return this.transformResponse(await this.sanitizeOutput(saved, ctx));
  },
}));
