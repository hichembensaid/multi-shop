import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, Plus, Trash2 } from 'lucide-react';
import { getPageBlocks } from '../../api';
import FieldEditor from './FieldEditor';
import PagePreview from './PagePreview';
import { defaultData, newSectionId, parseSections, type PageBlockDefinition, type PageSection } from './types';
import './pageBuilder.css';

export default function PageBuilder({ value, onChange, title = '', disabled = false }: {
  value: string;
  onChange: (value: string) => void;
  title?: string;
  disabled?: boolean;
}) {
  const [previewing, setPreviewing] = useState(false);
  const [sections, setSections] = useState<PageSection[]>(() => parseSections(value));
  const [catalog, setCatalog] = useState<PageBlockDefinition[]>([]);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(parseSections(value).map((section) => section.id)));
  const [pickerType, setPickerType] = useState('');
  const picked = catalog.find((block) => block.type === (pickerType || catalog[0]?.type));

  useEffect(() => {
    getPageBlocks().then(setCatalog).catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Catalogue de blocs indisponible.'));
  }, []);

  function commit(next: PageSection[]) {
    setSections(next);
    onChange(JSON.stringify(next));
  }
  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    commit(next);
  }
  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return <div className="page-builder field-wide">
    <div className="pb-heading">
      <h3>Contenu de la page</h3>
      {sections.length > 1 && <button type="button" className="secondary-button"
        onClick={() => setCollapsed(collapsed.size === sections.length ? new Set() : new Set(sections.map((section) => section.id)))}>
        {collapsed.size === sections.length ? 'Tout déplier' : 'Tout plier'}
      </button>}
      <button type="button" className="secondary-button" onClick={() => setPreviewing(true)}><Eye size={15} /> Aperçu</button>
    </div>
    {previewing && <PagePreview title={title} sections={sections} onClose={() => setPreviewing(false)} />}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!sections.length && <p className="pb-empty">Aucun bloc pour l’instant. Ajoutez-en un ci-dessous.</p>}
    <ol className="pb-sections">
      {sections.map((section, index) => {
        const definition = catalog.find((block) => block.type === section.type);
        const closed = collapsed.has(section.id);
        return <li className="pb-section" key={section.id}>
          <div className="pb-section-head">
            <button type="button" className="pb-toggle" aria-expanded={!closed} onClick={() => toggle(section.id)}>
              {closed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
              <strong>{index + 1}. {definition?.label ?? section.type}</strong>
            </button>
            <span className="pb-actions">
              <button type="button" className="row-action" aria-label={`Monter le bloc ${index + 1}`} disabled={disabled || index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
              <button type="button" className="row-action" aria-label={`Descendre le bloc ${index + 1}`} disabled={disabled || index === sections.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
              <button type="button" className="row-action row-action-delete" aria-label={`Supprimer le bloc ${index + 1}`} disabled={disabled}
                onClick={() => commit(sections.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
            </span>
          </div>
          {!closed && <div className="pb-section-body">
            {definition
              ? definition.fields.map((field) => <FieldEditor key={field.name} field={field} disabled={disabled} value={section.data[field.name]}
                onChange={(next) => commit(sections.map((current, i) => i === index ? { ...current, data: { ...current.data, [field.name]: next } } : current))} />)
              : <p className="form-error">Type de bloc inconnu : {section.type}</p>}
          </div>}
        </li>;
      })}
    </ol>
    <div className="pb-add">
      <label className="form-field">
        <span>Nouveau bloc</span>
        <select value={picked?.type ?? ''} disabled={disabled || !catalog.length} onChange={(event) => setPickerType(event.target.value)}>
          {catalog.map((block) => <option key={block.type} value={block.type}>{block.label}</option>)}
        </select>
      </label>
      <button type="button" className="primary-button" disabled={disabled || !picked}
        onClick={() => picked && commit([...sections, { id: newSectionId(), type: picked.type, data: defaultData(picked.fields) }])}>
        <Plus size={15} /> Ajouter le bloc
      </button>
      {picked && <small>{picked.description}</small>}
    </div>
  </div>;
}
