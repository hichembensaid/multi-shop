import { Injectable, signal } from '@angular/core';

/** État d'interface partagé entre l'en-tête et les pages (ouverture du panneau de filtres). */
@Injectable({ providedIn: 'root' })
export class FilterPanel {
  readonly open = signal(false);

  toggle(): void {
    this.open.update((value) => !value);
  }
}
