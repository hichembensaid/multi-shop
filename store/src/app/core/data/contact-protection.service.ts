import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { StrapiClient } from '../api/strapi-client';
import { ApiError } from '../api/api-error';

export type ContactChallenge = { token: string; difficulty: number; expiresAt: number };
export type ContactProof = { token: string; counter: number };

export async function solveContactChallenge(challenge: ContactChallenge): Promise<ContactProof> {
  if (!globalThis.crypto?.subtle) {
    throw new ApiError('client', 0, 'La vérification anti-robot nécessite HTTPS et un navigateur récent.');
  }
  if (!challenge || typeof challenge.token !== 'string'
    || !/^[a-f0-9]{48}\.\d{13}\.[A-Za-z0-9_-]{43}$/.test(challenge.token)
    || challenge.difficulty !== 14 || !Number.isFinite(challenge.expiresAt)
    || challenge.expiresAt <= Date.now() || challenge.expiresAt > Date.now() + 300_000) {
    throw new ApiError('server', 500, 'La vérification anti-robot est indisponible. Réessayez.');
  }
  const encoder = new TextEncoder();
  const deadline = Math.min(challenge.expiresAt, Date.now() + 30_000);
  for (let counter = 0; counter <= 2_000_000; counter++) {
    if (Date.now() >= deadline) {
      throw new ApiError('timeout', 0, 'La vérification anti-robot a expiré. Réessayez.');
    }
    const digest = new DataView(await crypto.subtle.digest('SHA-256', encoder.encode(`${challenge.token}:${counter}`)));
    if (digest.getUint16(0) < 2 ** (16 - challenge.difficulty)) return { token: challenge.token, counter };
  }
  throw new ApiError('client', 0, 'La vérification anti-robot a échoué. Réessayez.');
}

@Injectable({ providedIn: 'root' })
export class ContactProtectionService {
  private readonly api = inject(StrapiClient);

  async prove(): Promise<ContactProof> {
    const challenge = await firstValueFrom(this.api.one<ContactChallenge>('storefront/messages/challenge'));
    return solveContactChallenge(challenge);
  }
}
