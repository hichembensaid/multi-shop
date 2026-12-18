import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CartService } from '../../core/cart.service';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { Breadcrumb, Crumb } from '../../shared/breadcrumb/breadcrumb';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { NavigationService } from '../../core/data/navigation.service';
import { toNavLinks } from '../nav-links';

export interface HeaderConfig {
  title: string;
  back: string;
  crumbs: Crumb[];
  filter?: boolean;
}

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, BrandLogo, Breadcrumb],
  templateUrl: './header.html',
  styles: `
    .mobile-header .page-heading { min-width: 0; flex: 1; }
    .mobile-header .page-heading h6 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mobile-header .back-button,
    .mobile-header .mobile-header-actions { flex-shrink: 0; }
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  protected readonly site = inject(SiteSettingsService);
  protected readonly pageLinks = inject(PageVisibilityService);
  /** Sans configuration : en-tête « logo » de l'accueil. */
  readonly config = input<HeaderConfig | null>(null);
  protected readonly cart = inject(CartService);
  readonly menuToggle = output<void>();
  readonly filterToggle = output<void>();

  protected readonly nav = inject(NavigationService);
  protected readonly links = computed(() => {
    const configured = this.nav.zone('desktop-nav');
    return configured ? toNavLinks(configured, this.site).map(l => ({ ...l, custom: true })) : this.navLinks.map(l => ({ ...l, custom: false }));
  });

  protected readonly navLinks = [
    { path: '/', label: 'Accueil', exact: true },
    { path: '/boutique', label: 'Boutique', exact: false },
    { path: '/blog', label: 'Blog', exact: false },
    { path: '/reservation', label: 'Réservation', exact: false },
    { path: '/a-propos', label: 'À propos', exact: false },
  ];
}
