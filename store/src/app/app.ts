import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { FilterPanel } from './core/filter-panel';
import { PageHeaderService } from './core/page-header.service';
import { ThemeService } from './core/theme.service';
import { StorefrontRouteData } from './core/storefront-resolver';
import { ConnectionStatus } from './layout/connection-status/connection-status';
import { AnnouncementBar } from './layout/announcement-bar/announcement-bar';
import { SiteView } from './sites/_core/site-view';
import { SiteService } from './sites/_core/site.service';
import { Header, HeaderConfig } from './layout/header/header';
import { ScrollTop } from './layout/scroll-top/scroll-top';
import { Sidenav } from './layout/sidenav/sidenav';
import { SiteSettingsService } from './core/data/site-settings.service';
import { SiteSeoService } from './core/site-seo.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Sidenav, SiteView, ScrollTop, ConnectionStatus, AnnouncementBar],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);
  protected readonly filterPanel = inject(FilterPanel);
  protected readonly menuOpen = signal(false);
  protected readonly blank = !!inject(SiteService).site.blank;

  /** Configuration de l'en-tête déclarée dans `data.header` de la route active. */
  private readonly pageHeader = inject(PageHeaderService);
  private readonly routeHeader = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.findHeaderConfig(this.router.routerState.snapshot.root)),
    ),
    { initialValue: null },
  );
  protected readonly headerConfig = computed(() => {
    const fallback = this.routeHeader();
    const override = this.pageHeader.override();
    return override?.url === this.router.url ? override.config : fallback;
  });

  constructor() {
    // Instancie le service pour restaurer le thème enregistré dès le démarrage.
    inject(ThemeService);
    if (this.blank) return;
    inject(SiteSeoService);
    inject(SiteSettingsService).load();
  }

  private findHeaderConfig(route: ActivatedRouteSnapshot): HeaderConfig | null {
    let current: ActivatedRouteSnapshot | null = route;
    let config: HeaderConfig | null = null;
    while (current) {
      const storefront = current.data['storefront'] as StorefrontRouteData | undefined;
      config = storefront?.header ?? (current.data['header'] as HeaderConfig | undefined) ?? config;
      current = current.firstChild;
    }
    return config;
  }
}
