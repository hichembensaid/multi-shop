import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StrapiClient } from '../../core/api/strapi-client';
import { AnnouncementBar } from './announcement-bar';

function render(data: unknown): HTMLElement {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: StrapiClient, useValue: { one: () => of(data) } }],
  });
  const fixture = TestBed.createComponent(AnnouncementBar);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AnnouncementBar', () => {
  beforeEach(() => sessionStorage.clear());

  it('shows the message with its link and hides it once dismissed', () => {
    const el = render({ announcement: { message: 'Soldes', linkLabel: 'Voir', linkUrl: '/boutique', tone: 'promo', dismissible: true } });
    expect(el.querySelector('.announcement-promo')?.textContent).toContain('Soldes');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/boutique');
    (el.querySelector('.announcement-close') as HTMLButtonElement).click();
    TestBed.tick();
    expect(el.querySelector('.announcement-bar')).toBeNull();
  });

  it('renders nothing without an announcement', () => {
    expect(render({}).querySelector('.announcement-bar')).toBeNull();
  });
});
