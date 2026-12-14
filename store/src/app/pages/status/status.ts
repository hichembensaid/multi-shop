import { ChangeDetectionStrategy, Component, inject, RESPONSE_INIT } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SiteSettingsService } from '../../core/data/site-settings.service';

/** Page d'état (404, hors ligne), pilotée par `data.status` dans la route. */
@Component({
  selector: 'app-status',
  imports: [RouterLink],
  templateUrl: './status.html',
  host: { class: 'page-information page-contact page-content-wide', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Status {
  protected readonly site = inject(SiteSettingsService);
  private readonly status = inject(ActivatedRoute).snapshot.data['status'];
  protected readonly offline = this.status === 'offline';

  constructor() {
    // SSR : renvoie un vrai code HTTP 404 aux robots (pas un « soft 404 »).
    const responseInit = inject(RESPONSE_INIT, { optional: true });
    if (responseInit && this.status === 'not-found') responseInit.status = 404;
  }
  protected reload(): void {
    window.location.reload();
  }
}
