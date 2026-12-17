import { useEffect, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { resolveImage } from './resourceUtils';

export type FieldValue = string | boolean;

export function imageUrls(value: FieldValue | undefined) {
  return String(value ?? '').split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="form-section field-wide">
    <legend>{title}</legend>
    <div className="form-section-fields">{children}</div>
  </fieldset>;
}

export function FormField({
  label, name, value, onChange, required, type = 'text', step, min, max, placeholder, multiline = false,
}: {
  label: string;
  name: string;
  value?: FieldValue;
  onChange: (name: string, value: FieldValue) => void;
  required?: boolean;
  type?: string;
  step?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <label className={`form-field ${multiline ? 'field-wide' : ''}`}>
      <span>{label}{required && <i> *</i>}</span>
      {multiline
        ? <textarea value={String(value ?? '')} onChange={(event) => onChange(name, event.target.value)} rows={3} />
        : <input type={type} step={step} min={min} max={max} required={required} value={String(value ?? '')} onChange={(event) => onChange(name, event.target.value)} placeholder={placeholder} />}
    </label>
  );
}

export function CheckboxField({ label, name, checked, onChange, hint }: {
  label: string;
  name: string;
  checked: boolean;
  onChange: (name: string, value: FieldValue) => void;
  hint?: string;
}) {
  return (
    <label className="checkbox-card">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(name, event.target.checked)} />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function ImageUploadField({ label, name, value, setValue, files, setFiles, multiple = false }: {
  label: string;
  name: string;
  value: FieldValue | undefined;
  setValue: (name: string, value: FieldValue) => void;
  files: File[];
  setFiles: (files: File[]) => void;
  multiple?: boolean;
}) {
  const [previews, setPreviews] = useState<{ url: string; name: string }[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const next = files.map((file) => ({ url: URL.createObjectURL(file), name: file.name }));
    setPreviews(next);
    return () => next.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [files]);

  const urls = imageUrls(value);
  return (
    <div className="image-upload field-wide">
      <label className="form-field">
        <span>{label}</span>
        <input type="file" accept="image/*" multiple={multiple} onChange={(event) => {
          const selected = Array.from(event.target.files ?? []);
          event.target.value = '';
          setError('');
          if (selected.some((file) => !file.type.startsWith('image/') || file.type === 'image/svg+xml')) {
            setError('Choisissez des photos au format image. Les fichiers SVG ne sont pas autorisés.');
            return;
          }
          if (selected.length) setFiles(multiple ? [...files, ...selected] : selected.slice(0, 1));
        }} />
      </label>
      <p className="image-upload-hint">Les photos seront envoyées à Strapi en cliquant sur Enregistrer.{multiple ? ' Vous pouvez en sélectionner plusieurs.' : ''}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="image-previews">
        {(!files.length || multiple) && urls.map((url, index) => (
          <div className="image-preview" key={`${url}-${index}`}>
            <img src={resolveImage(url)} alt={`${label} ${index + 1}`} />
            <button type="button" className="row-action row-action-delete" aria-label={`Retirer ${label.toLocaleLowerCase('fr')} ${index + 1}`} onClick={() => setValue(name, urls.filter((_, i) => i !== index).join('\n'))}><Trash2 size={15} /></button>
          </div>
        ))}
        {previews.map((preview, index) => (
          <div className="image-preview image-preview-pending" key={`${preview.url}-${index}`}>
            <img src={preview.url} alt={preview.name} />
            <span title={preview.name}>À envoyer</span>
            <button type="button" className="row-action row-action-delete" aria-label={`Retirer ${preview.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <details className="image-url-details">
        <summary>{multiple ? 'Modifier les URLs de la galerie' : 'Utiliser une URL existante'}</summary>
        <FormField label={multiple ? 'Une URL par ligne' : 'URL de la photo'} name={name} value={value} onChange={setValue} multiline={multiple} placeholder="/uploads/photo.jpg" />
      </details>
      <p className="image-upload-hint">Après Enregistrer, les photos retirées ou remplacées seront supprimées définitivement de Strapi, même si elles sont utilisées ailleurs.</p>
    </div>
  );
}
