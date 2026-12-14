import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { HomeButton } from '../../core/models/home';

@Component({
  selector: 'app-search-form',
  imports: [RouterLink],
  templateUrl: './search-form.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchForm {
  readonly showSuggestions = input(false);
  readonly suggestions = input<readonly HomeButton[]>([]);
  readonly value = input('');
  protected readonly router = inject(Router);

  protected onSubmit(event: Event, term: string): void {
    event.preventDefault();
    const q = term.trim();
    void this.router.navigate(['/boutique'], { queryParams: q ? { q } : {} });
  }
}
