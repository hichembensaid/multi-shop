import { factories } from '@strapi/strapi';
import { isDiscountActive, mergeRelated, withEffectivePrice } from '../../../utils/discount';

type CategorySummary = {
  id: number;
  documentId: string;
  slug: string;
  name: string;
  description: RichText;
  icon: string | null;
  image: string | null;
  sortOrder: number | null;
};
type CategoryRow = CategorySummary & { parent: { id: number } | null };
type ProductCategory = CategorySummary & {
  parent: Pick<CategorySummary, 'documentId' | 'slug' | 'name'> | null;
};
type ProductRow = {
  id: number;
  documentId: string;
  slug: string;
  title: string;
  description: RichText;
  image: string | null;
  images: unknown;
  tags: unknown;
  priceCents: number | null;
  originalPriceCents: number | null;
  discountPercent: number | null;
  discountEndDate: string | null;
  stockStatus: string | null;
  stockQuantity: number | null;
  rating: unknown;
  stock: unknown;
  promotion: unknown;
  metaTitle: string | null;
  metaDescription: string | null;
  categories: { id: number }[];
  relatedProducts?: { documentId: string }[];
  relatedBy?: { documentId: string }[];
};
type ProductDTO = Omit<ProductRow, 'categories' | 'relatedProducts' | 'relatedBy' | 'images' | 'tags' | 'rating' | 'stock' | 'promotion'> & {
  images: string[];
  tags: string[];
  rating: { stars: number | null; average: number | null; count: number | null } | null;
  stock: { soldPercent: number | null; progressClass: string | null } | null;
  promotion: { badge: string | null; badgeClass: string | null } | null;
  categories: ProductCategory[];
  relatedProducts: ProductDTO[];
};

const CATEGORY_FIELDS = ['id', 'documentId', 'slug', 'name', 'description', 'icon', 'image', 'sortOrder'];
const PRODUCT_FIELDS = [
  'id', 'documentId', 'slug', 'title', 'description', 'image', 'images', 'tags',
  'priceCents', 'originalPriceCents', 'discountPercent', 'discountEndDate',
  'stockStatus', 'stockQuantity', 'rating', 'stock', 'promotion', 'metaTitle', 'metaDescription',
];
const VISIBLE = { publishedAt: { $ne: null }, isActive: true };
const CATEGORY_RELATION = { where: VISIBLE, select: ['id'] };

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

// Les descriptions sont des blocs Strapi (tableau) ; les anciennes valeurs HTML restent des chaînes.
type RichText = string | unknown[] | null;
function richText(value: unknown): RichText {
  return typeof value === 'string' || Array.isArray(value) ? value : null;
}

function plainText(value: unknown): string {
  if (typeof value === 'string') return value.replace(/<[^>]*>/g, ' ');
  if (Array.isArray(value)) return value.map(plainText).join(' ');
  const node = record(value);
  if (!node) return '';
  return typeof node.text === 'string' ? node.text : plainText(node.children);
}

