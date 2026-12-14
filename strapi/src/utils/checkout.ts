import { createHash } from 'node:crypto';

export const GOVERNORATES = ['Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan', 'Kasserine', 'Kébili', 'Le Kef', 'Mahdia', 'La Manouba', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid', 'Siliana', 'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan'];
export const MAX_ORDER_CENTS = 2_147_483_647;

export class CheckoutError extends Error {
  constructor(message: string, readonly status: 400 | 409 = 400) {
    super(message);
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CheckoutError('Les informations de commande sont invalides.');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, required = true): string {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
    throw new CheckoutError('Veuillez verifier les coordonnees de livraison.');
  }
  return value.trim();
}

export function parseCheckout(value: unknown) {
  const body = record(value);
  const requestId = text(body.requestId, 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    throw new CheckoutError('La reference de demande est invalide.');
  }
  if (body.terms !== true) throw new CheckoutError('Veuillez accepter les conditions generales de vente.');
  const customer = record(body.customer);
  const shipping = record(body.shipping);
  const fiscalId = body.fiscalId == null ? '' : text(body.fiscalId, 30, false);
  const cin = body.cin == null ? '' : text(body.cin, 8, false);
  if (cin && !/^[0-9]{8}$/.test(cin)) {
    throw new CheckoutError('Le numero de CIN doit contenir exactement 8 chiffres.');
  }
  const details = {
    ...(fiscalId ? { fiscalId } : {}),
    ...(cin ? { cin } : {}),
    customer: {
      fullName: text(customer.fullName, 100),
      phone: text(customer.phone, 24),
      email: text(customer.email, 120, false),
    },
    shipping: {
      governorate: text(shipping.governorate, 40),
      city: text(shipping.city, 80),
      address: text(shipping.address, 250),
      note: text(shipping.note, 500, false),
    },
  };
  if (!/^(?:(?:\+|00)216 ?)?[0-9]{2} ?[0-9]{3} ?[0-9]{3}$/.test(details.customer.phone)
    || (details.customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.customer.email))
    || !GOVERNORATES.includes(details.shipping.governorate)) {
    throw new CheckoutError('Veuillez verifier le telephone, l\'email et le gouvernorat.');
  }
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) {
    throw new CheckoutError('Le panier doit contenir entre 1 et 100 produits.');
  }
  const seen = new Set<string>();
  const items = body.items.map((value) => {
    const item = record(value);
    const id = text(item.id, 200);
    const quantity = item.quantity;
    const price = item.price;
    if (seen.has(id) || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 99
      || typeof price !== 'number' || !Number.isInteger(price) || price < 0 || price > MAX_ORDER_CENTS) {
      throw new CheckoutError('Un article du panier est invalide.');
    }
    seen.add(id);
    return { id, quantity, price };
  });
  const normalized = { ...details, items };
  return {
    ...normalized,
    externalId: `CMD-${requestId.toLowerCase()}`,
    requestHash: createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),
  };
}
