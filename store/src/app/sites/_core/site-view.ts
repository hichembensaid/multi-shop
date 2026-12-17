import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, PendingTasks, Type, inject, input, signal } from '@angular/core';
import { SiteService } from './site.service';
import { SiteViewName } from './site.model';

/** Affiche la variante du site courante pour une vue (ex. footer), avec repli sur `default`. */
@Component({
  selector: 'app-site-view',
  imports: [NgComponentOutlet],
  template: `@if (component(); as view) { <ng-container *ngComponentOutlet="view" /> }`,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteView implements OnInit {
  readonly name = input.required<SiteViewName>();
  private readonly site = inject(SiteService);
  private readonly pending = inject(PendingTasks);
  protected readonly component = signal<Type<unknown> | null>(null);

  ngOnInit(): void {
    // PendingTasks : le SSR attend la fin du chargement avant de sérialiser la page.
    void this.pending.run(async () => this.component.set(await this.site.loadView(this.name())));
  }
}
