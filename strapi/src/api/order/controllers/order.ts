import { factories, type Core } from '@strapi/strapi';
import { addTransition, toHistory } from '../../../utils/order-history';
import { CheckoutError, MAX_ORDER_CENTS, parseCheckout } from '../../../utils/checkout';
import { withEffectivePrice } from '../../../utils/discount';

const pendingCheckouts = new Map<string, { hash: string; result: Promise<unknown> }>();

async function submitCheckout(strapi: Core.Strapi, request: ReturnType<typeof parseCheckout>) {
  const orders = strapi.documents('api::order.order');
  const existing = await orders.findFirst({ filters: { externalId: request.externalId }, status: 'published' });
  const receipt = (order: { externalId?: string | null; createdAt?: string | Date | null; totalCents?: number | null }) => ({
    data: { id: order.externalId, createdAt: order.createdAt, total: order.totalCents },
  });
  if (existing) {
    if (existing.checkoutRequestHash !== request.requestHash) {
      throw new CheckoutError('Cette reference correspond deja a une autre demande.', 409);
    }
    return receipt(existing);
  }
  const categories = await strapi.db.query('api::category.category').findMany({
    where: { publishedAt: { $ne: null }, isActive: true },
    select: ['id', 'slug'],
    populate: { parent: { select: ['id'] } },
  });
  const roots = new Set(categories.filter((category) => category.slug && !category.parent).map((category) => category.id));
  const visible = categories.filter((category) => category.slug && (!category.parent || roots.has(category.parent.id)))
    .map((category) => category.id);
  const products = await strapi.db.query('api::product.product').findMany({
    where: {
      publishedAt: { $ne: null }, isActive: true,
      slug: { $in: request.items.map((item) => item.id) },
      categories: { id: { $in: visible } },
    },
    select: ['documentId', 'slug', 'title', 'image', 'priceCents', 'originalPriceCents',
      'discountPercent', 'discountEndDate', 'stockStatus', 'stockQuantity'],
  });
  const items = [];
  let subtotalCents = 0;
  for (const line of request.items) {
    const found = products.find((product) => product.slug === line.id);
    if (!found) throw new CheckoutError(`Le produit "${line.id}" n'est plus disponible. Retirez-le du panier.`);
    const product = withEffectivePrice(found);
    if (product.stockStatus === 'out_of_stock'
      || (product.stockStatus !== 'pre_order' && product.stockQuantity != null && product.stockQuantity < line.quantity)) {
      throw new CheckoutError(`Quantite indisponible pour "${product.title}". Modifiez votre panier.`);
    }
    const price = product.priceCents;
    if (typeof price !== 'number' || !Number.isInteger(price) || price < 0 || price > MAX_ORDER_CENTS) {
      throw new CheckoutError(`Le prix de "${product.title}" doit etre confirme. Contactez-nous.`);
    }
    if (price !== line.price) {
      throw new CheckoutError(`Le prix de "${product.title}" a change. Retirez-le du panier puis ajoutez-le depuis sa fiche.`);
    }
    subtotalCents += price * line.quantity;
    if (subtotalCents > MAX_ORDER_CENTS) throw new CheckoutError('Le montant de la commande est trop eleve. Contactez-nous.');
    items.push({
      id: product.slug, productDocumentId: product.documentId,
      name: product.title, image: product.image, priceCents: price, quantity: line.quantity,
    });
  }
  const created = await orders.create({
    status: 'published',
    data: {
      externalId: request.externalId,
      checkoutRequestHash: request.requestHash,
      fiscalId: request.fiscalId || null,
      cin: request.cin || null,
      customer: {
        ...request.customer,
        shippingAddress: `${request.shipping.address}, ${request.shipping.city}, ${request.shipping.governorate}`,
      },
      shipping: { ...request.shipping, method: 'Livraison a domicile' },
      items, subtotalCents, totalCents: subtotalCents,
      paymentMethod: 'cash_on_delivery', orderStatus: 'pending',
      statusHistory: [{ status: 'pending', at: new Date().toISOString() }],
    },
  });
  return receipt(created);
}

export default factories.createCoreController('api::order.order', ({ strapi }) => ({
  async checkout(ctx) {
    try {
      const request = parseCheckout(ctx.request.body);
      // Draft/publish fields are not database-unique; coalesce concurrent retries.
      const pending = pendingCheckouts.get(request.externalId);
      if (pending) {
        if (pending.hash !== request.requestHash) throw new CheckoutError('Cette reference correspond deja a une autre demande.', 409);
        return await pending.result;
      }
      const result = submitCheckout(strapi, request);
      pendingCheckouts.set(request.externalId, { hash: request.requestHash, result });
      try {
        const receipt = await result;
        ctx.status = 201;
        return receipt;
      } finally {
        pendingCheckouts.delete(request.externalId);
      }
    } catch (error) {
      if (error instanceof CheckoutError) {
        return error.status === 409 ? ctx.conflict(error.message) : ctx.badRequest(error.message);
      }
      throw error;
    }
  },

  async create(ctx) {
    const data = ctx.request.body?.data;
    if (data && typeof data.orderStatus === 'string' && !toHistory(data.statusHistory).length) {
      data.statusHistory = [{ status: data.orderStatus, at: new Date().toISOString() }];
    }
    return super.create(ctx);
  },

  async update(ctx) {
    const data = ctx.request.body?.data;
    if (data && typeof data.orderStatus === 'string') {
      const versions = await strapi.db.query('api::order.order').findMany({ where: { documentId: ctx.params.id } });
      const current = versions.find((version) => version.publishedAt) ?? versions[0];
      if (current && current.orderStatus !== data.orderStatus) {
        data.statusHistory = addTransition(current, data.orderStatus);
      }
    }
    return super.update(ctx);
  },
}));