import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, PLATFORM_ID, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { API_CONFIG } from '../../core/api/api-config';
import { PageSection, mediaUrl } from '../../core/api/strapi-mappers';
import { StrapiBlockNode } from '../../core/api/strapi.types';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { StrapiBlocks } from '../strapi-blocks/strapi-blocks';

type Item = Record<string, unknown>;

/** Rendu des blocs de page, communs à tous les sites ; le thème vient des tokens du site. */
@Component({
  selector: 'app-page-sections',
  imports: [NgTemplateOutlet, RouterLink, StrapiBlocks],
  templateUrl: './page-sections.html',
  styleUrl: './page-sections.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageSections {
  readonly sections = input.required<PageSection[]>();
  private readonly config = inject(API_CONFIG);
  private readonly router = inject(Router);
  private readonly pageLinks = inject(PageVisibilityService);
  private readonly activeTabs = signal<Record<string, number>>({});
  private readonly activeSlides = signal<Record<string, number>>({});
  private paused = false;

  constructor() {
    const platformId = inject(PLATFORM_ID);
    effect(onCleanup => {
      if (!isPlatformBrowser(platformId) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const timers = this.sections()
        .filter(section => section.type === 'slider' && section.data['autoplay'] === true)
        .map(section => {
          const seconds = this.number(section.data, 'interval', 5, 2, 30);
          const count = this.items(section.data, 'slides').length;
          return setInterval(() => { if (!this.paused && count > 1) this.moveSlide(section.id, count, 1); }, seconds * 1000);
        });
      onCleanup(() => timers.forEach(clearInterval));
    });
  }

  protected activeSlide(id: string, count: number): number {
    return Math.min(this.activeSlides()[id] ?? 0, Math.max(0, count - 1));
  }

  protected moveSlide(id: string, count: number, delta: number): void {
    const next = (this.activeSlide(id, count) + delta + count) % count;
    this.activeSlides.update(current => ({ ...current, [id]: next }));
  }

  protected pause(value: boolean): void {
    this.paused = value;
  }

  protected rating(item: Item): number {
    return Math.round(this.number(item, 'rating', 5, 1, 5));
  }

  protected activeTab(id: string, count: number): number {
    return Math.min(this.activeTabs()[id] ?? 0, Math.max(0, count - 1));
  }

  protected selectTab(id: string, index: number): void {
    this.activeTabs.update(current => ({ ...current, [id]: index }));
  }

  protected onTabKey(event: KeyboardEvent, id: string, count: number): void {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
      : step === undefined ? null : (this.activeTab(id, count) + step + count) % count;
    if (target === null || !count) return;
    event.preventDefault();
    this.selectTab(id, target);
    queueMicrotask(() => (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus());
  }

  protected text(data: Item, key: string): string {
    const value = data[key];
    return typeof value === 'string' ? value : '';
  }

  protected number(data: Item, key: string, fallback: number, min: number, max: number): number {
    const value = Number(data[key]);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  }

  protected items(data: Item, key: string): Item[] {
    const value = data[key];
    return Array.isArray(value) ? value.filter((item): item is Item => !!item && typeof item === 'object') : [];
  }

  protected richText(data: Item, key: string): StrapiBlockNode[] {
    const value = data[key];
    return Array.isArray(value) ? (value as StrapiBlockNode[]) : [];
  }

  protected image(url: unknown): string {
    return typeof url === 'string' ? mediaUrl(url, this.config.mediaUrl) : '';
  }

  protected internalLink(url: unknown) {
    return typeof url === 'string' && /^\/(?!\/)/.test(url) && this.pageLinks.isVisible(url) ? this.router.parseUrl(url) : null;
  }

  protected externalLink(url: unknown): string | null {
    return typeof url === 'string' && /^(https?:\/\/|mailto:|tel:|#)/i.test(url) ? url : null;
  }
}
