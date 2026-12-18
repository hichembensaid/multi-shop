import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ContentApi } from './content.api';

export type NavZone = 'desktop-nav' | 'footer-nav' | 'sidenav' | 'footer-bottom';
export type SystemKey = 'home' | 'catalog' | 'blog' | 'booking' | 'contact';
export type NavEntry = { type: 'page'; title: string; url: string } | { type: 'system'; key: SystemKey };
/** Une zone absente n'est pas configurée : le composant conserve son menu par défaut. */
export type NavigationZones = Partial<Record<NavZone, NavEntry[]>>;

@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly api = inject(ContentApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = signal<NavigationZones>({});

  constructor() {
    this.refresh();
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.refresh());
  }

  /** Entrées configurées de la zone, ou `null` pour conserver le menu par défaut. */
  zone(name: NavZone): NavEntry[] | null {
    return this.state()[name] ?? null;
  }

  refresh(): void {
    // Une erreur conserve la dernière configuration connue, sinon les menus par défaut.
    this.api.navigation().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: zones => this.state.set(zones && typeof zones === 'object' ? zones : {}),
      error: () => undefined,
    });
  }
}
