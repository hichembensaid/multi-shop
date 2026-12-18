import { Component, input, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroupDirective } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CONTENT_PAGES } from '../core/content-pages';
import { ContentApi } from '../core/data/content.api';
import { PageVisibilityService } from '../core/data/page-visibility.service';
import { Checkout } from '../pages/checkout/checkout';
import { Product } from '../pages/product/product';
import { RichText } from '../shared/rich-text/rich-text';
import { VisiblePageHtml } from '../shared/visible-page-html.directive';
import { Footer } from './footer/footer';
import { Header } from './header/header';

@Component({
  imports: [VisiblePageHtml],
  template: '<section [visiblePageHtml]="html()"></section>',
})
class HtmlHost {
  readonly html = input.required<string>();
}

function setup<T>(component: Type<T>, inputs: Record<string, unknown> = {}) {
  const slugs = new Subject<string[]>();
  const pageSlugs = vi.fn<ContentApi['pageSlugs']>().mockReturnValue(slugs);
  TestBed.configureTestingModule({
    imports: [component],
    providers: [provideRouter([]), { provide: ContentApi, useValue: { pageSlugs, navigation: () => of({}) } }],
  });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, slugs, pageSlugs };
}

describe('CMS page links', () => {
  it('filters HTML descriptions reactively while preserving text, markup and other links', () => {
    const { fixture, root, slugs } = setup(HtmlHost, { html:
      `<p><a href="/cgv"><strong>Conditions</strong></a> et <a href="${document.location.origin}/aide">Aide</a>.</p>`
      + '<a href="/contact">Contact</a><a href="https://example.com/cgv">Externe</a>',
    });
    slugs.next(['cgv']);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/cgv"] strong')?.textContent).toBe('Conditions');
    expect(root.querySelector(`a[href="${document.location.origin}/aide"]`)).toBeNull();
    expect(root.textContent).toContain('Aide');
    slugs.next([]);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/cgv"]')).toBeNull();
    expect(root.querySelector('p > strong')?.textContent).toBe('Conditions');
    expect(root.querySelectorAll('a')).toHaveLength(2);
    slugs.next(['cgv', 'aide']);
    fixture.detectChanges();
    expect(root.querySelectorAll('a')).toHaveLength(4);
    fixture.componentRef.setInput('html', '<a href="/garantie">Garantie</a>');
    fixture.detectChanges();
    expect(root.querySelector('a')).toBeNull();
    expect(root.textContent).toBe('Garantie');
  });

  it('keeps Angular sanitization for HTML descriptions', () => {
    const { fixture, root, slugs } = setup(HtmlHost, { html:
      '<p onclick="alert(1)">Texte<script>alert(1)</script><a href="/cgv" onclick="alert(2)">Conditions</a></p>',
    });
    slugs.next(['cgv']);
    fixture.detectChanges();
    expect(root.querySelector('script, [onclick]')).toBeNull();
    expect(root.querySelector('a[href="/cgv"]')).not.toBeNull();
  });

  it('filters header links while preserving normal navigation', () => {
    const { fixture, root, slugs } = setup(Header);
    expect(root.querySelector('a[href="/a-propos"]')).toBeNull();
    slugs.next(['a-propos']);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/a-propos"]')).not.toBeNull();
    slugs.next([]);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/a-propos"]')).toBeNull();
    expect(root.querySelector('a[href="/boutique"]')).not.toBeNull();
  });

  it('filters all footer CMS links, including the duplicate help link', () => {
    const { fixture, root, slugs } = setup(Footer);
    slugs.next(CONTENT_PAGES.map(page => page.slug));
    fixture.detectChanges();
    expect(root.querySelectorAll('a[href="/aide"]')).toHaveLength(2);
    slugs.next(['cgv']);
    fixture.detectChanges();
    for (const { slug } of CONTENT_PAGES) {
      expect(root.querySelectorAll(`a[href="/${slug}"]`)).toHaveLength(slug === 'cgv' ? 1 : 0);
    }
    expect(root.querySelector('a[href="/contact"]')).not.toBeNull();
  });

  it('surfaces navigation errors and retries without exposing stale CMS links', () => {
    const { fixture, root, slugs, pageSlugs } = setup(Footer);
    slugs.error(new Error('Navigation indisponible'));
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("Liens d'information indisponibles");
    expect(root.querySelector('a[href="/cgv"]')).toBeNull();
    pageSlugs.mockReturnValue(of(['cgv']));
    root.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('a[href="/cgv"]')).not.toBeNull();
  });

  it('preserves product information when its delivery and warranty links are hidden', () => {
    const { fixture, root, slugs } = setup(Product);
    slugs.next(['livraison-retours', 'garantie']);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/livraison-retours"]')).not.toBeNull();
    expect(root.querySelector('a[href="/garantie"]')).not.toBeNull();
    slugs.next([]);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/livraison-retours"], a[href="/garantie"]')).toBeNull();
    expect(root.textContent).toContain('politique de retour');
    expect(root.textContent).toContain('garantie');
  });

  it('keeps checkout labels and required terms acceptance without hidden links', () => {
    const { fixture, root, slugs } = setup(Checkout);
    slugs.next(['cgv', 'confidentialite']);
    fixture.detectChanges();
    expect(root.querySelectorAll('a[href="/cgv"], a[href="/confidentialite"]')).toHaveLength(2);
    slugs.next([]);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/cgv"], a[href="/confidentialite"]')).toBeNull();
    expect(root.querySelector('label[for="orderTerms"]')?.textContent).toContain('conditions générales de vente');
    expect(root.querySelector('.contact-privacy-note')?.textContent).toContain('Politique de confidentialité');
    const terms = fixture.debugElement.query(By.directive(FormGroupDirective)).injector
      .get(FormGroupDirective).form.get('terms')!;
    expect(terms.hasError('required')).toBe(true);
    terms.setValue(true);
    expect(terms.valid).toBe(true);
  });

  it('also filters legacy rich-text links without removing their labels', () => {
    const { fixture, root, slugs } = setup(RichText, { text: '{link:/cgv|Conditions} et {link:/contact|Contact}' });
    slugs.next([]);
    fixture.detectChanges();
    expect(root.querySelector('a[href="/cgv"]')).toBeNull();
    expect(root.textContent).toContain('Conditions');
    expect(root.querySelector('a[href="/contact"]')).not.toBeNull();
    expect(TestBed.inject(PageVisibilityService).isVisible('/contact')).toBe(true);
  });
});
