import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { ContactProtectionService, solveContactChallenge } from './contact-protection.service';

describe('ContactProtectionService', () => {
  const challenge = () => ({
    token: `${'a'.repeat(48)}.${Date.now() + 300_000}.${'b'.repeat(43)}`,
    difficulty: 14, expiresAt: Date.now() + 300_000,
  });

  afterEach(() => vi.restoreAllMocks());

  it('fetches a fresh challenge and solves the signed token before returning a proof', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const digest = vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(new ArrayBuffer(32));
    const result = TestBed.inject(ContactProtectionService).prove();
    const http = TestBed.inject(HttpTestingController);
    const issued = challenge();
    http.expectOne('/api/storefront/messages/challenge').flush({ data: issued });
    expect(await result).toEqual({ token: issued.token, counter: 0 });
    expect(digest).toHaveBeenCalledWith('SHA-256', new TextEncoder().encode(`${issued.token}:0`));
    http.verify();
  });

  it('rejects expired or malformed challenges instead of sending unverified messages', async () => {
    for (const invalid of [
      { ...challenge(), token: 'bad' }, { ...challenge(), difficulty: 0 },
      { ...challenge(), difficulty: 32 }, { ...challenge(), expiresAt: Date.now() - 1 },
      { ...challenge(), expiresAt: Date.now() + 600_000 },
    ]) await expect(solveContactChallenge(invalid)).rejects.toThrow('indisponible');
  });

  it('continues searching when the first digest does not satisfy the work requirement', async () => {
    const invalid = new Uint8Array(32); invalid[0] = 255;
    vi.spyOn(crypto.subtle, 'digest').mockResolvedValueOnce(invalid.buffer).mockResolvedValueOnce(new ArrayBuffer(32));
    const issued = challenge();
    expect(await solveContactChallenge(issued)).toEqual({ token: issued.token, counter: 1 });
  });
});
