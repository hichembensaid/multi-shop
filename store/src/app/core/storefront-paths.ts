export function categoryPath(parent: string, child?: string): string {
  return '/boutique/' + (child === undefined ? [parent] : [parent, child]).join('/');
}

export function productPath(parent: string, product: string, child?: string): string {
  return `${categoryPath(parent, child)}/${product}`;
}
