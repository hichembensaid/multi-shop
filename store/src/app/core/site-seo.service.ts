import { DOCUMENT } from '@angular/common';
import { DestroyRef, effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SiteSettingsService } from './data/site-settings.service';
import { JsonLd } from './seo-jsonld';

/**
 * Origine publique du site (https://monsite.com), sans slash final.
 * Navigateur : `location.origin`. Serveur SSR : fournie par `SITE_URL` (voir app.config.server.ts).
 */
export const SITE_ORIGIN = new InjectionToken<string>('SITE_ORIGIN', {
  providedIn: 'root',
  factory: () => {
    try {
      return (inject(DOCUMENT).location?.origin ?? '').replace(/\/+$/, '');
    } catch {
      return '';
    }
  },
});

type PageMetadata = {
  title: string;
  description?: string;
  exactTitle?: boolean;
  robots?: string;
  /** Image de partage (chemin ou URL). */
  image?: string;
  /** Valeur `og:type` (website par défaut). */
  type?: 'website' | 'product' | 'article';
  /** Blocs JSON-LD supplémentaires de la page. */
  jsonLd?: (JsonLd | null)[];
};

const JSON_LD_ID = 'seo-jsonld';
/** Image de partage de repli quand ni la page ni les réglages du site n'en fournissent. */
const DEFAULT_SHARE_IMAGE = '/assets/img/core-img/logo_medium.png';

