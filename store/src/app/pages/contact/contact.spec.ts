import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Contact } from './contact';
import { ContactProtectionService } from '../../core/data/contact-protection.service';
import { ApiError } from '../../core/api/api-error';
import { vi } from 'vitest';

describe('Contact', () => {
  const proof = { token: 'test-token', counter: 1 };
  const prove = vi.fn<() => Promise<typeof proof>>();
  beforeEach(() => {
    prove.mockReset().mockResolvedValue(proof);
    TestBed.configureTestingModule({
      imports: [Contact], providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: ContactProtectionService, useValue: { prove } }],
    });
  });

  async function setup() {
    const fixture = TestBed.createComponent(Contact);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    for (const [selector, value] of [
      ['#username', ' Test Client '], ['#email', 'client@example.com'],
      ['#contactUrl', 'https://example.com/commande'], ['#message', ' Bonjour, où est ma commande ? '],
    ]) {
      const input = root.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const select = root.querySelector<HTMLSelectElement>('#topicSelect')!;
    select.value = 'order';
    select.dispatchEvent(new Event('change'));
    const submit = () => root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return { fixture, root, submit, http: TestBed.inject(HttpTestingController) };
  }

  it('persists the message before confirming and prevents concurrent submissions', async () => {
    const { fixture, root, submit, http } = await setup();
    submit();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    submit();
    await Promise.resolve();
    const request = http.expectOne('/api/storefront/messages');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Test Client', email: 'client@example.com', topic: 'order',
      url: 'https://example.com/commande', message: 'Bonjour, où est ma commande ?',
      website: '', proof,
    });
    expect(root.querySelector('[role=status]')!.textContent).not.toContain('Merci');
    request.flush({ data: { documentId: 'message-doc' } });
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('Merci');
    expect(root.querySelector<HTMLInputElement>('#username')!.value).toBe('');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    http.verify();
  });

  it('keeps inputs on failure, displays the error and permits retrying', async () => {
    const { fixture, root, submit, http } = await setup();
    submit();
    await Promise.resolve();
    http.expectOne('/api/storefront/messages').flush({ error: { message: 'Sujet invalide.' } }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('Sujet invalide.');
    expect(root.querySelector<HTMLInputElement>('#username')!.value).toBe(' Test Client ');
    expect(root.querySelector('[role=status]')!.textContent).not.toContain('Merci');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    submit();
    await Promise.resolve();
    http.expectOne('/api/storefront/messages').flush({ data: { documentId: 'message-doc' } });
    await fixture.whenStable();
    http.verify();
  });

  it('does not send or clear the message when anti-robot verification fails', async () => {
    const { fixture, root, submit, http } = await setup();
    prove.mockRejectedValue(new ApiError('rate-limited', 429, 'Trop de demandes.'));
    submit();
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('Trop de demandes.');
    expect(root.querySelector<HTMLInputElement>('#username')!.value).toBe(' Test Client ');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    http.expectNone('/api/storefront/messages');
    http.verify();
  });

  it('rejects invalid and whitespace-only required fields without sending', async () => {
    const { fixture, root, submit, http } = await setup();
    const name = root.querySelector<HTMLInputElement>('#username')!;
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    submit();
    await fixture.whenStable();
    expect(root.querySelector('[role=status]')!.textContent).toContain('corriger');
    http.expectNone('/api/storefront/messages');
    http.verify();
  });
});
