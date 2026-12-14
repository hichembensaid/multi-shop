import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { breadcrumbJsonLd, productJsonLd } from '../../core/seo-jsonld';
import { SiteSeoService } from '../../core/site-seo.service';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { StorefrontRouteData } from '../../core/storefront-resolver';
import { Product } from '../product/product';
import { Status } from '../status/status';
import { CategoryCatalog } from './category-catalog';
import { ShopCatalog } from './shop-catalog';

@Component({
  selector: 'app-storefront',
  imports: [CategoryCatalog, ShopCatalog, Product, Status],
  template: `
    @if (state(); as state) {
      @if (state.status === 'success') {
        @if (state.content.kind === 'category') {
          <app-category-catalog [content]="state.content" />
        } @else if (state.content.kind === 'shop') {
          <app-shop-catalog [content]="state.content" />
        } @else {
          <app-product [entry]="state.content.product" />
        }
      } @else if (state.error.kind === 'not-found') {
        <app-status />
      } @else {
        <main class="page-content-wrapper container py-5">
          <h1 class="h4">Chargement impossible</h1>
          <p role="alert">{{ state.error.message }}</p>
          <button class="btn btn-primary" type="button" (click)="retry()">Réessayer</button>
        </main>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Storefront {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SiteSeoService);
  private readonly settings = inject(SiteSettingsService);
  protected readonly state = toSignal(
    this.route.data.pipe(map((data) => data['storefront'] as StorefrontRouteData)),
  );
  private readonly searchTerm = toSignal(
    this.route.queryParamMap.pipe(map((params) => (params.get('q') ?? '').trim().slice(0, 100))),
    { initialValue: '' },
  );

  constructor() {
    effect((onCleanup) => {
      const state = this.state();
      if (!state) return;
      const product = state.status === 'success' && state.content.kind === 'product' ? state.content.product : undefined;
      const term = product ? '' : this.searchTerm();
      if (term) {
        const total = state.status === 'success' && state.content.kind !== 'product' ? state.content.pagination.total : null;
        const count = total === null ? '' : total > 0 ? ` ${total} produit${total > 1 ? 's' : ''} correspondent à votre recherche.` : ' Aucun produit trouvé.';
        onCleanup(this.seo.setPage({
          title: `Résultats pour « ${term} »`,
          description: `Résultats de recherche pour « ${term} » : découvrez notre sélection de produits.${count}`,
          // Les pages de recherche interne ne doivent pas être indexées (contenu dupliqué).
          robots: 'noindex, follow',
        }));
        return;
      }
      const content = state.status === 'success' ? state.content : undefined;
      const absolute = (url: string) => this.seo.absolute(url);
      const currentPath = this.router.url.split(/[?#]/)[0];
      const pageUrl = absolute(product?.url || currentPath);
      const crumbs = state.header.crumbs ?? [];
      const noindex = state.status === 'error';
      onCleanup(this.seo.setPage({
        title: product?.metaTitle || state.header.title,
        description: product?.metaDescription,
        image: product?.gallery[0] ?? product?.image,
        type: product ? 'product' : 'website',
        ...(noindex ? { robots: 'noindex, follow' } : {}),
        jsonLd: noindex ? [] : [
          content?.kind === 'product' ? productJsonLd(content, this.settings.currency(), pageUrl, absolute) : null,
          breadcrumbJsonLd(crumbs, pageUrl, absolute),
        ],
      }));
    });
  }

  protected retry(): void {
    void this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' });
  }
}
