import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';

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

  protected readonly universes = [
    { label: 'Séjours', cat: 'salon' },
    { label: 'Chambres à coucher', cat: 'chambre' },
    { label: 'Salles à manger', cat: 'salle-a-manger' },
    { label: 'Bureautique', cat: 'bureau' },
    { label: 'Cuisines', cat: null },
    { label: 'Rangement', cat: null },
  ];

  protected readonly shopLinks = [
    { label: 'Collection', path: '/boutique' },
    { label: 'Ventes flash', path: '/promotions' },
    { label: 'Le journal', path: '/blog' },
    { label: 'Mes favoris', path: '/favoris' },
    { label: 'Panier', path: '/panier' },
  ];

  protected readonly legalLinks = [
    { label: 'À propos', path: '/a-propos' },
    { label: 'CGV', path: '/cgv' },
    { label: 'Livraison et retours', path: '/livraison-retours' },
    { label: 'Garantie', path: '/garantie' },
    { label: 'Mentions légales', path: '/mentions-legales' },
    { label: 'Confidentialité', path: '/confidentialite' },
    { label: 'FAQ', path: '/aide' },
  ];

  protected readonly quickLinks = [
    { path: '/', icon: 'ti-home', label: 'Accueil', exact: true },
    { path: '/boutique', icon: 'ti-shopping-bag', label: 'Boutique', exact: false },
    { path: '/panier', icon: 'ti-basket', label: 'Panier', exact: false },
    { path: '/favoris', icon: 'ti-heart', label: 'Favoris', exact: false },
    { path: '/contact', icon: 'ti-message', label: 'Contact', exact: false },
  ];
}
