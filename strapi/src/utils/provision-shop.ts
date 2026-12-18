import type { Core } from '@strapi/strapi';

type Shop = { documentId: string; tenant?: string | null; name?: string | null };

const DEFAULT_PAGES: { slug: string; title: string; text: string }[] = [
  { slug: 'a-propos', title: 'À propos', text: 'Présentez ici votre boutique, votre histoire et vos engagements.' },
  { slug: 'aide', title: 'Aide et questions fréquentes', text: 'Répondez ici aux questions fréquentes de vos clients.' },
  { slug: 'cgv', title: 'Conditions générales de vente', text: 'Indiquez ici vos conditions générales de vente.' },
  { slug: 'garantie', title: 'Garantie', text: 'Précisez ici les conditions de garantie de vos produits.' },
  { slug: 'livraison-retours', title: 'Livraison et retours', text: 'Décrivez ici vos délais, frais de livraison et conditions de retour.' },
  { slug: 'mentions-legales', title: 'Mentions légales', text: 'Renseignez ici les mentions légales de votre société.' },
  { slug: 'confidentialite', title: 'Politique de confidentialité', text: 'Expliquez ici comment vous traitez les données personnelles.' },
];

const paragraph = (text: string) => [{ type: 'paragraph', children: [{ type: 'text', text }] }];

// Données minimales d'une nouvelle boutique pour que sa vitrine soit exploitable : réglages et pages légales.
// Idempotent : n'écrase rien d'existant.
export async function provisionShop(strapi: Core.Strapi, shop: Shop) {
  const tenant = shop.tenant ?? undefined;
  const settings = strapi.documents('api::setting.setting');
  if (!(await settings.findFirst({ filters: { shop: { documentId: shop.documentId } } }))) {
    await settings.create({ data: { siteName: shop.name ?? shop.tenant ?? 'Boutique', currency: 'DT', shop: shop.documentId } as any });
  }
  const pages = strapi.documents('api::page.page');
  for (const page of DEFAULT_PAGES) {
    if (await pages.findFirst({ filters: { slug: page.slug, tenant } })) continue;
    await pages.create({
      data: {
        slug: page.slug, title: page.title, tenant, isActive: true,
        metaTitle: `${page.title} | ${shop.name ?? ''}`.trim(), metaDescription: page.text,
        content: [{ type: 'heading', level: 1, children: [{ type: 'text', text: page.title }] }, ...paragraph(page.text)],
      } as any,
    });
  }
}
