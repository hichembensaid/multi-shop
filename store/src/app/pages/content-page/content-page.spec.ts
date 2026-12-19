import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import { ApiError } from '../../core/api/api-error';
import { StaticPage } from '../../core/api/strapi-mappers';
import { ContentApi } from '../../core/data/content.api';
import { CONTENT_PAGES } from '../../core/content-pages';
import { ContentPage } from './content-page';

const content = (slug: string): StaticPage => ({
  slug, title: `Page ${slug}`, sections: [],
  content: [
    { type: 'heading', level: 1, children: [{ type: 'text', text: `Titre API ${slug}` }] },
    { type: 'paragraph', children: [{ type: 'text', text: `Contenu API ${slug}`, bold: true }] },
  ],
  metaTitle: `SEO ${slug} | L'Art du Meuble Office`, metaDescription: `Description ${slug}`,
});

describe('ContentPage API routes', () => {
  const page = vi.fn<ContentApi['page']>();
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    page.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), {
        provide: ContentApi, useValue: { page, pageSlugs: () => of(CONTENT_PAGES.map(page => page.slug)) },
      }],
    });
    harness = await RouterTestingHarness.create();
  });

  it.each(['a-propos', 'aide', 'confidentialite', 'mentions-legales', 'garantie', 'livraison-retours', 'cgv'])(
    'loads /%s from ContentApi with its metadata and formatted blocks', async slug => {
      page.mockReturnValue(of(content(slug)));
      await harness.navigateByUrl(`/${slug}`, ContentPage);
      expect(page).toHaveBeenCalledWith(slug);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(`Titre API ${slug}`);
      expect(harness.routeNativeElement?.querySelectorAll('h1')).toHaveLength(1);
      expect(harness.routeNativeElement?.querySelector('.block-bold')?.textContent).toContain(`Contenu API ${slug}`);
      expect(TestBed.inject(Title).getTitle()).toBe(content(slug).metaTitle);
      expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe(`Description ${slug}`);
    },
  );

  it('renders page sections instead of the legacy content when present', async () => {
    page.mockReturnValue(of({
      ...content('a-propos'),
      sections: [{ id: 's1', type: 'richtext', data: { content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Bloc un', bold: true }] }] } }],
    }));
    await harness.navigateByUrl('/a-propos', ContentPage);
    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).toContain('Bloc un');
    expect(text).not.toContain('Contenu API a-propos');
    expect(harness.routeNativeElement?.querySelectorAll('h1')).toHaveLength(1);
  });

  it('shows loading and empty content without falling back to the static texts', async () => {
    const response = new Subject<StaticPage>();
    page.mockReturnValue(response);
    await harness.navigateByUrl('/a-propos', ContentPage);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent).toContain('Chargement');
    expect(harness.routeNativeElement?.textContent).not.toContain('Notre boutique');
    response.next({ slug: 'a-propos', title: 'Page vide', content: [], sections: [] });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Page vide');
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBeNull();
  });

  it('shows a real not-found page for missing or inactive content', async () => {
    page.mockReturnValue(throwError(() => new ApiError('not-found', 404, 'Contenu introuvable.')));
    await harness.navigateByUrl('/cgv', ContentPage);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('introuvable');
    expect(harness.routeNativeElement?.textContent).not.toContain('Les présentes conditions');
  });

  it('surfaces API errors and retries without leaving the current page', async () => {
    page.mockReturnValue(throwError(() => new ApiError('server', 503, 'Service indisponible')));
    await harness.navigateByUrl('/garantie', ContentPage);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain('indisponible');
    page.mockReturnValue(of(content('garantie')));
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button')?.click();
    harness.detectChanges();
    expect(page).toHaveBeenCalledTimes(2);
    expect(harness.routeNativeElement?.textContent).toContain('Contenu API garantie');
  });

  it('cancels the previous request and loads the next route without stale content', async () => {
    const previous = new Subject<StaticPage>();
    page.mockReturnValue(previous);
    await harness.navigateByUrl('/a-propos', ContentPage);
    page.mockReturnValue(of(content('cgv')));
    await harness.navigateByUrl('/cgv', ContentPage);
    expect(previous.observed).toBe(false);
    previous.next(content('a-propos'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Contenu API cgv');
    expect(harness.routeNativeElement?.textContent).not.toContain('Contenu API a-propos');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Description cgv');
  });

  it('keeps API-backed FAQ answers collapsible and preserves the surrounding content', async () => {
    page.mockReturnValue(of({
      ...content('aide'),
      content: [
        ...content('aide').content,
        { type: 'heading', level: 2, children: [{ type: 'text', text: 'Commandes' }] },
        { type: 'heading', level: 3, children: [{ type: 'text', text: 'Comment commander ?' }] },
        { type: 'paragraph', children: [{ type: 'text', text: 'Depuis le panier.' }] },
        { type: 'heading', level: 3, children: [{ type: 'text', text: 'Comment payer ?' }] },
        { type: 'paragraph', children: [{ type: 'text', text: 'À la livraison.' }] },
        { type: 'heading', level: 2, children: [{ type: 'text', text: 'Contactez-nous' }] },
        { type: 'paragraph', children: [{ type: 'link', url: '/contact', children: [{ type: 'text', text: 'Contact' }] }] },
      ],
    }));
    await harness.navigateByUrl('/aide', ContentPage);
    const root = harness.routeNativeElement!;
    const questions = root.querySelectorAll('details');
    expect(questions).toHaveLength(2);
    expect(questions[0].querySelector('summary')?.textContent).toContain('Comment commander ?');
    expect(questions[0].querySelector('.cms-answer')?.textContent).toContain('Depuis le panier.');
    expect(questions[0].hasAttribute('open')).toBe(false);
    expect(questions[0].getAttribute('name')).toBe(questions[1].getAttribute('name'));
    expect(root.querySelectorAll('h2')).toHaveLength(2);
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/contact');
  });

  it('removes the page-specific description after leaving CMS pages when no site default is configured', async () => {
    const meta = TestBed.inject(Meta);
    meta.updateTag({ name: 'description', content: 'Description initiale' });
    page.mockReturnValue(of(content('cgv')));
    await harness.navigateByUrl('/cgv', ContentPage);
    await harness.navigateByUrl('/hors-ligne');
    expect(meta.getTag('name="description"')).toBeNull();
  });
});
