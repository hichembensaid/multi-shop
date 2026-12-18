import { useEffect, useState } from 'react';
import { getSettings, updateSettings, uploadImages, type Settings } from '../api';
import { messageOf } from '../utils';
import { CheckboxField, FormField, FormSection, ImageUploadField, type FieldValue } from './formFields';

type Field = { name: string; label: string; type?: string; step?: string; multiline?: boolean; required?: boolean; placeholder?: string };

const sections: { title: string; fields: Field[] }[] = [
  { title: 'Identité', fields: [
    { name: 'siteName', label: 'Nom de la boutique', required: true },
    { name: 'tagline', label: 'Slogan' },
    { name: 'footerText', label: 'Texte du pied de page', multiline: true },
    { name: 'currency', label: 'Devise', placeholder: 'DT' },
    { name: 'copyright', label: 'Mention de copyright' },
    { name: 'siteUrl', label: 'URL publique du site (sitemap, robots.txt, llms.txt)', type: 'url', placeholder: 'http://localhost:4200' },
    { name: 'themeColor', label: 'Couleur principale du site', type: 'color' },
    { name: 'themeAccent', label: 'Couleur d’accent du site', type: 'color' },
  ] },
  { title: 'Contact', fields: [
    { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'phone', label: 'Téléphone principal', type: 'tel' },
    { name: 'phoneSecondary', label: 'Téléphone secondaire', type: 'tel' },
    { name: 'whatsapp', label: 'WhatsApp', type: 'tel' },
  ] },
  { title: 'Adresse et horaires', fields: [
    { name: 'addressLine', label: 'Adresse' },
    { name: 'city', label: 'Ville' },
    { name: 'postalCode', label: 'Code postal' },
    { name: 'country', label: 'Pays' },
    { name: 'openingHours', label: 'Horaires d’ouverture', multiline: true },
  ] },
  { title: 'Localisation', fields: [
    { name: 'latitude', label: 'Latitude', type: 'number', step: 'any', placeholder: '36.8065' },
    { name: 'longitude', label: 'Longitude', type: 'number', step: 'any', placeholder: '10.1815' },
    { name: 'mapUrl', label: 'Lien Google Maps', type: 'url' },
    { name: 'mapEmbedUrl', label: 'URL d’intégration de la carte (iframe)', type: 'url' },
  ] },
  { title: 'Réseaux sociaux', fields: [
    { name: 'facebookUrl', label: 'Facebook', type: 'url' },
    { name: 'instagramUrl', label: 'Instagram', type: 'url' },
    { name: 'tiktokUrl', label: 'TikTok', type: 'url' },
    { name: 'youtubeUrl', label: 'YouTube', type: 'url' },
  ] },
  { title: 'Livraison', fields: [
    { name: 'shippingInfo', label: 'Informations de livraison et de retour', multiline: true },
  ] },
  { title: 'Référencement SEO par défaut', fields: [
    { name: 'metaTitle', label: 'Titre SEO (metaTitle)' },
    { name: 'metaDescription', label: 'Description SEO (metaDescription)', multiline: true },
  ] },
];

const modules: { name: string; label: string; hint?: string; defaultValue: boolean }[] = [
  { name: 'moduleCatalog', label: 'Catalogue', defaultValue: true },
  { name: 'moduleBlog', label: 'Blog', defaultValue: true },
  { name: 'moduleReservation', label: 'Réservation', defaultValue: false },
  { name: 'moduleShowcase', label: 'Site vitrine', hint: '(module à venir)', defaultValue: false },
];

const fields = sections.flatMap((section) => section.fields);
const imageFields = ['logo', 'favicon'] as const;

function toValues(data: Settings): Record<string, FieldValue> {
  const values: Record<string, FieldValue> = {};
  for (const name of [...fields.map((field) => field.name), ...imageFields]) {
    values[name] = data[name] == null ? '' : String(data[name]);
  }
  for (const module of modules) values[module.name] = typeof data[module.name] === 'boolean' ? data[module.name] as boolean : module.defaultValue;
  return values;
}

function coordinate(value: FieldValue | undefined, label: string, limit: number) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isFinite(number) || Math.abs(number) > limit) throw new Error(`${label} invalide : valeur attendue entre -${limit} et ${limit}.`);
  return number;
}

export default function SettingsForm() {
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [files, setFiles] = useState<Record<string, File[]>>({ logo: [], favicon: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getSettings()
      .then((data) => setValues(toValues(data)))
      .catch((loadError) => setError(messageOf(loadError)))
      .finally(() => setLoading(false));
  }, []);

  function setValue(name: string, value: FieldValue) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const optional = (name: string) => String(values[name] ?? '').trim() || null;
      const data: Record<string, unknown> = {};
      for (const field of fields) data[field.name] = optional(field.name);
      for (const module of modules) data[module.name] = Boolean(values[module.name]);
      data.siteName = String(values.siteName ?? '').trim();
      data.latitude = coordinate(values.latitude, 'Latitude', 90);
      data.longitude = coordinate(values.longitude, 'Longitude', 180);
      for (const name of imageFields) {
        data[name] = files[name].length ? (await uploadImages(files[name], 'setting'))[0] : optional(name);
      }
      setValues(toValues(await updateSettings(data)));
      setFiles({ logo: [], favicon: [] });
      setNotice('Paramètres enregistrés.');
      window.setTimeout(() => setNotice(''), 3500);
    } catch (saveError) {
      setError(messageOf(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <p className="eyebrow">Gestion de la boutique</p>
          <h1>Paramètres</h1>
          <p className="page-subtitle">Informations générales du site : identité, contact, adresse et réseaux sociaux.</p>
        </div>
      </div>
      {notice && <div className="notice-success" role="status">{notice}</div>}
      <section className="panel settings-panel">
        {loading ? <div className="table-state">Chargement des paramètres…</div> : (
          <form onSubmit={submit}>
            <fieldset className="editor-fields" disabled={saving}>
              {sections.slice(0, 1).map((section) => (
                <FormSection key={section.title} title={section.title}>
                  {section.fields.map((field) => <SettingField key={field.name} field={field} values={values} setValue={setValue} />)}
                </FormSection>
              ))}
              <FormSection title="Modules du site">
                <div className="module-options">
                  {modules.map((module) => (
                    <CheckboxField key={module.name} name={module.name} label={module.label} hint={module.hint} checked={Boolean(values[module.name])} onChange={setValue} />
                  ))}
                </div>
              </FormSection>
              <FormSection title="Logo et favicon">
                <ImageUploadField label="Logo" name="logo" value={values.logo} setValue={setValue} files={files.logo} setFiles={(next) => setFiles((current) => ({ ...current, logo: next }))} />
                <ImageUploadField label="Favicon" name="favicon" value={values.favicon} setValue={setValue} files={files.favicon} setFiles={(next) => setFiles((current) => ({ ...current, favicon: next }))} />
              </FormSection>
              {sections.slice(1).map((section) => (
                <FormSection key={section.title} title={section.title}>
                  {section.fields.map((field) => <SettingField key={field.name} field={field} values={values} setValue={setValue} />)}
                </FormSection>
              ))}
            </fieldset>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button type="submit" className="primary-button save-button" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function SettingField({ field, values, setValue }: {
  field: Field;
  values: Record<string, FieldValue>;
  setValue: (name: string, value: FieldValue) => void;
}) {
  return (
    <FormField
      label={field.label}
      name={field.name}
      value={values[field.name]}
      onChange={setValue}
      type={field.type}
      step={field.step}
      multiline={field.multiline}
      required={field.required}
      placeholder={field.placeholder}
    />
  );
}
