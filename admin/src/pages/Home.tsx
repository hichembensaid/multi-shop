import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { getHome, publishHome, saveHome, uploadHomeImage } from '../api';
import type { HomeButton, HomeCopy, HomeEntry, HomeForm, HomeMedia, HomeResponse, HomeSlide } from '../homeTypes';
import RelatedProductsPicker, { toRelatedProduct } from '../components/RelatedProductsPicker';
import HomeCategoriesPicker, { toHomeCategory } from '../components/HomeCategoriesPicker';
import { FormSection } from '../components/formFields';
import { resolveImage } from '../components/resourceUtils';
import { messageOf } from '../utils';
import './home.css';

const emptyButton = (): HomeButton => ({ label: '', link: '/boutique' });
const emptyCopy = (): HomeCopy => ({ eyebrow: '', title: '', description: '' });
const emptySlide = (): HomeSlide => ({
  tone: 'sand', eyebrow: '', title: '', text: '', button: emptyButton(),
  image: null, alt: '', width: 500, height: 375, priority: false,
});
const emptyForm = (): HomeForm => ({
  popularTerms: [],
  homeIntro: { ...emptyCopy(), primaryButton: emptyButton(), secondaryButton: emptyButton() },
  heroSlides: [emptySlide()], reassuranceItems: [],
  banner: { ...emptyCopy(), button: emptyButton(), image: null, alt: '' },
  categories: [], flashProducts: [], popularProducts: [], bestSellers: [], featuredProducts: [],
});

function formValues(entry: HomeEntry | null): HomeForm {
  if (!entry) return emptyForm();
  const copy = (value: HomeCopy | null | undefined): HomeCopy => ({
    eyebrow: value?.eyebrow ?? '', title: value?.title ?? '', description: value?.description ?? '',
  });
  const button = (value: HomeButton | null | undefined): HomeButton => ({
    label: value?.label ?? '', link: value?.link ?? '/boutique',
  });
  return {
    popularTerms: (entry.popularTerms ?? []).map(button),
    homeIntro: {
      ...copy(entry.homeIntro),
      primaryButton: button(entry.homeIntro?.primaryButton),
      secondaryButton: button(entry.homeIntro?.secondaryButton),
    },
    heroSlides: (entry.heroSlides ?? []).map(slide => ({
      tone: slide.tone ?? 'sand', eyebrow: slide.eyebrow ?? '', title: slide.title ?? '',
      text: slide.text ?? '', button: button(slide.button), image: slide.image ?? null,
      alt: slide.alt ?? '', width: slide.width ?? 500, height: slide.height ?? 375, priority: slide.priority ?? false,
    })),
    reassuranceItems: (entry.reassuranceItems ?? []).map(item => ({ icon: item.icon ?? '', title: item.title ?? '', text: item.text ?? '' })),
    banner: { ...copy(entry.banner), button: button(entry.banner?.button), image: entry.banner?.image ?? null, alt: entry.banner?.alt ?? '' },
    categories: (entry.categories ?? []).map(toHomeCategory),
    flashProducts: (entry.flashProducts ?? []).map(toRelatedProduct),
    popularProducts: (entry.popularProducts ?? []).map(toRelatedProduct),
    bestSellers: (entry.bestSellers ?? []).map(toRelatedProduct),
    featuredProducts: (entry.featuredProducts ?? []).map(toRelatedProduct),
  };
}

function payload(form: HomeForm): Record<string, unknown> {
  const copy = (value: HomeCopy) => ({ eyebrow: value.eyebrow, title: value.title, description: value.description });
  // Le schéma Strapi refuse les espaces dans un lien : on les encode (ex. « ?q=Salles à Manger » → « ?q=Salles%20à%20Manger »).
  const button = (value: HomeButton) => ({ label: value.label, link: value.link.trim().replace(/\s+/g, '%20') });
  return {
    popularTerms: form.popularTerms.map(button),
    homeIntro: { ...copy(form.homeIntro), primaryButton: button(form.homeIntro.primaryButton), secondaryButton: button(form.homeIntro.secondaryButton) },
    heroSlides: form.heroSlides.map(slide => ({
      tone: slide.tone, eyebrow: slide.eyebrow, title: slide.title, text: slide.text,
      button: button(slide.button), image: slide.image?.id ?? null, alt: slide.alt,
      width: slide.width, height: slide.height, priority: slide.priority,
    })),
    reassuranceItems: form.reassuranceItems.map(item => ({ icon: item.icon, title: item.title, text: item.text })),
    banner: { ...copy(form.banner), button: button(form.banner.button), image: form.banner.image?.id ?? null, alt: form.banner.alt },
    categories: { set: form.categories.map(category => category.id) },
    flashProducts: { set: form.flashProducts.map(product => product.id) },
    popularProducts: { set: form.popularProducts.map(product => product.id) },
    bestSellers: { set: form.bestSellers.map(product => product.id) },
    featuredProducts: { set: form.featuredProducts.map(product => product.id) },
  };
}

