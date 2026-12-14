import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';

const pad = (value: number) => String(value).padStart(2, '0');

@Component({
  selector: 'app-countdown',
  template: `
    <ul [class]="cssClass()">
      <li><span class="days">{{ parts().days }}</span>d</li>
      <li><span class="hours">{{ parts().hours }}</span>h</li>
      <li><span class="minutes">{{ parts().minutes }}</span>m</li>
      <li><span class="seconds">{{ parts().seconds }}</span>s</li>
    </ul>
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Countdown {
  /** Date de fin au format ISO (ex. 2027-12-31T14:21:59). */
  readonly date = input.required<string>();
  readonly cssClass = input('');

  private readonly now = signal(Date.now());

  protected readonly parts = computed(() => {
    const remaining = Math.max(0, Math.floor((new Date(this.date()).getTime() - this.now()) / 1000));
    return {
      days: pad(Math.floor(remaining / 86400)),
      hours: pad(Math.floor((remaining % 86400) / 3600)),
      minutes: pad(Math.floor((remaining % 3600) / 60)),
      seconds: pad(remaining % 60),
    };
  });

  constructor() {
    interval(1000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.now.set(Date.now()));
  }
}
