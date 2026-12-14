import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  templateUrl: './about.html',
  host: { class: 'page-information page-about-us page-legal', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class About {}
