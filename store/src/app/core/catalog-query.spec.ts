import { CATEGORIES } from '../data/categories';
import { CATALOG_PRODUCTS } from '../data/products';
import { activeFilterCount, filterProducts, pageNumbers, parseQuery, priceValue, toParams } from './catalog-query';

describe('catalog-query', () => {
  it('parses prices from static labels', () => {
    expect(priceValue('74 DT')).toBe(74);
    expect(priceValue('14 .7')).toBe(14.7);
    expect(priceValue('7.99 DT')).toBe(7.99);
  });

  it('ignores unknown params and infers the category from a sub', () => {
    const query = parseQuery({ cat: 'nope', sub: ['canapes', 'lits'], rating: '3', sort: 'x', page: '-2' }, CATEGORIES);
    expect(query).toMatchObject({ cat: 'salon', sub: ['canapes'], rating: 0, sort: '', page: 1 });
  });

  it('filters by category, sub and price', () => {
    const sofas = filterProducts(CATALOG_PRODUCTS, parseQuery({ cat: 'salon', sub: 'canapes', max: '20' }, CATEGORIES));
    expect(sofas.map((p) => p.id)).toEqual(['modern-sofa']);
  });

  it('sorts by ascending price', () => {
    const prices = filterProducts(CATALOG_PRODUCTS, parseQuery({ sort: 'price-asc' }, CATEGORIES)).map((p) => priceValue(p.price));
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('ignores legacy rating filters and sorting without hiding or reordering products', () => {
    const query = parseQuery({ rating: '5', sort: 'rating' }, CATEGORIES);
    expect(query).toMatchObject({ rating: 0, sort: '' });
    expect(activeFilterCount(query)).toBe(0);
    expect(filterProducts(CATALOG_PRODUCTS, query)).toEqual(CATALOG_PRODUCTS);
    expect(toParams({ ...query, rating: 5 })['rating']).toBeNull();
  });

  it('builds compact page lists', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
  });
});
