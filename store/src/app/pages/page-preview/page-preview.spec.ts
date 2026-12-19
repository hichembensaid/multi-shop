import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { PagePreview } from './page-preview';

const message = (origin: string, source: MessageEventSource | null) => new MessageEvent('message', {
  origin, source,
  data: { type: 'page-preview', title: 'Brouillon', sections: [{ id: 'a', type: 'richtext', data: { content: [] } }, { bad: true }] },
});

describe('PagePreview', () => {
  const origin = 'https://admin.test';
  let fixture: ReturnType<typeof TestBed.createComponent<PagePreview>>;

  beforeEach(() => {
    environment.adminOrigins.splice(0, environment.adminOrigins.length, origin);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(PagePreview);
    fixture.detectChanges();
  });

  it('renders sections sent by an allowed admin origin and ignores malformed ones', () => {
    window.dispatchEvent(message(origin, window.parent));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toBe('Brouillon');
    expect(el.querySelectorAll('app-page-sections section, app-page-sections > *').length).toBeGreaterThan(0);
  });

  it('ignores messages from other origins', () => {
    window.dispatchEvent(message('https://evil.test', window.parent));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('En attente');
  });
});
