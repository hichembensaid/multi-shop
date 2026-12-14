import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import { getEntriesPaged, type Entry } from '../api';
import type { HomeCategory } from '../homeTypes';
import { messageOf } from '../utils';
import { recordString, relationRecords } from './resourceUtils';

export function toHomeCategory(entry: Record<string, unknown>): HomeCategory {
  const parent = relationRecords(entry.parent)[0];
  return {
    id: String(entry.documentId ?? entry.id),
    name: recordString(entry.name) || 'Catégorie sans nom',
    parentName: parent ? recordString(parent.name) : '',
  };
}

export default function HomeCategoriesPicker({ selected, onChange }: {
  selected: HomeCategory[]; onChange: (categories: HomeCategory[]) => void;
}) {
  const [filter, setFilter] = useState({ search: '', page: 1 });
  const [results, setResults] = useState<Entry[]>([]);
  const [pageCount, setPageCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      getEntriesPaged('categories', { ...filter, pageSize: 10 }).then(response => {
        if (!active) return;
        setResults(response.data.filter(category => category.isActive !== false));
        setPageCount(response.pagination.pageCount);
      }).catch(failure => { if (active) setError(messageOf(failure)); })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filter, refresh]);

  function move(index: number, direction: number) {
    const next = [...selected];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    onChange(next);
  }
  const chosen = new Set(selected.map(category => category.id));

  return <div className="home-category-picker">
    <p className="home-help">Choisissez les catégories à afficher, dans l’ordre souhaité. La tuile « Promotions » est ajoutée automatiquement si au moins une catégorie est visible.</p>
    {selected.length ? <ul className="home-category-selection">
      {selected.map((category, index) => <li key={category.id}>
        <span>{category.parentName ? `${category.parentName} / ` : ''}{category.name}</span>
        <div className="home-actions">
          <button type="button" className="row-action" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter ${category.name}`}><ArrowUp size={16} /></button>
          <button type="button" className="row-action" disabled={index === selected.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre ${category.name}`}><ArrowDown size={16} /></button>
          <button type="button" className="row-action row-action-delete" onClick={() => onChange(selected.filter(item => item.id !== category.id))} aria-label={`Retirer ${category.name}`}><X size={16} /></button>
        </div>
      </li>)}
    </ul> : <p className="home-help">Aucune catégorie sélectionnée : le bloc « Nos catégories » sera masqué.</p>}
    <div className="search-field"><Search size={16} /><input aria-label="Rechercher une catégorie" placeholder="Rechercher une catégorie…" value={filter.search} onChange={event => setFilter({ search: event.target.value, page: 1 })} /></div>
    {loading ? <p role="status" className="home-help">Chargement des catégories…</p>
      : error ? <div><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => setRefresh(value => value + 1)}>Réessayer</button></div>
      : <>
        {results.length ? <ul className="home-category-results">
          {results.map(entry => {
            const category = toHomeCategory(entry);
            return <li key={category.id}><label>
              <input type="checkbox" checked={chosen.has(category.id)} onChange={event => onChange(event.target.checked
                ? [...selected, category] : selected.filter(item => item.id !== category.id))} />
              <span>{category.parentName ? `${category.parentName} / ` : ''}{category.name}</span>
            </label></li>;
          })}
        </ul> : <p className="home-help">Aucune catégorie active trouvée.</p>}
        {pageCount > 1 && <nav className="home-actions" aria-label="Pagination des catégories">
          <button type="button" className="secondary-button" disabled={filter.page <= 1} onClick={() => setFilter(current => ({ ...current, page: current.page - 1 }))}>Précédent</button>
          <span>Page {filter.page} / {pageCount}</span>
          <button type="button" className="secondary-button" disabled={filter.page >= pageCount} onClick={() => setFilter(current => ({ ...current, page: current.page + 1 }))}>Suivant</button>
        </nav>}
      </>}
  </div>;
}
