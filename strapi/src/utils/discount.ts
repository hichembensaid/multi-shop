type DiscountedProduct = {
  priceCents?: number | null;
  originalPriceCents?: number | null;
  discountPercent?: number | null;
  discountEndDate?: string | Date | null;
};

type WithRelated = DiscountedProduct & { relatedProducts?: DiscountedProduct[] | null };
type Linked = { documentId?: string };

export function isDiscountActive(product: DiscountedProduct, now = Date.now()) {
  if (!product.discountPercent || product.discountPercent <= 0 || !product.discountEndDate) return false;
  const end = new Date(product.discountEndDate).getTime();
  return Number.isFinite(end) && end > now;
}

// Une remise n'est valable que jusqu'à sa date de fin : sans date ou une fois dépassée, le produit
// reprend son prix initial. Les valeurs enregistrées ne sont pas modifiées, seule la réponse l'est.
export function withEffectivePrice<T extends DiscountedProduct>(product: T): T {
  if (!product.discountPercent || product.discountPercent <= 0 || isDiscountActive(product)) return product;
  return {
    ...product,
    discountPercent: 0,
    priceCents: product.originalPriceCents ?? product.priceCents,
  };
}

// La relation « produits liés » est réciproque : elle est stockée dans un sens (relatedProducts) et lue dans les deux.
// Fusionne relatedProducts et relatedBy (sans doublon) dans relatedProducts et retire relatedBy de la réponse.
export function mergeRelated<T extends { relatedProducts?: Linked[] | null; relatedBy?: Linked[] | null }>(product: T): Omit<T, 'relatedBy'> {
  const { relatedBy, ...rest } = product;
  const seen = new Set<string>();
  const relatedProducts = [...(product.relatedProducts ?? []), ...(relatedBy ?? [])].filter((entry) => {
    const key = String(entry.documentId);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...rest, relatedProducts } as Omit<T, 'relatedBy'>;
}

// Idem, y compris pour les produits liés renvoyés avec le produit.
export function withEffectivePrices<T extends WithRelated>(product: T): T {
  const effective = withEffectivePrice(product);
  if (!effective.relatedProducts) return effective;
  return { ...effective, relatedProducts: effective.relatedProducts.map(withEffectivePrice) };
}