export default function HomePage() {
  const [form, setForm] = useState<HomeForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getHome().then(response => {
      if (!active) return;
      setForm(formValues(response.data));
      setPublishedAt(response.meta?.publishedAt ?? response.data?.publishedAt ?? null);
      setLoadFailed(false);
      setDirty(false);
    }).catch(failure => {
      if (active) { setError(messageOf(failure)); setLoadFailed(true); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(update: (current: HomeForm) => HomeForm) {
    setForm(update);
    setDirty(true);
    setNotice('');
  }

  function accepted(response: HomeResponse) {
    if (!response.data) throw new Error('Home n’a pas été enregistré. Rechargez la page avant de réessayer.');
    setForm(formValues(response.data));
    setPublishedAt(response.meta?.publishedAt ?? response.data.publishedAt ?? null);
    setDirty(false);
  }

  async function persist(publish: boolean) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    let draftSaved = false;
    try {
      accepted(await saveHome(payload(form)));
      draftSaved = true;
      if (publish) {
        accepted(await publishHome());
        setNotice('Page d’accueil publiée. Les changements sont visibles sur la boutique.');
      } else setNotice('Brouillon enregistré. La page publiée reste inchangée.');
    } catch (failure) {
      setError(publish && draftSaved
        ? `Brouillon enregistré, mais la publication a échoué. La version en ligne reste inchangée. ${messageOf(failure)}`
        : messageOf(failure));
    }
    finally { setBusy(false); }
  }

  async function upload(file: File, update: (current: HomeForm, image: HomeMedia) => HomeForm) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const image = await uploadHomeImage(file);
      change(current => update(current, image));
      setNotice('Image ajoutée à la médiathèque. Enregistrez le brouillon pour l’associer à la page.');
    } catch (failure) { setError(messageOf(failure)); }
    finally { setBusy(false); }
  }

  return <div className="page-content home-editor">
    <div className="page-heading">
      <div><h1>Page d’accueil</h1><p className="page-subtitle">Composez la vitrine de la boutique : textes, images et sélections de produits.</p></div>
      <span className="home-publication">{publishedAt ? 'Une version est publiée' : 'Pas encore publiée'}</span>
    </div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {notice && <div className="notice-success" role="status">{notice}</div>}
    {loading ? <div className="panel table-state" role="status">Chargement de la page d’accueil…</div>
      : loadFailed ? <button className="primary-button save-button" onClick={() => setRefresh(value => value + 1)}>Réessayer</button>
      : <form onSubmit={event => { event.preventDefault(); void persist(false); }}>
        <div className="home-savebar">
          <span>{dirty ? 'Modifications non enregistrées' : 'Brouillon chargé'}<small>Enregistrer ne modifie pas la version en ligne.</small></span>
          <div className="home-actions">
            <button type="submit" className="secondary-button" disabled={busy}>{busy ? 'Traitement…' : 'Enregistrer le brouillon'}</button>
            <button type="button" className="primary-button save-button" disabled={busy} onClick={() => {
              if (window.confirm('Enregistrer et publier cette page d’accueil sur la boutique ?')) void persist(true);
            }}>Enregistrer et publier</button>
          </div>
        </div>
        <fieldset className="home-editor-fields" disabled={busy}>
          <Section title={`Termes populaires (${form.popularTerms.length})`}>
            <p className="home-help">Ces liens s’affichent sous la recherche, après « Populaire : », dans cet ordre. Utilisez un lien relatif comme /boutique?cat=salon&amp;sub=canapes. Une liste vide masque les termes populaires.</p>
            {form.popularTerms.map((term, index) => <div className="home-repeatable" key={index}>
              <ItemActions title={term.label || `Terme ${index + 1}`} index={index} count={form.popularTerms.length}
                move={direction => change(current => ({ ...current, popularTerms: moved(current.popularTerms, index, direction) }))}
                remove={() => change(current => ({ ...current, popularTerms: current.popularTerms.filter((_, i) => i !== index) }))} />
              <ButtonFields title="Terme populaire" value={term} onChange={value => change(current => ({ ...current, popularTerms: current.popularTerms.map((item, i) => i === index ? value : item) }))} />
            </div>)}
            <button type="button" className="secondary-button" onClick={() => change(current => ({ ...current, popularTerms: [...current.popularTerms, emptyButton()] }))}><Plus size={16} /> Ajouter un terme</button>
          </Section>
          <Section title={`Nos catégories (${form.categories.length})`}>
            <HomeCategoriesPicker selected={form.categories} onChange={categories => change(current => ({ ...current, categories }))} />
          </Section>
          <Section title="Introduction" open>
            <CopyFields value={form.homeIntro} onChange={value => change(current => ({ ...current, homeIntro: { ...current.homeIntro, ...value } }))} />
            <ButtonFields title="Bouton principal" value={form.homeIntro.primaryButton} onChange={primaryButton => change(current => ({ ...current, homeIntro: { ...current.homeIntro, primaryButton } }))} />
            <ButtonFields title="Bouton secondaire" value={form.homeIntro.secondaryButton} onChange={secondaryButton => change(current => ({ ...current, homeIntro: { ...current.homeIntro, secondaryButton } }))} />
          </Section>
          <Section title={`Diaporama principal (${form.heroSlides.length})`} open>
            <p className="home-help">Les slides s’affichent dans cet ordre. Réservez le chargement prioritaire au premier visuel.</p>
            {form.heroSlides.map((slide, index) => <div className="home-repeatable" key={index}>
              <ItemActions title={slide.title || `Slide ${index + 1}`} index={index} count={form.heroSlides.length}
                move={direction => change(current => ({ ...current, heroSlides: moved(current.heroSlides, index, direction) }))}
                remove={() => change(current => ({ ...current, heroSlides: current.heroSlides.filter((_, i) => i !== index) }))} />
              <div className="form-section-fields">
                <label className="form-field"><span>Ambiance</span><select value={slide.tone} onChange={event => {
                  const tone = event.target.value;
                  if (tone === 'sand' || tone === 'clay' || tone === 'stone')
                    change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, tone } : item) }));
                }}><option value="sand">Sable</option><option value="clay">Argile</option><option value="stone">Pierre</option></select></label>
                {(['eyebrow', 'title', 'text', 'alt'] as const).map(name => <TextField key={name} label={{ eyebrow: 'Sur-titre', title: 'Titre', text: 'Description', alt: 'Texte alternatif' }[name]} value={slide[name]} maxLength={name === 'text' ? 1000 : name === 'alt' ? 250 : name === 'title' ? 200 : 120} multiline={name === 'text'}
                  onChange={value => change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, [name]: value } : item) }))} />)}
                {(['width', 'height'] as const).map(name => <label className="form-field" key={name}><span>{name === 'width' ? 'Largeur (px)' : 'Hauteur (px)'}</span><input type="number" min="1" step="1" value={slide[name] || ''} onChange={event => {
                  const value = Number(event.target.value);
                  change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, [name]: value } : item) }));
                }} /></label>)}
                <label className="checkbox-field"><input type="checkbox" checked={slide.priority} onChange={event => {
                  const priority = event.target.checked;
                  change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, priority } : item) }));
                }} /><span>Image prioritaire au chargement</span></label>
                <MediaField value={slide.image} onUpload={file => void upload(file, (current, image) => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, image, width: image.width, height: image.height } : item) }))}
                  onRemove={() => change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, image: null } : item) }))} />
              </div>
              <ButtonFields title="Bouton du slide" value={slide.button} onChange={button => change(current => ({ ...current, heroSlides: current.heroSlides.map((item, i) => i === index ? { ...item, button } : item) }))} />
            </div>)}
            <button type="button" className="secondary-button" onClick={() => change(current => ({ ...current, heroSlides: [...current.heroSlides, emptySlide()] }))}><Plus size={16} /> Ajouter un slide</button>
          </Section>
          <Section title={`Réassurance (${form.reassuranceItems.length})`}>
            {form.reassuranceItems.map((item, index) => <div className="home-repeatable" key={index}>
              <ItemActions title={item.title || `Engagement ${index + 1}`} index={index} count={form.reassuranceItems.length}
                move={direction => change(current => ({ ...current, reassuranceItems: moved(current.reassuranceItems, index, direction) }))}
                remove={() => change(current => ({ ...current, reassuranceItems: current.reassuranceItems.filter((_, i) => i !== index) }))} />
              <div className="form-section-fields">
                {(['icon', 'title', 'text'] as const).map(name => <TextField key={name} label={{ icon: 'Icône Tabler (ex. ti-truck-delivery)', title: 'Titre', text: 'Description' }[name]} value={item[name]} maxLength={name === 'text' ? 500 : name === 'title' ? 120 : 80} multiline={name === 'text'}
                  onChange={value => change(current => ({ ...current, reassuranceItems: current.reassuranceItems.map((entry, i) => i === index ? { ...entry, [name]: value } : entry) }))} />)}
              </div>
            </div>)}
            <button type="button" className="secondary-button" onClick={() => change(current => ({ ...current, reassuranceItems: [...current.reassuranceItems, { icon: 'ti-tools', title: '', text: '' }] }))}><Plus size={16} /> Ajouter un engagement</button>
          </Section>
          <Section title="Bannière">
            <CopyFields value={form.banner} onChange={value => change(current => ({ ...current, banner: { ...current.banner, ...value } }))} />
            <ButtonFields title="Bouton de la bannière" value={form.banner.button} onChange={button => change(current => ({ ...current, banner: { ...current.banner, button } }))} />
            <div className="form-section-fields">
              <TextField label="Texte alternatif (vide si décoratif)" value={form.banner.alt} maxLength={250} onChange={alt => change(current => ({ ...current, banner: { ...current.banner, alt } }))} />
              <MediaField value={form.banner.image} onUpload={file => void upload(file, (current, image) => ({ ...current, banner: { ...current.banner, image } }))}
                onRemove={() => change(current => ({ ...current, banner: { ...current.banner, image: null } }))} />
            </div>
          </Section>
          {(['flashProducts', 'popularProducts', 'bestSellers', 'featuredProducts'] as const).map(name => <Section key={name} title={{ flashProducts: 'Offres spéciales', popularProducts: 'Produits populaires', bestSellers: 'Meilleures ventes', featuredProducts: 'Produits spéciaux' }[name]}>
            <p className="home-help">Sélection manuelle dans le catalogue existant. Les produits inactifs, non publiés ou sans catégorie visible ne sont pas affichés sur la boutique.</p>
            <RelatedProductsPicker selected={form[name]} onChange={products => change(current => ({ ...current, [name]: products }))} />
          </Section>)}
        </fieldset>
      </form>}
  </div>;
}

