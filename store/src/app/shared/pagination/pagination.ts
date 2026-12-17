import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageNumbers } from '../../core/catalog-query';

@Component({
  selector: 'app-pagination',
  imports: [RouterLink],
  template: `
    @if (last() > 1) {
      <nav class="catalog-pagination" aria-label="Pagination des produits">
        <ul>
          <li>
            @if (current() > 1) {
              <a class="catalog-page-link catalog-page-nav" [routerLink]="[]" [queryParams]="{ page: current() > 2 ? current() - 1 : null }" queryParamsHandling="merge" fragment="products-listing" rel="prev">Précédent</a>
            } @else {
              <span class="catalog-page-link catalog-page-nav is-disabled">Précédent</span>
            }
          </li>
          @for (page of pages(); track $index) {
            @if (page === null) {
              <li class="catalog-page-gap" aria-hidden="true">…</li>
            } @else {
              <li>
                @if (page === current()) {
                  <span class="catalog-page-link is-current" aria-current="page">{{ page }}</span>
                } @else {
                  <a class="catalog-page-link" [routerLink]="[]" [queryParams]="{ page: page > 1 ? page : null }" queryParamsHandling="merge" fragment="products-listing" [attr.aria-label]="'Page ' + page">{{ page }}</a>
                }
              </li>
            }
          }
          <li>
            @if (current() < last()) {
              <a class="catalog-page-link catalog-page-nav" [routerLink]="[]" [queryParams]="{ page: current() + 1 }" queryParamsHandling="merge" fragment="products-listing" rel="next">Suivant</a>
            } @else {
              <span class="catalog-page-link catalog-page-nav is-disabled">Suivant</span>
            }
          </li>
        </ul>
      </nav>
    }
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  readonly current = input.required<number>();
  readonly last = input.required<number>();

  protected readonly pages = computed(() => pageNumbers(this.current(), this.last()));
}
