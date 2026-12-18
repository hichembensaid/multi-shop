import { ChangeDetectionStrategy, Component, computed, effect, inject, model, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../core/data/categories.service';
import { ThemeService } from '../../core/theme.service';
import { categoryPath } from '../../core/storefront-paths';
import { CONTENT_PAGES } from '../../core/content-pages';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { NavigationService } from '../../core/data/navigation.service';
import { NavLink, toNavLinks } from '../nav-links';

type SidenavSection = { kind: 'catalog' } | { kind: 'links'; links: NavLink[] };

@Component({
  selector: 'app-sidenav',
  imports: [RouterLink],
  templateUrl: './sidenav.html',
  host: { style: 'display: contents', '(document:keydown.escape)': 'close()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidenav {
  protected readonly site = inject(SiteSettingsService);
  protected readonly pageLinks = inject(PageVisibilityService);
  protected readonly pages = CONTENT_PAGES;
  readonly open = model(false);

  protected readonly theme = inject(ThemeService);
  protected readonly categoryData = inject(CategoriesService);
  protected readonly expanded = signal<string | null>(null);
  protected readonly nav = inject(NavigationService);
  protected readonly categoryPath = categoryPath;

  /** Sections du menu : l'arbre du catalogue (comportement historique) ou des listes de liens. */
  protected readonly sections = computed<SidenavSection[]>(() => {
    const configured = this.nav.zone('sidenav');
    if (!configured) {
      return this.site.catalogEnabled() ? [{ kind: 'catalog' }] : [{ kind: 'links', links: this.defaultLinks() }];
    }
    const sections: SidenavSection[] = [];
    for (const entry of configured) {
      if (entry.type === 'system' && entry.key === 'catalog') {
        if (this.site.catalogEnabled()) sections.push({ kind: 'catalog' });
        continue;
      }
      const [link] = toNavLinks([entry], this.site);
      if (!link) continue;
      const last = sections.at(-1);
      if (last?.kind === 'links') last.links.push(link);
      else sections.push({ kind: 'links', links: [link] });
    }
    return sections;
  });
  protected readonly hasCatalog = computed(() => this.sections().some((section) => section.kind === 'catalog'));

  private readonly defaultLinks = computed<NavLink[]>(() => [
    { label: 'Accueil', path: '/', icon: 'ti-home', exact: true },
    ...(this.site.blogEnabled() ? [{ label: 'Blog', path: '/blog', icon: 'ti-news', exact: false }] : []),
    ...(this.site.reservationEnabled() ? [{ label: 'Réservation', path: '/reservation', icon: 'ti-calendar-event', exact: false }] : []),
    ...this.pages.filter(page => this.pageLinks.isVisible('/' + page.slug))
      .map(page => ({ label: page.title, path: '/' + page.slug, icon: 'ti-file-text', exact: false })),
    { label: 'Contact', path: '/contact', icon: 'ti-message', exact: false },
  ]);

  constructor() {
    effect(() => {
      if (this.open() && this.hasCatalog()) untracked(() => this.categoryData.load());
    });
  }

  protected close(): void {
    this.open.set(false);
  }

  protected toggleCategory(slug: string): void {
    this.expanded.update((current) => (current === slug ? null : slug));
  }

  protected onThemeChange(event: Event): void {
    this.theme.setDark((event.target as HTMLInputElement).checked);
  }
}
