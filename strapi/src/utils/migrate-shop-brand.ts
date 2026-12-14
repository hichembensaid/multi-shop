import type { Core } from '@strapi/strapi';
import { renameShopBrand } from './shop-brand';

const MIGRATION_KEY = 'shop-brand-office-v1';
const CONTENT_FIELDS = [
  { uid: 'api::product.product', fields: ['title', 'description', 'metaTitle', 'metaDescription', 'tags'] },
  { uid: 'api::category.category', fields: ['name', 'description', 'metaTitle', 'metaDescription'] },
  { uid: 'api::blog.blog', fields: ['title', 'excerpt', 'content', 'tags', 'authorName', 'metaTitle', 'metaDescription'] },
  { uid: 'api::blog-category.blog-category', fields: ['name', 'description', 'metaTitle', 'metaDescription'] },
  { uid: 'api::page.page', fields: ['title', 'content', 'metaTitle', 'metaDescription'] },
  { uid: 'api::setting.setting', fields: ['siteName', 'tagline', 'shippingInfo', 'metaTitle', 'metaDescription', 'copyright'] },
] as const;

export async function migrateShopBrand(strapi: Core.Strapi): Promise<void> {
  const store = strapi.store({ type: 'core', name: 'commerce' });
  if ((await store.get({ key: MIGRATION_KEY })) === true) return;

  let updated = 0;
  await strapi.db.transaction(async () => {
    for (const { uid, fields } of CONTENT_FIELDS) {
      const query = strapi.db.query(uid);
      // Update each stored version independently, without publishing pending drafts.
      const entries = await query.findMany({ select: ['id', ...fields] }) as { id: number; [key: string]: unknown }[];
      for (const entry of entries) {
        const changes: Record<string, unknown> = {};
        for (const field of fields) {
          const value = renameShopBrand(entry[field]);
          if (JSON.stringify(value) !== JSON.stringify(entry[field])) changes[field] = value;
        }
        if (!Object.keys(changes).length) continue;
        await query.update({ where: { id: entry.id }, data: changes });
        updated++;
      }
    }
    await store.set({ key: MIGRATION_KEY, value: true });
  });
  strapi.log.info(`Shop brand migrated to Office: ${updated} stored content versions updated.`);
}
