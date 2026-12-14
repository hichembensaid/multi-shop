import type { Core } from '@strapi/strapi';

const contentTypes = ['api::category.category', 'api::product.product', 'api::order.order'] as const;

export async function restoreMissingDrafts(strapi: Core.Strapi) {
  await strapi.db.transaction(async () => {
    const restored: { uid: typeof contentTypes[number]; documentId: string }[] = [];
    for (const uid of contentTypes) {
      const versions = await strapi.db.query(uid).findMany({ select: ['documentId', 'publishedAt'] });
      const drafts = new Set(versions.filter((entry) => !entry.publishedAt).map((entry) => entry.documentId));
      for (const entry of versions) {
        if (!entry.publishedAt || drafts.has(entry.documentId)) continue;
        await strapi.documents(uid).discardDraft({ documentId: entry.documentId });
        drafts.add(entry.documentId);
        restored.push({ uid, documentId: entry.documentId });
      }
    }
    // All targets must exist before restoring relations between formerly published-only documents.
    for (const { uid, documentId } of restored) {
      if (uid === 'api::category.category') {
        const published = await strapi.documents(uid).findOne({
          documentId, status: 'published', populate: ['parent', 'children', 'products'],
        });
        if (!published) throw new Error(`Published category missing during draft repair: ${documentId}`);
        await strapi.documents(uid).update({
          documentId,
          data: {
            parent: published.parent?.documentId ?? null,
            children: { set: (published.children ?? []).map((entry) => entry.documentId) },
            products: { set: (published.products ?? []).map((entry) => entry.documentId) },
          },
        });
      } else if (uid === 'api::product.product') {
        const published = await strapi.documents(uid).findOne({
          documentId, status: 'published', populate: ['categories', 'relatedProducts', 'relatedBy'],
        });
        if (!published) throw new Error(`Published product missing during draft repair: ${documentId}`);
        await strapi.documents(uid).update({
          documentId,
          data: {
            categories: { set: (published.categories ?? []).map((entry) => entry.documentId) },
            relatedProducts: { set: (published.relatedProducts ?? []).map((entry) => entry.documentId) },
            relatedBy: { set: (published.relatedBy ?? []).map((entry) => entry.documentId) },
          },
        });
      }
    }
    if (restored.length) strapi.log.info(`Restored ${restored.length} missing commerce drafts and their relations.`);
  });
}
