import { timingSafeEqual } from './http.ts';

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies a Stripe webhook signature header (`t=...,v1=...`) against the raw
 * request body. Rejects stale timestamps (replay protection) and supports
 * multiple v1 signatures during secret rotation.
 */
export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  toleranceSeconds = 300,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!header || !secret) return false;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't') timestamp = value;
    else if (key === 'v1' && value) signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) return false;

  const expected = await hmacSha256Hex(secret, `${timestamp}.${payload}`);
  return signatures.some((sig) => timingSafeEqual(sig, expected));
}

export type StripeSubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'incomplete_expired'
  | 'unpaid'
  | 'paused';

export function mapStripeStatus(status: string | undefined): 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete' {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
      return 'past_due';
    case 'incomplete':
    case 'paused':
      return 'incomplete';
    default:
      return 'canceled';
  }
}

export interface StripeSubscriptionLike {
  id?: string;
  customer?: string;
  status?: string;
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string>;
  items?: { data?: Array<{ current_period_start?: number; current_period_end?: number }> };
}

/** Extracts period bounds across Stripe API versions (root or item level). */
export function subscriptionPeriod(sub: StripeSubscriptionLike): { start: string; end: string } {
  const item = sub.items?.data?.[0];
  const startSec = sub.current_period_start ?? item?.current_period_start;
  const endSec = sub.current_period_end ?? item?.current_period_end;
  const now = Date.now();
  const start = typeof startSec === 'number' ? new Date(startSec * 1000) : new Date(now);
  const end = typeof endSec === 'number' ? new Date(endSec * 1000) : new Date(now + 31 * 24 * 3600 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}