function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="panel home-editor-section" open={open}><summary>{title}</summary><div className="home-section-body">{children}</div></details>;
}

function TextField({ label, value, onChange, maxLength, multiline = false }: {
  label: string; value: string; onChange: (value: string) => void; maxLength: number; multiline?: boolean;
}) {
  return <label className={`form-field ${multiline ? 'field-wide' : ''}`}><span>{label}</span>
    {multiline ? <textarea rows={3} maxLength={maxLength} value={value} onChange={event => onChange(event.target.value)} />
      : <input maxLength={maxLength} value={value} onChange={event => onChange(event.target.value)} />}</label>;
}

function CopyFields({ value, onChange }: { value: HomeCopy; onChange: (value: HomeCopy) => void }) {
  return <div className="form-section-fields">
    <TextField label="Sur-titre" value={value.eyebrow} maxLength={120} onChange={eyebrow => onChange({ ...value, eyebrow })} />
    <TextField label="Titre" value={value.title} maxLength={200} onChange={title => onChange({ ...value, title })} />
    <TextField label="Description" value={value.description} maxLength={1000} multiline onChange={description => onChange({ ...value, description })} />
  </div>;
}

function ButtonFields({ title, value, onChange }: { title: string; value: HomeButton; onChange: (value: HomeButton) => void }) {
  return <FormSection title={title}>
    <TextField label="Libellé" value={value.label} maxLength={80} onChange={label => onChange({ ...value, label })} />
    <TextField label="Lien (/boutique ou https://…)" value={value.link} maxLength={2048} onChange={link => onChange({ ...value, link })} />
  </FormSection>;
}

