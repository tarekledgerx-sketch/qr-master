/**
 * Pure redirect evaluation shared by the redirect Edge Function.
 *
 * This module is intentionally dependency-free (no Deno / Node APIs) so it can
 * be unit-tested outside the Edge runtime. It duplicates no database access and
 * never trusts stored destinations: every redirect target is re-validated here
 * before a 302 is issued, preventing open-redirect and SSRF abuse.
 */

export type RedirectStatus =
  | 'ok'
  | 'paused'
  | 'expired'
  | 'scheduled'
  | 'disabled'
  | 'blocked'
  | 'not_found';

export interface RedirectEvaluation {
  status: RedirectStatus;
  /** Present only when status === 'ok'. */
  destination?: string;
  httpStatus: number;
}

export interface RedirectRecord {
  payload: string;
  mode: string;
  status: string;
  archived: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  shortCode: string | null;
}

const MAX_URL_LENGTH = 2048;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata',
  'metadata.google.internal',
  'instance-data',
  '169.254.169.254',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.onion'];

function stripBrackets(host: string): string {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = nums as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIpv6(host: string): boolean {
  const h = stripBrackets(host).toLowerCase();
  if (!h.includes(':')) return false;
  if (h === '::' || h === '::1' || h === '0:0:0:0:0:0:0:0' || h === '0:0:0:0:0:0:0:1') return true;
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')) {
    return true;
  }
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) return isPrivateIpv4(mapped[1]!);
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1]!, 16);
    const lo = parseInt(mappedHex[2]!, 16);
    const ipv4 = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
    return isPrivateIpv4(ipv4);
  }
  return false;
}

/**
 * Returns a normalized absolute http(s) URL, or null when the value is not a
 * safe public redirect target.
 */
export function sanitizeRedirectTarget(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw || raw.length > MAX_URL_LENGTH) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;

  const hostname = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (!hostname) return null;
  if (BLOCKED_HOSTNAMES.has(hostname)) return null;
  if (BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) return null;
  if (isPrivateIpv4(hostname) || isPrivateIpv6(hostname)) return null;

  return url.toString();
}

function parseTime(value: string | null): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Decides what the redirect function should do for a stored dynamic QR code.
 * Pure and deterministic for a given `now`.
 */
export function evaluateRedirect(record: RedirectRecord | null | undefined, now: Date = new Date()): RedirectEvaluation {
  if (!record || record.mode !== 'dynamic' || !record.shortCode) {
    return { status: 'not_found', httpStatus: 404 };
  }
  if (record.archived) {
    return { status: 'not_found', httpStatus: 404 };
  }
  if (record.status === 'disabled') {
    return { status: 'disabled', httpStatus: 410 };
  }
  if (record.status === 'paused') {
    return { status: 'paused', httpStatus: 423 };
  }

  const destination = sanitizeRedirectTarget(record.payload);
  if (!destination) {
    return { status: 'blocked', httpStatus: 410 };
  }

  const nowMs = now.getTime();
  const startsAt = parseTime(record.startsAt);
  const expiresAt = parseTime(record.expiresAt);

  if (startsAt !== null && startsAt > nowMs) {
    return { status: 'scheduled', httpStatus: 503 };
  }
  if (expiresAt !== null && expiresAt <= nowMs) {
    return { status: 'expired', httpStatus: 410 };
  }

  return { status: 'ok', destination, httpStatus: 302 };
}

/** Validates short codes accepted in URLs (unpredictable, URL-safe). */
export function isValidShortCode(code: unknown): code is string {
  return typeof code === 'string' && /^[A-Za-z0-9]{6,16}$/.test(code);
}

/**
 * Validates custom short-link aliases accepted in URLs: lower-case words or
 * phrases made of Unicode letters/digits joined by single hyphens (2-40 chars).
 */
export function isValidLinkSlug(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value !== value.toLowerCase()) return false;
  const length = Array.from(value).length;
  if (length < 2 || length > 40) return false;
  return /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(value);
}
