import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

const THRESHOLD = 400;

@Component({
  selector: 'app-scroll-top',
  template: `
    <button class="scroll-top-btn" type="button" [hidden]="!visible()" aria-label="Remonter en haut de la page" (click)="scrollToTop()">
      <i class="ti ti-arrow-up" aria-hidden="true"></i>
    </button>
  `,
  host: { style: 'display: contents', '(window:scroll)': 'update()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScrollTop {
  protected readonly visible = signal(false);

  protected update(): void {
    this.visible.set(window.scrollY > THRESHOLD);
  }

  protected scrollToTop(): void {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
