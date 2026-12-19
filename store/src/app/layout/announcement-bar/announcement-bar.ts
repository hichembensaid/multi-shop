import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, PLATFORM_ID, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { StrapiClient } from '../../core/api/strapi-client';

interface Announcement {
  message: string;
  linkLabel: string;
  linkUrl: string;
  tone: 'info' | 'promo' | 'alert';
  dismissible: boolean;
}

const TONES = ['info', 'promo', 'alert'];
const STORAGE_KEY = 'announcement-dismissed';

function parse(data: unknown): Announcement | null {
  const bar = (data as { announcement?: Record<string, unknown> } | null)?.announcement;
  if (!bar || typeof bar['message'] !== 'string' || !bar['message']) return null;
  const text = (key: string) => (typeof bar[key] === 'string' ? (bar[key] as string) : '');
  return {
    message: text('message'),
    linkLabel: text('linkLabel'),
    linkUrl: text('linkUrl'),
    tone: TONES.includes(text('tone')) ? (text('tone') as Announcement['tone']) : 'info',
    dismissible: bar['dismissible'] === true,
  };
}

/** Bandeau d'annonce global de la boutique, configuré dans l'admin (Mise en page). */
@Component({
  selector: 'app-announcement-bar',
  imports: [RouterLink],
  template: `
    @if (bar(); as bar) {
      <div class="announcement-bar" [class]="'announcement-bar announcement-' + bar.tone" role="region" aria-label="Annonce">
        <p>
          {{ bar.message }}
          @if (bar.linkLabel && bar.linkUrl) {
            @if (internal(bar.linkUrl)) {
              <a [routerLink]="bar.linkUrl">{{ bar.linkLabel }}</a>
            } @else {
              <a [href]="bar.linkUrl" rel="noopener">{{ bar.linkLabel }}</a>
            }
          }
        </p>
        @if (bar.dismissible) {
          <button type="button" class="announcement-close" aria-label="Fermer l'annonce" (click)="dismiss(bar.message)">×</button>
        }
      </div>
    }
  `,
  styleUrl: './announcement-bar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnnouncementBar {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dismissed = signal(this.browser ? this.read() : '');
  private readonly loaded = toSignal(
    inject(StrapiClient).one<unknown>('layout').pipe(map(parse), catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly bar = computed(() => {
    const bar = this.loaded();
    return bar && !(bar.dismissible && this.dismissed() === bar.message) ? bar : null;
  });

  constructor() {
    if (!this.browser) return;
    // Le bandeau est fixe : sa hauteur décale l'en-tête fixe et le contenu (variable CSS --announcement-height).
    const root = this.doc.documentElement;
    const update = () => root.style.setProperty('--announcement-height', `${this.host.nativeElement.firstElementChild?.getBoundingClientRect().height ?? 0}px`);
    const observer = new ResizeObserver(update);
    effect(() => {
      this.bar();
      queueMicrotask(() => {
        observer.disconnect();
        const el = this.host.nativeElement.firstElementChild;
        if (el) observer.observe(el);
        update();
      });
    });
    inject(DestroyRef).onDestroy(() => { observer.disconnect(); root.style.removeProperty('--announcement-height'); });
  }

  protected internal(url: string): boolean {
    return url.startsWith('/') && !url.startsWith('//');
  }

  protected dismiss(message: string): void {
    this.dismissed.set(message);
    try { sessionStorage.setItem(STORAGE_KEY, message); } catch { /* stockage indisponible : fermeture limitée à la page */ }
  }

  private read(): string {
    try { return sessionStorage.getItem(STORAGE_KEY) ?? ''; } catch { return ''; }
  }
}
