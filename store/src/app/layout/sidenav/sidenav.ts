import { ChangeDetectionStrategy, Component, effect, inject, model, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../core/data/categories.service';
import { ThemeService } from '../../core/theme.service';
import { categoryPath } from '../../core/storefront-paths';
import { CONTENT_PAGES } from '../../core/content-pages';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';

@Component({
  selector: 'app-sidenav',
  imports: [RouterLink],
  templateUrl: './sidenav.html',
  host: { style: 'display: contents', '(document:keydown.escape)': 'close()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidenav {
  protected readonly site = inject(SiteSettingsService);
  protected readonly pageLinks = inject(PageVisibilityService);
  protected readonly pages = CONTENT_PAGES;
  readonly open = model(false);

  protected readonly theme = inject(ThemeService);
  protected readonly categoryData = inject(CategoriesService);
  protected readonly expanded = signal<string | null>(null);
  protected readonly categoryPath = categoryPath;

  constructor() {
    effect(() => {
      if (this.open() && this.site.catalogEnabled()) untracked(() => this.categoryData.load());
    });
  }

  protected close(): void {
    this.open.set(false);
  }

  protected toggleCategory(slug: string): void {
    this.expanded.update((current) => (current === slug ? null : slug));
  }

  protected onThemeChange(event: Event): void {
    this.theme.setDark((event.target as HTMLInputElement).checked);
  }
}
