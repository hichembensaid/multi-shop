import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { getSelectedShop, getSettings, getShopSlug } from '../../api';
import type { PageSection } from './types';

const FALLBACK_URL = (import.meta.env.VITE_STOREFRONT_URL as string | undefined) || 'http://localhost:4200';
const WIDTHS = [{ label: 'Ordinateur', width: '100%' }, { label: 'Tablette', width: '768px' }, { label: 'Mobile', width: '390px' }];

function originOf(url: unknown): string {
  try {
    return new URL(String(url)).origin;
  } catch {
    return '';
  }
}

function devOrigin(siteUrl: unknown, shopSlug: string | null): string {
  const own = originOf(siteUrl);
  if (own && new URL(own).hostname.endsWith('.localhost')) return own;
  const slug = getSelectedShop() || shopSlug;
  if (!slug) return '';
  const { protocol, port } = new URL(FALLBACK_URL);
  return `${protocol}//${slug}.localhost${port ? `:${port}` : ''}`;
}

// Aperçu fidèle : la vraie vitrine de la boutique (/__apercu) dans une iframe, alimentée par postMessage
// avec les blocs non enregistrés. L'adresse vient du champ « siteUrl » des paramètres, sinon VITE_STOREFRONT_URL.
export default function PagePreview({ title, sections, onClose }: { title: string; sections: PageSection[]; onClose: () => void }) {
  const [origin, setOrigin] = useState('');
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(WIDTHS[0].width);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getSettings(), import.meta.env.DEV ? getShopSlug().catch(() => null) : Promise.resolve(null)])
      // En développement, la vitrine locale n'est résolue que par un hôte `<slug>.localhost` (localhost seul = page vide).
      .then(([settings, slug]) => (import.meta.env.DEV ? devOrigin(settings.siteUrl, slug) : originOf(settings.siteUrl)) || originOf(FALLBACK_URL))
      .catch(() => originOf(FALLBACK_URL))
      .then((value) => { if (active) setOrigin(value); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!origin) return;
    const listener = (event: MessageEvent) => {
      if (event.origin === origin && event.source === frame.current?.contentWindow && event.data?.type === 'page-preview-ready') setReady(true);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [origin]);

  useEffect(() => {
    if (ready && origin) frame.current?.contentWindow?.postMessage({ type: 'page-preview', title, sections }, origin);
  }, [ready, origin, title, sections]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(<div className="pb-preview" role="dialog" aria-modal="true" aria-label="Aperçu de la page">
    <div className="pb-preview-bar">
      <strong>Aperçu</strong>
      <span className="pb-preview-sizes">
        {WIDTHS.map((size) => <button type="button" key={size.label} className={`secondary-button${width === size.width ? ' pb-size-active' : ''}`}
          aria-pressed={width === size.width} onClick={() => setWidth(size.width)}>{size.label}</button>)}
      </span>
      <button type="button" className="row-action" aria-label="Fermer l’aperçu" onClick={onClose}><X size={18} /></button>
    </div>
    <div className="pb-preview-stage">
      {origin
        ? <iframe ref={frame} title="Aperçu de la page" src={`${origin}/__apercu`} style={{ width }} />
        : <p className="home-help">Chargement…</p>}
      {origin && !ready && <p className="home-help pb-preview-hint">
        Connexion à la boutique ({origin}). Si rien ne s’affiche, vérifiez l’adresse du site dans les paramètres et que l’origine de l’admin est autorisée côté boutique.
      </p>}
    </div>
  </div>, document.body);
}
