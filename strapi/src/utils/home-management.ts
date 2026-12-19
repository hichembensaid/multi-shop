import type { Core } from '@strapi/strapi';
import type { Modules, Schema } from '@strapi/strapi';

export const HOME_POPULATE = {
  popularTerms: true,
  homeIntro: { populate: ['primaryButton', 'secondaryButton'] },
  heroSlides: { populate: ['button', 'image'] },
  reassuranceItems: true,
  banner: { populate: ['button', 'image'] },
  categories: { populate: ['parent'] },
  flashProducts: { populate: { categories: { populate: ['parent'] } } },
  popularProducts: { populate: { categories: { populate: ['parent'] } } },
  bestSellers: { populate: { categories: { populate: ['parent'] } } },
  featuredProducts: { populate: { categories: { populate: ['parent'] } } },
} satisfies Modules.Documents.Params.Populate.Any<'api::home.home'>;

// Keep only schema fields, including nested components; publication and audit
// fields (and caller-supplied component IDs) never enter a management write.
export function homeInput(strapi: Core.Strapi, value: unknown, uid = 'api::home.home'): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const model = strapi.getModel(uid as Parameters<Core.Strapi['getModel']>[0]);
  const attributes = model.attributes as Record<string, Schema.Attribute.AnyAttribute>;
  return Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => {
    const attribute = attributes[key];
    if (!attribute || ['createdAt', 'updatedAt', 'publishedAt', 'createdBy', 'updatedBy', 'locale', 'localizations'].includes(key)) return [];
    if (attribute.type === 'component') {
      const component = attribute.component;
      return [[key, attribute.repeatable && Array.isArray(entry)
        ? entry.map(item => homeInput(strapi, item, component))
        : homeInput(strapi, entry, component)]];
    }
    return [[key, entry]];
  }));
}

export async function prepareHomePermissions(strapi: Core.Strapi) {
  const permissions = strapi.db.query('plugin::users-permissions.permission');
  const managers = await permissions.findMany({
    where: { action: { $in: ['api::setting.setting.update', 'api::product.product.update'] } },
    populate: ['role'],
  });
  const actions = [
    'api::home.home.manageFind', 'api::home.home.manageUpdate', 'api::home.home.publish',
    'plugin::upload.content-api.find', 'plugin::upload.content-api.findOne',
    'plugin::upload.content-api.upload',
    'api::media.media.manageFind', 'api::media.media.manageDelete',
  ];
  // Never retain a public write grant, even if it was configured manually.
  await permissions.deleteMany({ where: { action: { $in: actions }, role: { type: 'public' } } });
  for (const manager of managers) {
    if (!manager.role || manager.role.type === 'public') continue;
    for (const action of actions) {
      const role = manager.role.id;
      if (!await permissions.findOne({ where: { action, role } })) {
        await permissions.create({ data: { action, role } });
      }
    }
  }
}

type CuratedProduct = {
  documentId: string;
  title?: string | null;
  categories?: Array<{ slug?: string | null; parent?: { slug?: string | null } | null }>;
};

export function curateHomeProducts(products: CuratedProduct[]) {
  const used = new Set<string>();
  const furnitureNames: Record<string, RegExp> = {
    'salons-massif': /salon|banquette|canap[eé]/i,
    'salles-a-manger': /table.*manger|salle.*manger|buffet/i,
    'chambres-a-coucher': /chambre|lit/i,
    'chambres-d-enfant': /chambre|lit/i,
    bureaux: /bureau/i,
    'elements-de-rangement': /armoire|rangement|biblioth[eè]que|commode/i,
    chaises: /chaise|fauteuil/i,
    tables: /\btable\b/i,
  };
  const categorySlugs = (product: CuratedProduct) => (product.categories ?? [])
    .map(category => category.parent?.slug ?? category.slug).filter(Boolean);
  function selection(priorities: string[]) {
    const selected: CuratedProduct[] = [];
    for (const category of priorities) {
      const candidates = products.filter(product => !used.has(product.documentId) && categorySlugs(product).includes(category));
      const match = candidates.find(product => furnitureNames[category]?.test(product.title ?? '')) ?? candidates[0];
      if (match) {
        selected.push(match);
        used.add(match.documentId);
      }
    }
    while (selected.length < Math.min(priorities.length, products.length)) {
      const selectedCategories = new Set(selected.flatMap(categorySlugs));
      const candidates = products.filter(product => !selected.some(item => item.documentId === product.documentId));
      const available = candidates.filter(product => !used.has(product.documentId));
      const pool = available.length ? available : candidates;
      const match = pool.find(product => categorySlugs(product).every(category => !selectedCategories.has(category))) ?? pool[0];
      if (!match) break;
      selected.push(match);
      used.add(match.documentId);
    }
    return selected.map(product => product.documentId);
  }
  return {
    popularProducts: selection(['salons-massif', 'salles-a-manger', 'chambres-a-coucher', 'bureaux']),
    bestSellers: selection(['bureaux', 'salons-massif', 'salles-a-manger', 'elements-de-rangement']),
    featuredProducts: selection(['chambres-d-enfant', 'chaises', 'tables']),
  };
}
