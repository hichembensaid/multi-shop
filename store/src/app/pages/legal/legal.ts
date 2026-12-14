import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { LEGAL_DOCUMENTS } from '../../data/legal';
import { RichText } from '../../shared/rich-text/rich-text';

/** Page d'information légale générique : le contenu est choisi par `data.legal` dans la route. */
@Component({
  selector: 'app-legal',
  imports: [RichText],
  templateUrl: './legal.html',
  host: { class: 'page-information page-privacy-policy page-legal', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Legal {
  protected readonly document = toSignal(
    inject(ActivatedRoute).data.pipe(map((data) => LEGAL_DOCUMENTS[data['legal']])),
    { requireSync: true },
  );
}
