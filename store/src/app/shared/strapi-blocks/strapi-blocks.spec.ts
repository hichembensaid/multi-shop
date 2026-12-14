import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { of } from 'rxjs';
import { API_CONFIG } from '../../core/api/api-config';
import { StrapiBlockNode } from '../../core/api/strapi.types';
import { CONTENT_PAGES } from '../../core/content-pages';
import { ContentApi } from '../../core/data/content.api';
import { StrapiBlocks } from './strapi-blocks';

async function render(nodes: StrapiBlockNode[], slugs: string[] = CONTENT_PAGES.map(page => page.slug)) {
  TestBed.configureTestingModule({
    imports: [StrapiBlocks],
    providers: [
      provideRouter([]), { provide: API_CONFIG, useValue: { apiUrl: '/api', mediaUrl: 'https://media.example.com' } },
      { provide: ContentApi, useValue: { pageSlugs: () => of(slugs) } },
    ],
  });
  const fixture = TestBed.createComponent(StrapiBlocks);
  fixture.componentRef.setInput('nodes', nodes);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('StrapiBlocks', () => {
  it('removes hidden CMS links, including absolute local URLs, without losing formatted labels', async () => {
    const root = await render([{ type: 'paragraph', children: [
      { type: 'link', url: '/cgv?from=aide#conditions', children: [{ type: 'text', text: 'Conditions', bold: true }] },
      { type: 'link', url: `${document.location.origin}/aide/`, children: [{ type: 'text', text: 'Aide' }] },
      { type: 'link', url: '/garantie', children: [{ type: 'text', text: 'Garantie' }] },
      { type: 'link', url: '/contact', children: [{ type: 'text', text: 'Contact' }] },
      { type: 'link', url: 'https://example.com/cgv', children: [{ type: 'text', text: 'Externe' }] },
    ] }], ['garantie']);
    expect([...root.querySelectorAll('a')].map(link => link.getAttribute('href')))
      .toEqual(['/garantie', '/contact', 'https://example.com/cgv']);
    expect(root.querySelector('.block-bold')?.textContent).toBe('Conditions');
    expect(root.textContent).toContain('Aide');
  });

  it('renders headings, formatted text, nested lists, quotes and code', async () => {
    const root = await render([
      ...[1, 2, 3, 4, 5, 6].map(level => ({ type: 'heading', level, children: [{ type: 'text', text: `Titre ${level}` }] })),
      { type: 'paragraph', children: [{ type: 'text', text: 'Mise en forme', bold: true, italic: true, underline: true, strikethrough: true }] },
      { type: 'list', format: 'ordered', children: [
        { type: 'list-item', children: [{ type: 'text', text: 'Premier' }, { type: 'list', format: 'unordered', children: [
          { type: 'list-item', children: [{ type: 'text', text: 'Enfant' }] },
        ] }] },
      ] },
      { type: 'quote', children: [{ type: 'text', text: 'Citation' }] },
      { type: 'code', children: [{ type: 'text', text: '<code>' }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'Inline', code: true }] },
    ]);
    for (const level of [1, 2, 3, 4, 5, 6]) expect(root.querySelector(`h${level}`)?.textContent).toContain(`Titre ${level}`);
    expect(root.querySelector('.block-bold.block-italic.block-underline.block-strike')?.textContent).toContain('Mise en forme');
    expect(root.querySelector('ol > li > ul > li')?.textContent).toContain('Enfant');
    expect(root.querySelector('blockquote')?.textContent).toContain('Citation');
    expect(root.querySelector('pre code')?.textContent).toContain('<code>');
    expect(root.querySelector('p code')?.textContent).toBe('Inline');
  });

  it('preserves local links with query strings and fragments, mail, phone and external links', async () => {
    const urls = ['/contact?depuis=aide#message', 'mailto:contact@example.com', 'tel:+21697603211', 'https://example.com', '#section'];
    const root = await render([{ type: 'paragraph', children: urls.map(url => ({
      type: 'link', url, children: [{ type: 'text', text: url }],
    })) }]);
    expect([...root.querySelectorAll('a')].map(link => link.getAttribute('href'))).toEqual(urls);
  });

  it('escapes content and omits unsafe link and media URLs', async () => {
    const root = await render([
      { type: 'paragraph', children: [
        { type: 'text', text: '<img src=x onerror=alert(1)>' },
        { type: 'link', url: 'javascript:alert(1)', children: [{ type: 'text', text: 'Lien refusé' }] },
        { type: 'link', url: '//evil.example.com', children: [{ type: 'text', text: 'Sans protocole' }] },
      ] },
      { type: 'image', image: { url: 'javascript:alert(1)' } },
    ]);
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(root.textContent).toContain('Lien refusé');
    expect(root.querySelector('img, a, script')).toBeNull();
  });

  it('renders images with the configured media origin, alternative text and caption', async () => {
    const root = await render([{ type: 'image', image: {
      url: '/uploads/meuble.jpg', alternativeText: 'Meuble en bois', caption: 'Notre atelier', width: 800, height: 600,
    } }]);
    expect(root.querySelector('img')?.getAttribute('src')).toBe('https://media.example.com/uploads/meuble.jpg');
    expect(root.querySelector('img')?.alt).toBe('Meuble en bois');
    expect(root.querySelector('figcaption')?.textContent).toBe('Notre atelier');
  });
});
