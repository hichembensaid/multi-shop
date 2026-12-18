import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { NavigationService } from '../../core/data/navigation.service';
import { toNavLinks } from '../nav-links';
import { SiteService } from '../../sites/_core/site.service';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, RouterLinkActive, BrandLogo],
  templateUrl: './footer.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  protected readonly site = inject(SiteSettingsService);
  protected readonly pageLinks = inject(PageVisibilityService);
  private readonly siteConfig = inject(SiteService).site.config ?? {};

  protected readonly intro = computed(() =>
    this.site.data()?.footerText ||
    (this.siteConfig.footerIntro ?? ''));

  protected readonly shopLinks = computed(() => {
    const catalog = this.site.catalogEnabled();
    return [
      ...(catalog ? [{ label: 'Collection', path: '/boutique' }, { label: 'Ventes flash', path: '/promotions' }] : []),
      ...(this.site.blogEnabled() ? [{ label: 'Le journal', path: '/blog' }] : []),
      ...(this.site.reservationEnabled() ? [{ label: 'Prendre rendez-vous', path: '/reservation' }] : []),
      ...(catalog ? [{ label: 'Mes favoris', path: '/favoris' }, { label: 'Panier', path: '/panier' }] : []),
    ];
  });

  protected readonly nav = inject(NavigationService);

  private readonly defaultLegalLinks = [
    { label: 'À propos', path: '/a-propos' },
    { label: 'CGV', path: '/cgv' },
    { label: 'Livraison et retours', path: '/livraison-retours' },
    { label: 'Garantie', path: '/garantie' },
    { label: 'Mentions légales', path: '/mentions-legales' },
    { label: 'Confidentialité', path: '/confidentialite' },
    { label: 'FAQ', path: '/aide' },
  ];

  protected readonly legalLinks = computed(() => {
    const configured = this.nav.zone('footer-bottom');
    return configured
      ? toNavLinks(configured, this.site).map(l => ({ label: l.label, path: l.path, custom: true }))
      : this.defaultLegalLinks.map(l => ({ ...l, custom: false }));
  });

  protected readonly quickLinks = computed(() => {
    const configured = this.nav.zone('footer-nav');
    if (configured) {
      return toNavLinks(configured, this.site).flatMap(link => link.path === '/boutique'
        ? [link,
          { path: '/panier', icon: 'ti-basket', label: 'Panier', exact: false },
          { path: '/favoris', icon: 'ti-heart', label: 'Favoris', exact: false }]
        : [link]);
    }
    const catalog = this.site.catalogEnabled();
    return [
      { path: '/', icon: 'ti-home', label: 'Accueil', exact: true },
      ...(catalog ? [
        { path: '/boutique', icon: 'ti-shopping-bag', label: 'Boutique', exact: false },
        { path: '/panier', icon: 'ti-basket', label: 'Panier', exact: false },
        { path: '/favoris', icon: 'ti-heart', label: 'Favoris', exact: false },
      ] : []),
      { path: '/contact', icon: 'ti-message', label: 'Contact', exact: false },
    ];
  });
}
