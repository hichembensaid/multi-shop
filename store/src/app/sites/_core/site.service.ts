import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, Injector, REQUEST, Type, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../core/api/api-config';
import { DEFAULT_VIEWS, resolveSite } from './registry';
import { SiteDefinition, SiteViewName } from './site.model';
import { SHARED_STYLES } from './shared-styles';
import { buildThemeCss, isHexColor } from './theme-css';

const DEFAULT_THEME_COLOR = '#3b5b7a';

interface SiteThemeResponse {
  data?: { slug?: string; name?: string; themeColor?: string | null; themeAccent?: string | null };
}

/** Détermine le site d'après l'hôte (requête SSR ou navigateur) et charge ses feuilles de style. */
@Injectable({ providedIn: 'root' })
export class SiteService {
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly injector = inject(Injector);

  readonly site: SiteDefinition = { ...resolveSite(
    this.request?.headers.get('x-forwarded-host') ?? this.request?.headers.get('host') ?? this.document.location?.host,
  ) };

  /** Au démarrage : résout une boutique créée depuis l'admin (hôte inconnu du registre), puis charge les styles. */
  async init(): Promise<void> {
    if (this.site.dynamic) await this.resolveDynamicSite();
    this.loadStyles();
    await this.loadCustomStyles();
  }

  /** CSS de refonte importée depuis l'admin : injectée en dernier pour surcharger les feuilles du dépôt. */
  private async loadCustomStyles(): Promise<void> {
    if (this.site.blank || this.document.head.querySelector('style[data-site-custom]')) return;
    try {
      const { apiUrl } = this.injector.get(API_CONFIG);
      const { data } = await firstValueFrom(this.injector.get(HttpClient).get<{ data?: { css?: string } }>(`${apiUrl}/site-styles`));
      if (!data?.css) return;
      const style = this.document.createElement('style');
      style.setAttribute('data-site-custom', '');
      style.textContent = data.css;
      this.document.head.appendChild(style);
    } catch {
      // Sans CSS importée, les feuilles du dépôt suffisent.
    }
  }

  /** L'API retrouve la boutique d'après l'hôte ; sans boutique active, le site reste vide. */
  private async resolveDynamicSite(): Promise<void> {
    try {
      const { apiUrl } = this.injector.get(API_CONFIG);
      const { data } = await firstValueFrom(this.injector.get(HttpClient).get<SiteThemeResponse>(`${apiUrl}/site-theme`));
      if (!data?.slug) throw new Error('Boutique introuvable');
      this.site.id = data.slug;
      if (isHexColor(data.themeColor)) this.site.theme = { primary: data.themeColor, accent: data.themeAccent };
    } catch {
      this.site.dynamic = false;
      this.site.blank = true;
    }
  }

  /** Jetons de design du site dynamique, générés depuis ses couleurs (valeurs validées en hexadécimal). */
  private applyTheme(): void {
    const head = this.document.head;
    if (head.querySelector('style[data-site-theme]')) return;
    const style = this.document.createElement('style');
    style.setAttribute('data-site-theme', '');
    style.textContent = buildThemeCss(this.site.theme ?? { primary: DEFAULT_THEME_COLOR });
    head.appendChild(style);
  }

  /** Variante du site pour cette vue, sinon la vue `default`. */
  loadView(name: SiteViewName): Promise<Type<unknown>> {
    return (this.site.views?.[name] ?? DEFAULT_VIEWS[name])();
  }

  /** Les liens rendus côté serveur sont conservés par le navigateur (pas de doublon). */
  loadStyles(): void {
    const head = this.document.head;
    this.document.documentElement.setAttribute('data-site', this.site.id);
    if (this.site.blank) return;
    if (this.site.dynamic) this.applyTheme();
    const own = this.site.dynamic ? [] : (this.site.styles ?? ['tokens.css']);
    const hrefs = [
      ...own.filter((file) => file === 'tokens.css').map((file) => `/sites/${this.site.id}/styles/${file}`),
      ...SHARED_STYLES.map((file) => `/sites/_shared/${file}`),
      ...own.filter((file) => file !== 'tokens.css').map((file) => `/sites/${this.site.id}/styles/${file}`),
    ];
    for (const href of hrefs) {
      if (head.querySelector(`link[rel="stylesheet"][href="${href}"]`)) continue;
      const link = this.document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      head.appendChild(link);
    }
  }
}
