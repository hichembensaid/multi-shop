import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const STORAGE_KEY = 'theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  readonly isDark = signal(false);

  constructor() {
    const saved = this.read();
    if (saved === 'dark' || saved === 'light') {
      this.apply(saved === 'dark');
    }
  }

  setDark(dark: boolean): void {
    this.apply(dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Stockage indisponible : la préférence ne sera pas conservée.
    }
  }

  private apply(dark: boolean): void {
    this.isDark.set(dark);
    this.root.setAttribute('theme-color', dark ? 'dark' : 'light');
  }

  private read(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
