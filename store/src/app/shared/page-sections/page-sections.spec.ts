import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PageSection } from '../../core/api/strapi-mappers';
import { PageSections } from './page-sections';

function render(sections: PageSection[]): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(PageSections);
  fixture.componentRef.setInput('sections', sections);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PageSections', () => {
  it('renders hero, card and grid blocks in order with safe links', () => {
    const el = render([
      { id: '1', type: 'hero', data: { title: 'Bienvenue', subtitle: 'Sous-titre', image: '', align: 'center', ctaLabel: 'Voir', ctaLink: '/boutique' } },
      { id: '2', type: 'card', data: { title: 'Carte', text: 'Texte', image: '', buttonLabel: 'Piège', buttonLink: 'javascript:alert(1)' } },
      { id: '3', type: 'grid', data: { variant: 'bento', columns: 2, items: [{ title: 'A', text: '', image: '', link: 'https://exemple.tn', span: '2' }, { title: 'B', text: '', image: '', link: '', span: '1' }] } },
    ]);
    expect(Array.from(el.querySelectorAll('h2, h3')).map(node => node.textContent)).toEqual(['Bienvenue', 'Carte', 'A', 'B']);
    expect(el.querySelector('.ps-hero a')?.getAttribute('href')).toBe('/boutique');
    expect(el.querySelector('.ps-single-card a')).toBeNull();
    expect(el.querySelector('.ps-grid a')?.getAttribute('href')).toBe('https://exemple.tn');
    expect(el.querySelector('.ps-span-2')).not.toBeNull();
  });

  it('renders accordion items and switches tabs', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PageSections);
    const answer = (text: string) => [{ type: 'paragraph', children: [{ type: 'text', text }] }];
    fixture.componentRef.setInput('sections', [
      { id: 'a', type: 'accordion', data: { items: [{ question: 'Livraison ?', answer: answer('Sous 48h') }] } },
      { id: 't', type: 'tabs', data: { tabs: [{ label: 'Un', content: answer('Contenu un') }, { label: 'Deux', content: answer('Contenu deux') }] } },
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('details summary')?.textContent).toBe('Livraison ?');
    expect(el.querySelector('[role="tabpanel"]')?.textContent).toContain('Contenu un');
    el.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1].click();
    fixture.detectChanges();
    expect(el.querySelector('[role="tabpanel"]')?.textContent).toContain('Contenu deux');
    expect(el.querySelectorAll('[role="tab"]')[1].getAttribute('aria-selected')).toBe('true');
  });

  it('navigates slides and renders testimonial ratings', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PageSections);
    fixture.componentRef.setInput('sections', [
      { id: 's', type: 'slider', data: { autoplay: false, interval: 5, slides: [{ title: 'Un', image: '' }, { title: 'Deux', image: '' }] } },
      { id: 'r', type: 'testimonials', data: { items: [{ name: 'Sami', photo: '', rating: 4, text: 'Parfait' }] } },
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ps-slider-controls span')?.textContent).toBe('1 / 2');
    el.querySelector<HTMLButtonElement>('[aria-label="Diapositive suivante"]')?.click();
    fixture.detectChanges();
    expect(el.querySelector('.ps-slider-controls span')?.textContent).toBe('2 / 2');
    expect(el.querySelectorAll('.ps-slide')[0].getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.ps-stars')?.getAttribute('aria-label')).toBe('Note : 4 sur 5');
    expect(el.querySelector('.ps-testimonial blockquote')?.textContent).toBe('Parfait');
  });

  it('ignores unknown block types', () => {
    expect(render([{ id: 'x', type: 'unknown', data: {} }]).textContent?.trim()).toBe('');
  });
});
