import { useEffect, useState } from 'react';
import { getSettings, getSitemapUrls, updateSettings, type SitemapUrl } from '../api';
import { messageOf } from '../utils';
import { FormField, FormSection, type FieldValue } from '../components/formFields';

const DEFAULT_ROBOTS = `User-agent: *
Allow: /
Disallow: /panier
Disallow: /commande
Disallow: /commande-confirmee
Disallow: /favoris
Disallow: /hors-ligne
Disallow: /recherche`;

const DEFAULT_LLMS = `# Nom de la boutique

> Courte description de la boutique.

## Pages principales
- [Boutique](https://monsite.com/boutique): catalogue des produits
- [Blog](https://monsite.com/blog): articles et conseils
- [Contact](https://monsite.com/contact): nous écrire`;

const NAMES = ['robotsTxt', 'llmsTxt', 'sitemapExclude'] as const;

export default function SeoPage() {
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [urls, setUrls] = useState<SitemapUrl[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getSettings()
      .then((data) => setValues(Object.fromEntries(NAMES.map((name) => [name, data[name] == null ? '' : String(data[name])]))))
      .catch((loadError) => setError(messageOf(loadError)))
      .finally(() => setLoading(false));
  }, []);

  const setValue = (name: string, value: FieldValue) => setValues((current) => ({ ...current, [name]: value }));

  async function preview() {
    setPreviewing(true);
    setError('');
    try { setUrls(await getSitemapUrls()); } catch (previewError) { setError(messageOf(previewError)); } finally { setPreviewing(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const data: Record<string, unknown> = {};
      for (const name of NAMES) data[name] = String(values[name] ?? '').trim() || null;
      await updateSettings(data);
      setNotice('Référencement enregistré. Les fichiers publics se mettent à jour sous 5 minutes.');
      window.setTimeout(() => setNotice(''), 5000);
      if (urls) await preview();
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
          <h1>Référencement (SEO)</h1>
          <p className="page-subtitle">robots.txt, llms.txt et sitemap.xml du site public. Champ vide = contenu par défaut.</p>
        </div>
      </div>
      {notice && <div className="notice-success" role="status">{notice}</div>}
      <section className="panel settings-panel">
        {loading ? <div className="table-state">Chargement…</div> : (
          <form onSubmit={submit}>
            <fieldset className="editor-fields" disabled={saving}>
              <FormSection title="robots.txt">
                <FormField label="Contenu (la ligne Sitemap est ajoutée automatiquement)" name="robotsTxt" value={values.robotsTxt} onChange={setValue} multiline placeholder={DEFAULT_ROBOTS} />
                <button type="button" className="secondary-button" onClick={() => setValue('robotsTxt', DEFAULT_ROBOTS)}>Insérer le modèle par défaut</button>
              </FormSection>
              <FormSection title="llms.txt">
                <FormField label="Contenu (Markdown)" name="llmsTxt" value={values.llmsTxt} onChange={setValue} multiline placeholder="Vide : généré automatiquement (nom, catégories, pages principales)." />
                <button type="button" className="secondary-button" onClick={() => setValue('llmsTxt', DEFAULT_LLMS)}>Insérer un modèle</button>
              </FormSection>
              <FormSection title="sitemap.xml (automatique)">
                <FormField label="Chemins à exclure (un par ligne, ex. /contact)" name="sitemapExclude" value={values.sitemapExclude} onChange={setValue} multiline />
                <button type="button" className="secondary-button" onClick={preview} disabled={previewing}>{previewing ? 'Calcul…' : 'Aperçu des URLs'}</button>
                {urls && (
                  <div>
                    <p><strong>{urls.length}</strong> URL(s) dans le sitemap.</p>
                    <ul style={{ maxHeight: 260, overflow: 'auto' }}>
                      {urls.map((url) => <li key={url.path}><code>{url.path}</code></li>)}
                    </ul>
                  </div>
                )}
              </FormSection>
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

