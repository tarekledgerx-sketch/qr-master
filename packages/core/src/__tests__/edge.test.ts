import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  evaluateRedirect,
  isValidLinkSlug,
  isValidShortCode,
  sanitizeRedirectTarget,
  type RedirectRecord,
} from '../../../../supabase/functions/_shared/redirect';
import {
  mapStripeStatus,
  subscriptionPeriod,
  verifyStripeSignature,
} from '../../../../supabase/functions/_shared/stripe';
import { classifyUserAgent, referrerHost } from '../../../../supabase/functions/_shared/user-agent';
import { escapeHtml } from '../../../../supabase/functions/_shared/http';

const NOW = new Date('2026-06-15T12:00:00.000Z');

function record(overrides: Partial<RedirectRecord> = {}): RedirectRecord {
  return {
    payload: 'https://example.com/landing?utm_source=qr',
    mode: 'dynamic',
    status: 'active',
    archived: false,
    startsAt: null,
    expiresAt: null,
    shortCode: 'AbC123xYz9',
    ...overrides,
  };
}

describe('sanitizeRedirectTarget', () => {
  it('accepts normal public http(s) destinations and normalizes them', () => {
    expect(sanitizeRedirectTarget('https://example.com/path?a=1')).toBe('https://example.com/path?a=1');
    expect(sanitizeRedirectTarget('  http://example.com  ')).toBe('http://example.com/');
    expect(sanitizeRedirectTarget('https://example.com.')).toBe('https://example.com./');
  });

  it('rejects non-http(s) schemes and relative URLs', () => {
    expect(sanitizeRedirectTarget('javascript:alert(1)')).toBeNull();
    expect(sanitizeRedirectTarget('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeRedirectTarget('ftp://example.com/file')).toBeNull();
    expect(sanitizeRedirectTarget('//evil.example')).toBeNull();
    expect(sanitizeRedirectTarget('/relative/path')).toBeNull();
    expect(sanitizeRedirectTarget('mailto:test@example.com')).toBeNull();
  });

  it('rejects embedded credentials', () => {
    expect(sanitizeRedirectTarget('https://user:pass@example.com')).toBeNull();
    expect(sanitizeRedirectTarget('https://user@example.com')).toBeNull();
  });

  it('rejects localhost and private / link-local IP ranges', () => {
    for (const url of [
      'http://localhost/',
      'http://LOCALHOST./',
      'http://app.localhost/',
      'http://service.local/',
      'http://device.internal/',
      'http://127.0.0.1/',
      'http://10.0.0.5/',
      'http://172.16.0.1/',
      'http://172.31.255.255/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/',
      'http://[fd00::1]/',
      'http://[fe80::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://0.0.0.0/',
    ]) {
      expect(sanitizeRedirectTarget(url), url).toBeNull();
    }
  });

  it('rejects control characters, empty values and over-long URLs', () => {
    expect(sanitizeRedirectTarget('')).toBeNull();
    expect(sanitizeRedirectTarget(null)).toBeNull();
    expect(sanitizeRedirectTarget(123)).toBeNull();
    expect(sanitizeRedirectTarget('https://example.com/\nLocation: evil')).toBeNull();
    expect(sanitizeRedirectTarget(`https://example.com/${'a'.repeat(2100)}`)).toBeNull();
  });
});

describe('evaluateRedirect', () => {
  it('returns not_found for missing, static, archived or code-less records', () => {
    expect(evaluateRedirect(null, NOW)).toEqual({ status: 'not_found', httpStatus: 404 });
    expect(evaluateRedirect(record({ mode: 'static' }), NOW).status).toBe('not_found');
    expect(evaluateRedirect(record({ shortCode: null }), NOW).status).toBe('not_found');
    expect(evaluateRedirect(record({ archived: true }), NOW).status).toBe('not_found');
  });

  it('returns the documented statuses for paused, disabled and blocked records', () => {
    expect(evaluateRedirect(record({ status: 'paused' }), NOW)).toEqual({ status: 'paused', httpStatus: 423 });
    expect(evaluateRedirect(record({ status: 'disabled' }), NOW)).toEqual({ status: 'disabled', httpStatus: 410 });
    expect(evaluateRedirect(record({ payload: 'javascript:alert(1)' }), NOW)).toEqual({
      status: 'blocked',
      httpStatus: 410,
    });
  });

  it('enforces schedules', () => {
    expect(
      evaluateRedirect(record({ startsAt: '2026-06-15T12:00:01.000Z' }), NOW).status,
    ).toBe('scheduled');
    expect(
      evaluateRedirect(record({ expiresAt: '2026-06-15T12:00:00.000Z' }), NOW).status,
    ).toBe('expired');
    expect(
      evaluateRedirect(
        record({ startsAt: '2026-06-01T00:00:00.000Z', expiresAt: '2026-07-01T00:00:00.000Z' }),
        NOW,
      ),
    ).toEqual({ status: 'ok', destination: 'https://example.com/landing?utm_source=qr', httpStatus: 302 });
  });

  it('issues a redirect when a record is active with no schedule', () => {
    const result = evaluateRedirect(record(), NOW);
    expect(result.status).toBe('ok');
    expect(result.destination).toBe('https://example.com/landing?utm_source=qr');
    expect(result.httpStatus).toBe(302);
  });
});

describe('isValidShortCode', () => {
  it('accepts 6-16 URL-safe alphanumeric codes only', () => {
    expect(isValidShortCode('AbC123')).toBe(true);
    expect(isValidShortCode('a1b2c3d4e5f6g7h8')).toBe(true);
    expect(isValidShortCode('short')).toBe(false);
    expect(isValidShortCode('a1b2c3d4e5f6g7h8i')).toBe(false);
    expect(isValidShortCode('abc-123')).toBe(false);
    expect(isValidShortCode('abc_123')).toBe(false);
    expect(isValidShortCode('abc 123')).toBe(false);
    expect(isValidShortCode('../etc')).toBe(false);
    expect(isValidShortCode(null)).toBe(false);
  });
});

describe('isValidLinkSlug', () => {
  it('accepts lower-case Latin/Arabic aliases with hyphens and digits', () => {
    expect(isValidLinkSlug('login')).toBe(true);
    expect(isValidLinkSlug('my-shop-2')).toBe(true);
    expect(isValidLinkSlug('متجر-احمد')).toBe(true);
  });

  it('rejects uppercase, unsafe, empty and edge-hyphen tokens', () => {
    expect(isValidLinkSlug('Login')).toBe(false);
    expect(isValidLinkSlug('a')).toBe(false);
    expect(isValidLinkSlug('-shop')).toBe(false);
    expect(isValidLinkSlug('shop-')).toBe(false);
    expect(isValidLinkSlug('my--shop')).toBe(false);
    expect(isValidLinkSlug('my shop')).toBe(false);
    expect(isValidLinkSlug('shop?x=1')).toBe(false);
    expect(isValidLinkSlug('shop/path')).toBe(false);
    expect(isValidLinkSlug('a'.repeat(41))).toBe(false);
    expect(isValidLinkSlug(null)).toBe(false);
  });
});

function sign(payload: string, secret: string, timestamp: number): string {
  const sig = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return `t=${timestamp},v1=${sig}`;
}

describe('verifyStripeSignature', () => {
  const secret = 'whsec_test_secret';
  const payload = '{"id":"evt_1","type":"invoice.paid"}';
  const now = 1_800_000_000;

  it('accepts a valid signature generated with the shared secret', async () => {
    await expect(verifyStripeSignature(payload, sign(payload, secret, now), secret, 300, now)).resolves.toBe(true);
  });

  it('accepts when one of several v1 signatures matches (secret rotation)', async () => {
    const valid = sign(payload, secret, now);
    const header = `t=${now},v1=${'0'.repeat(64)},${valid.split(',')[1]}`;
    await expect(verifyStripeSignature(payload, header, secret, 300, now)).resolves.toBe(true);
  });

  it('rejects tampered payloads, wrong secrets, stale timestamps and malformed headers', async () => {
    const header = sign(payload, secret, now);
    await expect(verifyStripeSignature(`${payload} `, header, secret, 300, now)).resolves.toBe(false);
    await expect(verifyStripeSignature(payload, header, 'whsec_other', 300, now)).resolves.toBe(false);
    await expect(verifyStripeSignature(payload, header, secret, 300, now + 301)).resolves.toBe(false);
    await expect(verifyStripeSignature(payload, null, secret, 300, now)).resolves.toBe(false);
    await expect(verifyStripeSignature(payload, `t=${now}`, secret, 300, now)).resolves.toBe(false);
    await expect(verifyStripeSignature(payload, header, '', 300, now)).resolves.toBe(false);
  });
});

describe('stripe helpers', () => {
  it('maps provider statuses onto the supported subscription statuses', () => {
    expect(mapStripeStatus('active')).toBe('active');
    expect(mapStripeStatus('trialing')).toBe('trialing');
    expect(mapStripeStatus('past_due')).toBe('past_due');
    expect(mapStripeStatus('incomplete')).toBe('incomplete');
    expect(mapStripeStatus('paused')).toBe('incomplete');
    expect(mapStripeStatus('canceled')).toBe('canceled');
    expect(mapStripeStatus('unpaid')).toBe('canceled');
    expect(mapStripeStatus(undefined)).toBe('canceled');
  });

  it('extracts period bounds from root fields or subscription items', () => {
    const start = 1_700_000_000;
    const end = 1_702_678_400;
    expect(subscriptionPeriod({ current_period_start: start, current_period_end: end })).toEqual({
      start: new Date(start * 1000).toISOString(),
      end: new Date(end * 1000).toISOString(),
    });
    expect(
      subscriptionPeriod({ items: { data: [{ current_period_start: start, current_period_end: end }] } }),
    ).toEqual({ start: new Date(start * 1000).toISOString(), end: new Date(end * 1000).toISOString() });
  });
});

describe('scan classification helpers', () => {
  it('classifies devices, browsers and operating systems coarsely', () => {
    expect(
      classifyUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      ),
    ).toEqual({ device: 'mobile', browser: 'Safari', os: 'iOS' });
    expect(
      classifyUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
      ),
    ).toEqual({ device: 'mobile', browser: 'Chrome', os: 'Android' });
    expect(
      classifyUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
      ),
    ).toEqual({ device: 'desktop', browser: 'Edge', os: 'Windows' });
    expect(classifyUserAgent(null)).toEqual({ device: 'unknown', browser: 'unknown', os: 'unknown' });
  });

  it('keeps only public referrer hostnames', () => {
    expect(referrerHost('https://news.example.com/article?utm=1#frag')).toBe('news.example.com');
    expect(referrerHost('javascript:alert(1)')).toBeNull();
    expect(referrerHost('not a url')).toBeNull();
    expect(referrerHost(null)).toBeNull();
  });
});

describe('escapeHtml', () => {
  it('escapes every HTML-significant character', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
