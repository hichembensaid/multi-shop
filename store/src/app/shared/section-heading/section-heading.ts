import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-section-heading',
  imports: [RouterLink],
  template: `
    <div class="section-heading d-flex align-items-end justify-content-between">
      <h2 [class]="'lart-section-title ' + titleClass()" [id]="headingId()">{{ title() }}</h2>
      @if (linkLabel()) {
        <a class="section-link" [routerLink]="linkTo()">{{ linkLabel() }}<i class="ti ti-arrow-right" aria-hidden="true"></i></a>
      }
      <ng-content />
    </div>
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionHeading {
  readonly title = input.required<string>();
  readonly headingId = input<string | null>(null);
  readonly titleClass = input('');
  readonly linkLabel = input('');
  readonly linkTo = input('/boutique');
}
