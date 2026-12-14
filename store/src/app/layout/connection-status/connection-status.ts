import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnDestroy, PLATFORM_ID, signal } from '@angular/core';

@Component({
  selector: 'app-connection-status',
  template: `
    <div
      class="internet-connection-status"
      id="internetStatus"
      role="status"
      [style.display]="visible() ? 'block' : 'none'"
      [style.background-color]="online() ? '#00b894' : '#ea4c62'"
    >{{ online() ? 'Votre connexion internet est rétablie' : 'Oups ! Aucune connexion internet.' }}</div>
  `,
  host: { style: 'display: contents', '(window:online)': 'setOnline(true)', '(window:offline)': 'setOnline(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionStatus implements OnDestroy {
  private readonly isOnline = !isPlatformBrowser(inject(PLATFORM_ID)) || navigator.onLine;
  protected readonly online = signal(this.isOnline);
  protected readonly visible = signal(!this.isOnline);
  private hideTimer?: ReturnType<typeof setTimeout>;

  protected setOnline(online: boolean): void {
    clearTimeout(this.hideTimer);
    this.online.set(online);
    this.visible.set(true);
    if (online) {
      this.hideTimer = setTimeout(() => this.visible.set(false), 5000);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.hideTimer);
  }
}
