import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Context } from 'koa';

export const CONTACT_BODY_LIMIT = 16 * 1024;
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const CHALLENGE_DIFFICULTY = 14;
const MAX_TRACKED_CLIENTS = 10_000;

export class ContactProtectionError extends Error {
  constructor(message: string, readonly status: 400 | 429 = 400) {
    super(message);
  }
}

export function contactClientIp(ctx: Context): string {
  const peer = ctx.req.socket.remoteAddress ?? 'unknown';
  const normalized = peer.replace(/^::ffff:/, '');
  // Only the local reverse proxy may supply the client address.
  if (normalized === '127.0.0.1' || normalized === '::1') {
    const forwarded = ctx.get('x-real-ip');
    if (isIP(forwarded)) return forwarded.replace(/^::ffff:/, '');
  }
  return normalized;
}

export function isContactPath(path: string): boolean {
  return /^\/api\/storefront\/messages(?:\/challenge)?\/?$/i.test(path);
}

type Bucket = { count: number; expiresAt: number };

export class ContactRateLimiter {
  private readonly clients = new Map<string, Bucket>();
  private global: Bucket = { count: 0, expiresAt: 0 };

  constructor(private readonly perClient: number, private readonly total: number, private readonly windowMs: number) {}

  take(client: string, now = Date.now()): number {
    if (this.global.expiresAt <= now) {
      this.global = { count: 0, expiresAt: now + this.windowMs };
      for (const [key, bucket] of this.clients) {
        if (bucket.expiresAt <= now) this.clients.delete(key);
      }
    }
    if (this.global.count >= this.total) return Math.ceil((this.global.expiresAt - now) / 1000);
    this.global.count++;
    let bucket = this.clients.get(client);
    if (!bucket || bucket.expiresAt <= now) {
      if (!bucket && this.clients.size >= MAX_TRACKED_CLIENTS) return Math.ceil(this.windowMs / 1000);
      bucket = { count: 0, expiresAt: now + this.windowMs };
      this.clients.set(client, bucket);
    }
    if (bucket.count >= this.perClient) return Math.ceil((bucket.expiresAt - now) / 1000);
    bucket.count++;
    return 0;
  }
}

export class ContactProofVerifier {
  private readonly used = new Map<string, number>();

  constructor(private readonly secret: string) {
    if (!secret) throw new Error('Contact protection requires an application signing key.');
  }

  private signature(payload: string, client: string): string {
    return createHmac('sha256', this.secret).update(`contact-v1:${client}:${payload}`).digest('base64url');
  }

  issue(client: string, now = Date.now()) {
    const expiresAt = now + CHALLENGE_TTL_MS;
    const payload = `${randomBytes(24).toString('hex')}.${expiresAt}`;
    return {
      token: `${payload}.${this.signature(payload, client)}`,
      difficulty: CHALLENGE_DIFFICULTY, expiresAt,
    };
  }

  consume(proof: unknown, client: string, now = Date.now()): void {
    if (!proof || typeof proof !== 'object' || Array.isArray(proof)) {
      throw new ContactProtectionError('La verification anti-robot est requise. Reessayez depuis le formulaire.');
    }
    const { token, counter } = proof as Record<string, unknown>;
    if (typeof token !== 'string' || !/^[a-f0-9]{48}\.\d{13}\.[A-Za-z0-9_-]{43}$/.test(token)
      || typeof counter !== 'number' || !Number.isSafeInteger(counter) || counter < 0 || counter > 2_000_000) {
      throw new ContactProtectionError('La verification anti-robot est invalide.');
    }
    const [nonce, expiration, signature] = token.split('.');
    const expiresAt = Number(expiration);
    const expected = this.signature(`${nonce}.${expiration}`, client);
    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
      || expiresAt <= now || expiresAt > now + CHALLENGE_TTL_MS) {
      throw new ContactProtectionError('La verification anti-robot a expire ou est invalide. Reessayez.');
    }
    const digest = createHash('sha256').update(`${token}:${counter}`).digest();
    if (digest.readUInt16BE(0) >= 2 ** (16 - CHALLENGE_DIFFICULTY)) {
      throw new ContactProtectionError('La verification anti-robot est invalide.');
    }
    for (const [key, expiration] of this.used) {
      if (expiration <= now) this.used.delete(key);
    }
    if (this.used.has(token)) throw new ContactProtectionError('Cette verification a deja ete utilisee. Reessayez.');
    if (this.used.size >= MAX_TRACKED_CLIENTS) {
      throw new ContactProtectionError('Trop de demandes. Reessayez dans quelques minutes.', 429);
    }
    // Consume synchronously before the first database await to reject concurrent replays.
    this.used.set(token, expiresAt);
  }
}
