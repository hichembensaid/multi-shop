import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { getEntriesPaged, type Entry } from '../api';
import { messageOf } from '../utils';
import { recordString, resolveImage } from './resourceUtils';

export type RelatedProduct = { id: string; title: string; image: string };

export function toRelatedProduct(entry: Record<string, unknown>): RelatedProduct {
  return {
    id: String(entry.documentId ?? entry.id),
    title: recordString(entry.title) || 'Produit sans nom',
    image: typeof entry.image === 'string' ? entry.image : '',
  };
}

export default function RelatedProductsPicker({ selected, onChange, currentId }: {
  selected: RelatedProduct[];
  onChange: (products: RelatedProduct[]) => void;
  currentId?: string;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Entry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!query.trim()) { setResults([]); setError(''); return; }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      getEntriesPaged('products', { search: query, pageSize: 8 })
        .then((result) => { if (!cancelled) { setResults(result.data); setError(''); } })
        .catch((searchError) => { if (!cancelled) setError(messageOf(searchError)); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  const chosen = new Set(selected.map((product) => product.id));
  const available = results
    .map(toRelatedProduct)
    .filter((product) => product.id !== currentId && !chosen.has(product.id));

  return (
    <div className="related-picker field-wide">
      {selected.length > 0 && (
        <ul className="related-chips">
          {selected.map((product) => (
            <li className="related-chip" key={product.id}>
              {product.image && <img src={resolveImage(product.image)} alt="" />}
              <span>{product.title}</span>
              <button type="button" aria-label={`Retirer ${product.title}`} onClick={() => onChange(selected.filter((item) => item.id !== product.id))}><X size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="search-field related-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un produit à lier…" aria-label="Rechercher un produit à lier" /></div>
      {error && <p className="category-load-error" role="alert">{error}</p>}
      {query.trim() && !error && (
        available.length > 0
          ? <ul className="related-results">
            {available.map((product) => (
              <li key={product.id}>
                <button type="button" onClick={() => { onChange([...selected, product]); setQuery(''); }}>
                  {product.image ? <img src={resolveImage(product.image)} alt="" /> : <span className="related-noimg" />}
                  <span>{product.title}</span>
                </button>
              </li>
            ))}
          </ul>
          : <p className="category-empty">Aucun produit trouvé.</p>
      )}
    </div>
  );
}
