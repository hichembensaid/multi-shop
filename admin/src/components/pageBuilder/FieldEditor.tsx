import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { uploadImages } from '../../api';
import { resolveImage } from '../resourceUtils';
import PageContentEditor from '../PageContentEditor';
import { defaultData, type BlockField } from './types';

type Props = {
  field: BlockField;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled: boolean;
};

function ImageField({ field, value, onChange, disabled }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = typeof value === 'string' ? value : '';

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setError('Choisissez une image (les fichiers SVG ne sont pas autorisés).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onChange((await uploadImages([file], 'page'))[0]);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Envoi de l’image impossible.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="form-field pb-image">
    <span>{field.label}</span>
    {url && <div className="image-preview">
      <img src={resolveImage(url)} alt="" />
      <button type="button" className="row-action row-action-delete" aria-label={`Retirer ${field.label.toLocaleLowerCase('fr')}`}
        disabled={disabled} onClick={() => onChange('')}><Trash2 size={15} /></button>
    </div>}
    <input type="file" accept="image/*" disabled={disabled || busy} aria-label={`${field.label} : envoyer un fichier`}
      onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file); }} />
    {busy && <small>Envoi en cours…</small>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

function ListField({ field, value, onChange, disabled }: Props) {
  const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  const max = field.maxItems ?? 50;
  const nextKey = useRef(items.length);
  // Clés stables pour que les éditeurs riches suivent leur élément lors d'un déplacement.
  const [keys, setKeys] = useState(() => items.map((_, index) => index));

  function commit(nextItems: Record<string, unknown>[], nextKeys: number[]) {
    setKeys(nextKeys);
    onChange(nextItems);
  }
  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const nextItems = [...items];
    const nextKeys = [...keys];
    [nextItems[index], nextItems[target]] = [nextItems[target], nextItems[index]];
    [nextKeys[index], nextKeys[target]] = [nextKeys[target], nextKeys[index]];
    commit(nextItems, nextKeys);
  }

  return <fieldset className="pb-list">
    <legend>{field.label}</legend>
    {items.map((item, index) => <div className="pb-list-item" key={keys[index]}>
      <div className="pb-list-item-head">
        <strong>{field.label} {index + 1}</strong>
        <span className="pb-actions">
          <button type="button" className="row-action" aria-label={`Monter l’élément ${index + 1}`} disabled={disabled || index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
          <button type="button" className="row-action" aria-label={`Descendre l’élément ${index + 1}`} disabled={disabled || index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
          <button type="button" className="row-action row-action-delete" aria-label={`Supprimer l’élément ${index + 1}`} disabled={disabled}
            onClick={() => commit(items.filter((_, i) => i !== index), keys.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
        </span>
      </div>
      {(field.fields ?? []).map((child) => <FieldEditor key={child.name} field={child} disabled={disabled} value={item[child.name]}
        onChange={(next) => onChange(items.map((current, i) => i === index ? { ...current, [child.name]: next } : current))} />)}
    </div>)}
    <button type="button" className="secondary-button" disabled={disabled || items.length >= max}
      onClick={() => commit([...items, defaultData(field.fields ?? [])], [...keys, nextKey.current++])}>
      <Plus size={15} /> Ajouter
    </button>
  </fieldset>;
}

export default function FieldEditor(props: Props) {
  const { field, value, onChange, disabled } = props;
  switch (field.type) {
    case 'text':
    case 'link':
      return <label className="form-field">
        <span>{field.label}</span>
        <input value={String(value ?? '')} maxLength={field.max} disabled={disabled}
          placeholder={field.type === 'link' ? '/page ou https://…' : undefined} onChange={(event) => onChange(event.target.value)} />
      </label>;
    case 'textarea':
      return <label className="form-field field-wide">
        <span>{field.label}</span>
        <textarea rows={3} value={String(value ?? '')} maxLength={field.max} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      </label>;
    case 'boolean':
      return <label className="checkbox-field"><input type="checkbox" checked={value === true} disabled={disabled}
        onChange={(event) => onChange(event.target.checked)} /><span>{field.label}</span></label>;
    case 'number':
      return <label className="form-field">
        <span>{field.label}</span>
        <input type="number" min={field.min} max={field.max} value={Number(value ?? 0)} disabled={disabled}
          onChange={(event) => onChange(event.target.valueAsNumber)} />
      </label>;
    case 'select':
      return <label className="form-field">
        <span>{field.label}</span>
        <select value={String(value ?? '')} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>;
    case 'image': return <ImageField {...props} />;
    case 'richtext':
      return <PageContentEditor label={field.label} disabled={disabled} value={JSON.stringify(Array.isArray(value) ? value : [])}
        onChange={(next) => onChange(JSON.parse(next))} />;
    case 'list': return <ListField {...props} />;
    default: return <p className="form-error">Champ non pris en charge : {String(field.type)}</p>;
  }
}