@Injectable({ providedIn: 'root' })
export class SiteSeoService {
  private readonly settings = inject(SiteSettingsService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly origin = inject(SITE_ORIGIN);
  private readonly routeTitle = signal('');
  private readonly routeUrl = signal('');
  private readonly page = signal<{ metadata: PageMetadata; scope: symbol } | null>(null);

  constructor() {
    const icons = Array.from(this.document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]'));
    const originalIcons = icons.map(icon => ({ icon, href: icon.getAttribute('href'), type: icon.getAttribute('type') }));
    let addedIcon: HTMLLinkElement | undefined;
    const restoreIcons = () => {
      addedIcon?.remove();
      addedIcon = undefined;
      for (const { icon, href, type } of originalIcons) {
        if (href !== null) icon.setAttribute('href', href);
        else icon.removeAttribute('href');
        if (type !== null) icon.setAttribute('type', type);
        else icon.removeAttribute('type');
      }
    };
    inject(DestroyRef).onDestroy(restoreIcons);
    effect(() => {
      const settings = this.settings.data();
      const page = this.page()?.metadata;
      const label = page?.title ?? this.routeTitle();
      const fullTitle = page?.exactTitle ? label
        : label ? [label, settings?.siteName].filter(Boolean).join(' | ')
          : settings?.metaTitle || settings?.siteName || 'Boutique';
      this.title.setTitle(fullTitle);
      const description = page?.description || settings?.metaDescription;
      if (description) this.meta.updateTag({ name: 'description', content: description });
      else this.meta.removeTag('name="description"');
      if (page?.robots) this.meta.updateTag({ name: 'robots', content: page.robots });
      else this.meta.removeTag('name="robots"');

      // Canonical + Open Graph + Twitter Card + JSON-LD.
      const noindex = !!page?.robots?.includes('noindex');
      const path = this.canonicalPath(this.routeUrl());
      const canonical = noindex || !path ? '' : this.absolute(path);
      this.setCanonical(canonical);
      const image = this.absolute(page?.image || settings?.logo || DEFAULT_SHARE_IMAGE);
      this.setProperty('og:site_name', settings?.siteName);
      this.setProperty('og:locale', 'fr_FR');
      this.setProperty('og:type', page?.type ?? 'website');
      this.setProperty('og:title', label || fullTitle);
      this.setProperty('og:description', description);
      this.setProperty('og:url', canonical);
      this.setProperty('og:image', image);
      this.setName('twitter:card', image ? 'summary_large_image' : 'summary');
      this.setName('twitter:title', label || fullTitle);
      this.setName('twitter:description', description);
      this.setName('twitter:image', image);
      this.setJsonLd([
        ...(path === '/' ? this.siteJsonLd(settings, this.absolute('/'), image) : []),
        ...(page?.jsonLd ?? []),
      ]);

      if (settings?.favicon) {
        if (!icons.length && !addedIcon) {
          addedIcon = this.document.createElement('link');
          addedIcon.rel = 'icon';
          this.document.head.appendChild(addedIcon);
        }
        for (const icon of addedIcon ? [addedIcon] : icons) {
          icon.href = settings.favicon;
          icon.removeAttribute('type');
        }
      } else {
        restoreIcons();
      }
    });
  }

  setRouteTitle(title: string, url = ''): void {
    this.routeTitle.set(title);
    this.routeUrl.set(url);
  }

  setPage(metadata: PageMetadata): () => void {
    const scope = Symbol();
    this.page.set({ metadata, scope });
    return () => {
      if (this.page()?.scope === scope) this.page.set(null);
    };
  }

  /** URL absolue à partir de l'origine publique du site (inchangée si l'origine est inconnue). */
  absolute(url: string): string {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    // Priorité à l'URL publique saisie dans l'admin (Paramètres), puis SITE_URL / origine du navigateur.
    const origin = this.settings.data()?.siteUrl || this.origin;
    if (!origin) return url;
    try {
      return new URL(url, `${origin}/`).href;
    } catch {
      return '';
    }
  }

  /** Chemin canonique : sans fragment ni paramètres de tri/filtre/recherche ; seule la pagination (page > 1) est conservée. */
  private canonicalPath(url: string): string {
    if (!url) return '';
    const parsed = new URL(url, 'http://local');
    const page = Number(parsed.searchParams.get('page'));
    const path = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname;
    return Number.isInteger(page) && page > 1 ? `${path}?page=${page}` : path;
  }

  private setCanonical(href: string): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private setProperty(property: string, content: string | undefined): void {
    if (content) this.meta.updateTag({ property, content }, `property="${property}"`);
    else this.meta.removeTag(`property="${property}"`);
  }

  private setName(name: string, content: string | undefined): void {
    if (content) this.meta.updateTag({ name, content }, `name="${name}"`);
    else this.meta.removeTag(`name="${name}"`);
  }

  private setJsonLd(blocks: (JsonLd | null)[]): void {
    const data = blocks.filter((block): block is JsonLd => !!block);
    let script = this.document.getElementById(JSON_LD_ID);
    if (!data.length) {
      script?.remove();
      return;
    }
    if (!script) {
      script = this.document.createElement('script');
      script.id = JSON_LD_ID;
      script.setAttribute('type', 'application/ld+json');
      this.document.head.appendChild(script);
    }
    // « < » échappé : empêche toute fermeture prématurée de la balise <script>.
    script.textContent = JSON.stringify(data.length === 1 ? data[0] : data).replace(/</g, '\\u003c');
  }

  private siteJsonLd(settings: ReturnType<SiteSettingsService['data']>, url: string, logo: string): JsonLd[] {
    if (!settings) return [];
    const sameAs = settings.socials.map(social => social.url).filter(Boolean);
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'FurnitureStore',
        name: settings.siteName,
        url,
        ...(logo ? { logo } : {}),
        ...(settings.email ? { email: settings.email } : {}),
        ...(settings.phone ? { telephone: settings.phone } : {}),
        ...(settings.address ? { address: { '@type': 'PostalAddress', streetAddress: settings.address } } : {}),
        ...(settings.openingHours ? { openingHours: settings.openingHours } : {}),
        ...(sameAs.length ? { sameAs } : {}),
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: settings.siteName,
        url,
        inLanguage: 'fr',
        // Recherche interne : éligible au champ de recherche dans les résultats Google.
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${url.replace(/\/+$/, '')}/boutique?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
    ];
  }
}

@Injectable()
export class SiteTitleStrategy extends TitleStrategy {
  private readonly seo = inject(SiteSeoService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.seo.setRouteTitle(this.buildTitle(snapshot) ?? '', snapshot.url);
  }
}

