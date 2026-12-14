import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { API_CONFIG } from '../../core/api/api-config';
import { mediaUrl } from '../../core/api/strapi-mappers';
import { StrapiBlockNode } from '../../core/api/strapi.types';
import { PageVisibilityService } from '../../core/data/page-visibility.service';

@Component({
  selector: 'app-strapi-blocks',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './strapi-blocks.html',
  styles: `
    :host { display: contents; }
    .block-text { white-space: pre-wrap; }
    .block-bold { font-weight: 700; }
    .block-italic { font-style: italic; }
    .block-underline { text-decoration: underline; }
    .block-strike { text-decoration: line-through; }
    .block-underline.block-strike { text-decoration: underline line-through; }
    h1 { font-size: 1.25rem; }
    h2 { font-size: 1rem; }
    h3 { font-size: .95rem; }
    h4, h5, h6 { font-size: .9rem; }
    ol { list-style: decimal; padding-inline-start: 1.25rem; }
    figure img { max-width: 100%; height: auto; }
    figcaption { font-size: .875rem; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    blockquote { border-inline-start: 3px solid var(--color-primary); padding-inline-start: 1rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StrapiBlocks {
  protected readonly pageLinks = inject(PageVisibilityService);
  readonly nodes = input.required<StrapiBlockNode[]>();
  private readonly config = inject(API_CONFIG);
  private readonly router = inject(Router);

  protected internalLink(url?: string) {
    return url && /^\/(?!\/)/.test(url) ? this.router.parseUrl(url) : null;
  }

  protected externalLink(url?: string): string | null {
    return url && /^(https?:\/\/|mailto:|tel:|#)/i.test(url) ? url : null;
  }

  protected imageUrl(node: StrapiBlockNode): string {
    return mediaUrl(node.image?.url, this.config.mediaUrl);
  }
}