// Recherche insensible à la casse et aux accents : « Eléments » trouve « elements ».
function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function summary(category: CategoryRow): CategorySummary {
  return {
    id: category.id,
    documentId: category.documentId,
    slug: category.slug,
    name: category.name,
    description: richText(category.description),
    icon: text(category.icon),
    image: text(category.image),
    sortOrder: finite(category.sortOrder),
  };
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareCategories(left: CategorySummary, right: CategorySummary): number {
  return (left.sortOrder ?? 0) - (right.sortOrder ?? 0)
    || compareText(left.name, right.name)
    || compareText(left.documentId, right.documentId)
    || left.id - right.id;
}

// Only scalar, explicitly supported query parameters are read. In particular,
// caller filters/populate/status can never influence the database projection.
function listingQuery(query: Record<string, unknown>) {
  const scalar = (key: string, fallback?: string): string => {
    const value = query[key];
    if (value === undefined && fallback !== undefined) return fallback;
    if (typeof value !== 'string') throw new Error(`Invalid ${key}`);
    return value;
  };
  const numeric = (key: string, fallback?: string): number => {
    const value = scalar(key, fallback);
    if (!value.trim()) throw new Error(`Invalid ${key}`);
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`Invalid ${key}`);
    return number;
  };
  const page = numeric('page', '1');
  const pageSize = numeric('pageSize', '12');
  if (!Number.isSafeInteger(page) || page < 1
    || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100
    || !Number.isSafeInteger(page * pageSize)) throw new Error('Invalid pagination');
  const cents = (key: string): number | null => {
    if (query[key] === undefined) return null;
    const dinars = numeric(key);
    const value = Math.round(dinars * 100);
    if (dinars < 0 || !Number.isSafeInteger(value)) throw new Error(`Invalid ${key}`);
    return value;
  };
  const min = cents('min');
  const max = cents('max');
  if (min !== null && max !== null && numeric('min') > numeric('max')) {
    throw new Error('Invalid price range');
  }
  const rating = numeric('rating', '0');
  if (![0, 4, 5].includes(rating)) throw new Error('Invalid rating');
  const sort = scalar('sort', '');
  if (!['', 'price-asc', 'price-desc', 'rating'].includes(sort)) throw new Error('Invalid sort');
  const promotions = scalar('promotions', 'false');
  if (!['true', 'false'].includes(promotions)) throw new Error('Invalid promotions');
  return { page, pageSize, min, max, rating, sort, promotions: promotions === 'true', search: normalizeSearch(scalar('search', '').trim()) };
}

function productDTO(product: ProductRow, categories: Map<number, ProductCategory>): ProductDTO {
  const effective = withEffectivePrice(product);
  const rating = record(product.rating);
  const stock = record(product.stock);
  const promotion = record(product.promotion);
  return {
    id: product.id,
    documentId: product.documentId,
    slug: product.slug,
    title: product.title,
    description: richText(product.description),
    image: text(product.image),
    images: strings(product.images),
    tags: strings(product.tags),
    priceCents: finite(effective.priceCents),
    originalPriceCents: finite(product.originalPriceCents),
    discountPercent: finite(effective.discountPercent),
    discountEndDate: text(product.discountEndDate),
    stockStatus: text(product.stockStatus),
    stockQuantity: finite(product.stockQuantity),
    rating: rating ? { stars: finite(rating.stars), average: finite(rating.average), count: finite(rating.count) } : null,
    stock: stock ? { soldPercent: finite(stock.soldPercent), progressClass: text(stock.progressClass) } : null,
    promotion: promotion ? { badge: text(promotion.badge), badgeClass: text(promotion.badgeClass) } : null,
    metaTitle: text(product.metaTitle),
    metaDescription: text(product.metaDescription),
    categories: [...new Set((product.categories ?? []).map((category) => category.id))]
      .flatMap((id) => {
        const category = categories.get(id);
        return category ? [category] : [];
      })
      .sort((left, right) =>
        // Child routes first, then roots; ties never depend on relation insertion order.
        Number(Boolean(right.parent)) - Number(Boolean(left.parent)) || compareCategories(left, right)),
    relatedProducts: [],
  };
}

