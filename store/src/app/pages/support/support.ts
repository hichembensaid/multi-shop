import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FAQ_GROUPS } from '../../data/faq';

@Component({
  selector: 'app-support',
  imports: [RouterLink],
  templateUrl: './support.html',
  host: { class: 'page-information page-support', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Support {
  protected readonly groups = FAQ_GROUPS;
  // Une seule question ouverte par groupe (comportement de l'accordéon Bootstrap d'origine).
  protected readonly opened = signal<Record<number, number | null>>({});

  protected toggle(group: number, item: number): void {
    this.opened.update((state) => ({ ...state, [group]: state[group] === item ? null : item }));
  }
}
