import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageVisibilityService } from '../../core/data/page-visibility.service';

type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'todo' | 'tel' | 'mail' }
  | { kind: 'link'; text: string; to: string };

const TOKEN = /\{(todo|tel|mail|link)(?::([^|}]+)\|([^}]+))?\}/g;

export function parseRichText(source: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    if (match.index > last) {
      segments.push({ kind: 'text', text: source.slice(last, match.index) });
    }
    const kind = match[1] as 'todo' | 'tel' | 'mail' | 'link';
    segments.push(kind === 'link' ? { kind, to: match[2], text: match[3] } : { kind });
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    segments.push({ kind: 'text', text: source.slice(last) });
  }
  return segments;
}

/** Texte statique avec liens ({link:/chemin|libellé}, {tel}, {mail}, {todo}) : aucun HTML injecté. */
@Component({
  selector: 'app-rich-text',
  imports: [RouterLink],
  template: `@for (segment of segments(); track $index) {
    @switch (segment.kind) {
      @case ('text') {<ng-container>{{ $any(segment).text }}</ng-container>}
      @case ('todo') {<mark class="legal-todo">[à compléter]</mark>}
      @case ('tel') {<a href="tel:+21697603211">+216 97 603 211</a>}
      @case ('mail') {<a href="mailto:lart_du_meuble_rades&#64;yahoo.fr">lart_du_meuble_rades&#64;yahoo.fr</a>}
      @case ('link') {
        @if (pageLinks.isVisible($any(segment).to)) {<a [routerLink]="$any(segment).to">{{ $any(segment).text }}</a>}
        @else {<ng-container>{{ $any(segment).text }}</ng-container>}
      }
    }
  }`,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RichText {
  protected readonly pageLinks = inject(PageVisibilityService);
  readonly text = input.required<string>();
  protected readonly segments = computed(() => parseRichText(this.text()));
}
