import { factories } from '@strapi/strapi';
import { removeImages } from '../../../utils/removed-images';

const IMAGE_FIELDS = ['logo', 'favicon'] as const;

function imageUrls(entry: Record<string, unknown> | null | undefined) {
  return new Set(
    IMAGE_FIELDS.map((field) => entry?.[field]).filter((url): url is string => typeof url === 'string' && Boolean(url)),
  );
}

export default factories.createCoreController('api::setting.setting', ({ strapi }) => ({
  async update(ctx) {
    const previous = await strapi.documents('api::setting.setting').findFirst();
    const result = await super.update(ctx);
    if (result?.data) {
      try {
        await removeImages(strapi, imageUrls(previous), imageUrls({ ...previous, ...ctx.request.body.data }));
      } catch (error) {
        strapi.log.error('Settings saved, but removed image cleanup failed.', error);
        return ctx.internalServerError('Paramètres enregistrés, mais la suppression physique des anciennes images a échoué. Consultez les logs Strapi.');
      }
    }
    return result;
  },
}));
