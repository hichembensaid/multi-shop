import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SiteSettingsService } from '../../core/data/site-settings.service';

@Component({
  selector: 'app-brand-logo',
  template: `<img class="brand-logo" [src]="site.data()?.logo || 'assets/img/core-img/logo_small.png'" alt="" width="81" height="36">`,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandLogo {
  protected readonly site = inject(SiteSettingsService);
}
