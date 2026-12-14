export const SHOP_NAME = "L'Art du Meuble Office";

const OLD_SHOP_NAME = /\bl(?:['\u2019\u02bc]|&apos;|&#0?39;|&#x0?27;)\s*art(?:\s|&nbsp;|&#160;|&#xa0;)+du(?:\s|&nbsp;|&#160;|&#xa0;)+meuble\b(?!(?:\s|&nbsp;|&#160;|&#xa0;)+office\b)/gi;

export function renameShopBrand(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(OLD_SHOP_NAME, SHOP_NAME);
  if (Array.isArray(value)) return value.map(renameShopBrand);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, renameShopBrand(entry)]));
  }
  return value;
}