export default factories.createCoreController('api::product.product', ({ strapi }) => ({
  async resolve(ctx) {
    const { parent: parentSlug, second, third } = ctx.params;
    const shop = parentSlug === undefined;
    const categoryRows = await strapi.db.query('api::category.category').findMany({
      where: VISIBLE,
      select: CATEGORY_FIELDS,
      // Do NOT filter parent here: a hidden parent must not turn a child into a root.
      populate: { parent: { select: ['id'] } },
    }) as CategoryRow[];
    const roots = new Map(categoryRows.filter((category) => category.slug && !category.parent)
      .map((category) => [category.id, category]));
    const visibleCategories = new Map<number, ProductCategory>();
    for (const category of categoryRows) {
      if (!category.slug) continue;
      const root = category.parent ? roots.get(category.parent.id) : null;
      if (category.parent && !root) continue;
      visibleCategories.set(category.id, {
        ...summary(category),
        parent: root ? { documentId: root.documentId, slug: root.slug, name: root.name } : null,
      });
    }
    const parent = [...roots.values()].find((category) => category.slug === parentSlug);
    if (!shop && !parent) return ctx.notFound('Category not found');
    const children = parent ? categoryRows.filter((category) =>
      category.parent?.id === parent.id && visibleCategories.has(category.id)).sort(compareCategories) : [];
    const child = second ? children.find((category) => category.slug === second) : undefined;
    if (third && !child) return ctx.notFound('Category not found');
    const category = child ?? parent;
    const productSlug = third ?? (second && !child ? second : undefined);
    let scope = child ? [child.id] : parent
      ? [parent.id, ...children.map((entry) => entry.id)] : [...visibleCategories.keys()];

    let options: ReturnType<typeof listingQuery> | undefined;
    if (!productSlug) {
      try {
        options = listingQuery(ctx.query);
        // A child path fixes membership. Otherwise selected children form an OR
        // within one visible root; category metadata stays complete for the UI.
        if (!child) {
          if (ctx.query.sub !== undefined && typeof ctx.query.sub !== 'string') throw new Error('Invalid sub');
          const value = typeof ctx.query.sub === 'string' ? ctx.query.sub.trim() : '';
          const slugs = value ? [...new Set(value.split(',').map((slug) => slug.trim()))] : [];
          let selectedParent = parent;
          if (shop) {
            if (ctx.query.cat !== undefined && typeof ctx.query.cat !== 'string') throw new Error('Invalid cat');
            const slug = typeof ctx.query.cat === 'string' ? ctx.query.cat.trim() : '';
            if (slug) {
              selectedParent = [...roots.values()].find((entry) => entry.slug === slug);
              if (!selectedParent) throw new Error('Invalid category');
            } else if (slugs.length) {
              const first = [...visibleCategories.values()].find((entry) => entry.parent && entry.slug === slugs[0]);
              selectedParent = [...roots.values()].find((entry) => entry.documentId === first?.parent?.documentId);
              if (!selectedParent) throw new Error('Invalid subcategory');
            }
          }
          const allowedChildren = [...visibleCategories.values()].filter((entry) =>
            entry.parent && entry.parent.documentId === selectedParent?.documentId);
          if (slugs.length) {
            const childrenBySlug = new Map(allowedChildren.map((entry) => [entry.slug, entry.id]));
            scope = slugs.map((slug) => {
              const id = childrenBySlug.get(slug);
              if (id === undefined) throw new Error('Invalid subcategory');
              return id;
            });
          } else if (shop && selectedParent) {
            scope = [selectedParent.id, ...allowedChildren.map((entry) => entry.id)];
          }
        }
      } catch (error) {
        return ctx.badRequest(error instanceof Error ? error.message : 'Invalid catalog query');
      }
    }
    const rows = await strapi.db.query('api::product.product').findMany({
      where: {
        ...VISIBLE,
        categories: { ...VISIBLE, id: { $in: scope } },
        ...(productSlug ? { slug: productSlug } : {}),
      },
      select: PRODUCT_FIELDS,
      populate: { categories: CATEGORY_RELATION },
      ...(shop ? { orderBy: [{ createdAt: 'desc' }, { documentId: 'asc' }, { id: 'asc' }] } : {}),
    }) as ProductRow[];
    const products = rows.filter((product) => product.slug)
      .map((product) => productDTO(product, visibleCategories))
      .filter((product) => product.categories.some((entry) => scope.includes(entry.id)));

    // Both category cards and detail pages share exactly the same public DTO.
    // Fetch links only for the returned page; merge both directions via the
    // existing helper and never populate links recursively.
    const attachRelated = async (selected: ProductDTO[]) => {
      if (!selected.length) return;
      const links = await strapi.db.query('api::product.product').findMany({
        where: { ...VISIBLE, documentId: { $in: selected.map((product) => product.documentId) } },
        select: ['documentId'],
        populate: {
          relatedProducts: { where: VISIBLE, select: ['documentId'] },
          relatedBy: { where: VISIBLE, select: ['documentId'] },
        },
      }) as Pick<ProductRow, 'documentId' | 'relatedProducts' | 'relatedBy'>[];
      const idsByProduct = new Map(links.map((entry) =>
        [entry.documentId, mergeRelated(entry).relatedProducts ?? []]));
      const documentIds = [...new Set([...idsByProduct.values()].flat()
        .map((entry) => entry.documentId))];
      if (!documentIds.length) return;
      const linkedRows = await strapi.db.query('api::product.product').findMany({
        where: { ...VISIBLE, documentId: { $in: documentIds } },
        select: PRODUCT_FIELDS,
        populate: { categories: CATEGORY_RELATION },
      }) as ProductRow[];
      const linked = new Map(linkedRows.filter((product) => product.slug)
        .map((product) => productDTO(product, visibleCategories))
        .filter((product) => product.categories.length)
        .map((product) => [product.documentId, product]));
      for (const product of selected) {
        product.relatedProducts = (idsByProduct.get(product.documentId) ?? [])
          .filter((entry) => entry.documentId !== product.documentId)
          .flatMap((entry) => {
            const related = linked.get(entry.documentId);
            return related ? [related] : [];
          })
          .sort((left, right) => compareText(left.documentId, right.documentId) || left.id - right.id);
      }
    };

    if (productSlug) {
      if (!parent || !category) return ctx.notFound('Category not found');
      const product = products.sort((left, right) =>
        compareText(left.documentId, right.documentId) || left.id - right.id)[0];
      if (!product) return ctx.notFound('Product not found');
      await attachRelated([product]);
      return { data: { kind: 'product', parent: summary(parent), category: summary(category), product } };
    }

    // Filter and paginate on effective prices, not stored expired-discount prices.
    // Counting happens after visibility/filtering and before slicing.
    const query = options!;
    const filtered = products.filter((product) =>
      (!query.promotions || (isDiscountActive(product)
        && product.priceCents !== null && product.originalPriceCents !== null
        && product.priceCents < product.originalPriceCents))
      && (!query.search || normalizeSearch([
        product.title, product.slug, plainText(product.description), ...product.tags,
        ...product.categories.flatMap((entry) => [entry.name, entry.slug, entry.parent?.name ?? '']),
      ].join(' ')).includes(query.search))
      && (query.min === null || (product.priceCents !== null && product.priceCents >= query.min))
      && (query.max === null || (product.priceCents !== null && product.priceCents <= query.max))
      && (!query.rating || (product.rating?.stars ?? 0) >= query.rating));
    if (!shop || query.sort) filtered.sort((left, right) => {
      let order = 0;
      if (query.sort === 'price-asc' || query.sort === 'price-desc') {
        if (left.priceCents === null) order = right.priceCents === null ? 0 : 1;
        else if (right.priceCents === null) order = -1;
        else order = query.sort === 'price-asc'
          ? left.priceCents - right.priceCents : right.priceCents - left.priceCents;
      } else if (query.sort === 'rating') {
        order = (right.rating?.stars ?? 0) - (left.rating?.stars ?? 0);
      }
      return order || compareText(left.documentId, right.documentId) || left.id - right.id;
    });
    const total = filtered.length;
    const selected = filtered.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
    await attachRelated(selected);
    const pagination = {
      page: query.page, pageSize: query.pageSize,
      pageCount: Math.ceil(total / query.pageSize), total,
    };
    if (shop) {
      return {
        data: {
          kind: 'shop',
          categories: [...roots.values()].sort(compareCategories).map(summary),
          subcategories: [...visibleCategories.values()].filter((entry) => entry.parent).sort(compareCategories),
          products: selected,
          pagination,
        },
      };
    }
    if (!parent || !category) return ctx.notFound('Category not found');
    return {
      data: {
        kind: 'category',
        parent: summary(parent),
        category: summary(category),
        subcategories: child ? [] : children.map(summary),
        products: selected,
        pagination,
      },
    };
  },
}));
