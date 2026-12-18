import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { getEntries, getNavigation, saveNavigation, type Entry, type NavConfig, type NavItem, type NavSystemKey, type NavZoneKey } from '../api';
import { messageOf } from '../utils';

const ZONES: { key: NavZoneKey; label: string; hint: string }[] = [
  { key: 'desktop-nav', label: 'Navigation principale (en-tête, bureau)', hint: 'Menu horizontal de l’en-tête.' },
  { key: 'footer-nav', label: 'Navigation rapide (barre mobile du bas)', hint: 'Prévoyez peu d’entrées : la barre est étroite.' },
  { key: 'sidenav', label: 'Menu latéral', hint: 'L’entrée « Catalogue » affiche l’arborescence des catégories.' },
  { key: 'footer-bottom', label: 'Pied de page (liens légaux)', hint: 'Liens affichés en bas du site.' },
];

const SYSTEM: { key: NavSystemKey; label: string }[] = [
  { key: 'home', label: 'Accueil' },
  { key: 'catalog', label: 'Catalogue' },
  { key: 'blog', label: 'Blog' },
  { key: 'booking', label: 'Réservation' },
  { key: 'contact', label: 'Contact' },
];

const itemId = (item: NavItem) => item.type === 'page' ? `page:${item.page}` : `system:${item.key}`;

export default function NavigationPage() {
  const [config, setConfig] = useState<NavConfig>({});
  const [pages, setPages] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    Promise.all([getNavigation(), getEntries('pages')])
      .then(([navigation, entries]) => { setConfig(navigation); setPages(entries); })
      .catch(failure => setError(messageOf(failure)))
      .finally(() => setLoading(false));
  }, []);

  const pageById = useMemo(() => new Map(pages.map(page => [String(page.documentId), page])), [pages]);

  function label(item: NavItem) {
    if (item.type === 'system') return SYSTEM.find(entry => entry.key === item.key)?.label ?? item.key;
    const page = pageById.get(item.page);
    if (!page) return 'Page supprimée';
    return `${page.title ?? 'Page sans titre'}${page.slug ? ` (/${page.slug})` : ''}`;
  }

  function problem(item: NavItem) {
    if (item.type === 'system') return '';
    const page = pageById.get(item.page);
    if (!page) return 'Cette page n’existe plus : elle sera ignorée à l’enregistrement.';
    if (page.isActive === false) return 'Page inactive : masquée sur le site.';
    if (!page.slug) return 'Page sans slug : masquée sur le site.';
    return '';
  }

  const update = (zone: NavZoneKey, items: NavItem[] | undefined) =>
    setConfig(current => {
      const next = { ...current };
      if (items) next[zone] = items;
      else delete next[zone];
      return next;
    });

  function toggle(zone: NavZoneKey, item: NavItem, checked: boolean) {
    const items = config[zone] ?? [];
    update(zone, checked ? [...items, item] : items.filter(entry => itemId(entry) !== itemId(item)));
  }

  function move(zone: NavZoneKey, index: number, direction: number) {
    const items = [...(config[zone] ?? [])];
    [items[index], items[index + direction]] = [items[index + direction], items[index]];
    update(zone, items);
  }

  async function submit() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const cleaned: NavConfig = {};
      for (const zone of ZONES) {
        const items = config[zone.key];
        if (items) cleaned[zone.key] = items.filter(item => item.type === 'system' || pageById.has(item.page));
      }
      setConfig(await saveNavigation(cleaned));
      setNotice('Navigation enregistrée.');
      window.setTimeout(() => setNotice(''), 3500);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSaving(false);
    }
  }

  return <div className="page-content">
    <div className="page-heading resource-heading">
      <div>
        <p className="eyebrow">Gestion de la boutique</p>
        <h1>Navigation</h1>
        <p className="page-subtitle">Choisissez les pages affichées dans chaque zone du site, dans l’ordre souhaité. Une zone non configurée garde son menu par défaut.</p>
      </div>
    </div>
    {notice && <div className="notice-success" role="status">{notice}</div>}
    {error && <div className="notice-error" role="alert">{error}</div>}
    {loading ? <div className="table-state">Chargement…</div> : <>
      {ZONES.map(zone => {
        const items = config[zone.key];
        const chosen = new Set((items ?? []).map(itemId));
        return <section className="panel settings-panel" key={zone.key} aria-labelledby={`zone-${zone.key}`}>
          <h2 id={`zone-${zone.key}`}>{zone.label}</h2>
          <p className="home-help">{zone.hint}</p>
          {items ? <>
            {items.length ? <ul className="home-category-selection">
              {items.map((item, index) => <li key={itemId(item)}>
                <span>{label(item)}{problem(item) && <em className="home-help"> — {problem(item)}</em>}</span>
                <div className="home-actions">
                  <button type="button" className="row-action" disabled={index === 0} onClick={() => move(zone.key, index, -1)} aria-label={`Monter ${label(item)}`}><ArrowUp size={16} /></button>
                  <button type="button" className="row-action" disabled={index === items.length - 1} onClick={() => move(zone.key, index, 1)} aria-label={`Descendre ${label(item)}`}><ArrowDown size={16} /></button>
                  <button type="button" className="row-action row-action-delete" onClick={() => toggle(zone.key, item, false)} aria-label={`Retirer ${label(item)}`}><X size={16} /></button>
                </div>
              </li>)}
            </ul> : <p className="home-help">Aucune entrée : la zone sera vide.</p>}
            <ul className="home-category-results">
              {SYSTEM.map(entry => <li key={entry.key}><label>
                <input type="checkbox" checked={chosen.has(`system:${entry.key}`)} onChange={event => toggle(zone.key, { type: 'system', key: entry.key }, event.target.checked)} />
                <span>{entry.label}</span>
              </label></li>)}
              {pages.filter(page => page.documentId).map(page => {
                const item: NavItem = { type: 'page', page: String(page.documentId) };
                return <li key={itemId(item)}><label>
                  <input type="checkbox" checked={chosen.has(itemId(item))} onChange={event => toggle(zone.key, item, event.target.checked)} />
                  <span>{label(item)}{problem(item) && ` — ${problem(item)}`}</span>
                </label></li>;
              })}
            </ul>
            <button type="button" className="secondary-button" onClick={() => update(zone.key, undefined)}>Revenir au menu par défaut</button>
          </> : <button type="button" className="secondary-button" onClick={() => update(zone.key, [])}>Personnaliser cette zone</button>}
        </section>;
      })}
      <div className="modal-actions">
        <button type="button" className="primary-button save-button" onClick={submit} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </>}
  </div>;
}
