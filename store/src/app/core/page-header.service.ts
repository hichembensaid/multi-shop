import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HeaderConfig } from '../layout/header/header';

@Injectable({ providedIn: 'root' })
export class PageHeaderService {
  private readonly router = inject(Router);
  private readonly current = signal<{ url: string; config: HeaderConfig } | null>(null);
  readonly override = this.current.asReadonly();

  set(config: HeaderConfig): () => void {
    const entry = { url: this.router.url, config };
    this.current.set(entry);
    return () => {
      if (this.current() === entry) this.current.set(null);
    };
  }
}
