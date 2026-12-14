import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  link?: string;
}

@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink],
  template: `
    <nav class="site-breadcrumb" [class.site-breadcrumb-mobile]="mobile()" aria-label="Fil d'ariane">
      <ol>
        @for (crumb of crumbs(); track $index) {
          @if (crumb.link) {
            <li><a [routerLink]="crumb.link">{{ crumb.label }}</a></li>
          } @else {
            <li aria-current="page">{{ crumb.label }}</li>
          }
        }
      </ol>
    </nav>
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumb {
  readonly crumbs = input.required<Crumb[]>();
  readonly mobile = input(false);
}