function MediaField({ value, onUpload, onRemove }: { value: HomeMedia | null; onUpload: (file: File) => void; onRemove: () => void }) {
  const [error, setError] = useState('');
  return <div className="home-media field-wide">
    <label className="form-field"><span>Image</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      setError('');
      if (!file) return;
      if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) { setError('Choisissez une image JPG, PNG, WebP, GIF ou AVIF.'); return; }
      onUpload(file);
    }} /></label>
    {value && <div className="home-media-preview"><img src={resolveImage(value.url)} alt="Image sélectionnée" /><button type="button" className="row-action row-action-delete" onClick={onRemove} aria-label="Retirer cette image"><Trash2 size={16} /></button></div>}
    <p className="home-help">L’image est envoyée à la médiathèque. La remplacer ou la retirer ici ne supprime pas le fichier partagé.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

function moved<T>(items: T[], index: number, direction: number): T[] {
  const next = [...items];
  const destination = index + direction;
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}

function ItemActions({ title, index, count, move, remove }: {
  title: string; index: number; count: number; move: (direction: number) => void; remove: () => void;
}) {
  return <div className="home-item-heading"><h3>{title}</h3><div className="home-actions">
    <button type="button" className="row-action" disabled={index === 0} onClick={() => move(-1)} aria-label={`Monter ${title}`}><ArrowUp size={16} /></button>
    <button type="button" className="row-action" disabled={index === count - 1} onClick={() => move(1)} aria-label={`Descendre ${title}`}><ArrowDown size={16} /></button>
    <button type="button" className="row-action row-action-delete" onClick={remove} aria-label={`Retirer ${title}`}><Trash2 size={16} /></button>
  </div></div>;
}
