/**
 * URL safety helpers.
 *
 * These are used for two distinct jobs:
 *  1. Validating a destination a user wants to encode (allows private hosts for
 *     internal use when explicitly requested).
 *  2. Validating a redirect target before the server issues a 302, which must
 *     never be usable as an SSRF or open-redirect primitive.
 */

export type UrlErrorCode =
  | 'empty'
  | 'invalid'
  | 'scheme'
  | 'credentials'
  | 'private_host'
  | 'blocked_host'
  | 'too_long';

export interface UrlValidationResult {
  ok: boolean;
  url?: URL;
  error?: UrlErrorCode;
}

export const MAX_URL_LENGTH = 2048;

const ALLOWED_SCHEMES = new Set(['http:', 'https:']);

/** Hosts that must never be reachable from a public redirect. */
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

export function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  const [a, b] = nums as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateIpv6(host: string): boolean {
  const h = stripBrackets(host).toLowerCase();
  if (!h.includes(':')) return false;
  if (h === '::' || h === '::1') return true;
  if (h.startsWith('fe80')) return true; // link-local
  if (/^f[cd][0-9a-f]{2}/.test(h)) return true; // unique local
  if (h.startsWith('::ffff:')) {
    const mapped = h.slice('::ffff:'.length);
    return isPrivateIpv4(mapped);
  }
  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = stripBrackets(hostname).toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (isPrivateIpv4(host) || isPrivateIpv6(host)) return true;
  return false;
}

export interface ValidateUrlOptions {
  /** Allow loopback / RFC1918 targets. Only for internal, non-redirect use. */
  allowPrivateHosts?: boolean;
  /** Allow a bare host like `example.com` and upgrade it to https. */
  upgradeBareHost?: boolean;
}

/**
 * Validates a user supplied URL. Returns a normalised URL on success.
 */
export function validateUrl(input: unknown, options: ValidateUrlOptions = {}): UrlValidationResult {
  if (typeof input !== 'string' || input.trim() === '') {
    return { ok: false, error: 'empty' };
  }
  let candidate = input.trim();
  if (candidate.length > MAX_URL_LENGTH) {
    return { ok: false, error: 'too_long' };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate);
  if (!hasScheme) {
    if (!options.upgradeBareHost) return { ok: false, error: 'scheme' };
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: 'invalid' };
  }

  if (!ALLOWED_SCHEMES.has(url.protocol)) return { ok: false, error: 'scheme' };
  if (url.username || url.password) return { ok: false, error: 'credentials' };
  if (!url.hostname) return { ok: false, error: 'invalid' };

  if (!options.allowPrivateHosts && isBlockedHostname(url.hostname)) {
    return { ok: false, error: 'private_host' };
  }

  return { ok: true, url };
}

/**
 * Strict check used by the redirect service. A destination that fails here is
 * never sent to the client.
 */
export function validateRedirectTarget(input: unknown): UrlValidationResult {
  return validateUrl(input, { allowPrivateHosts: false, upgradeBareHost: false });
}

/** True when `target` shares scheme+host+port with `origin`. */
export function isSameOrigin(target: string, origin: string): boolean {
  try {
    const t = new URL(target);
    const o = new URL(origin);
    return t.protocol === o.protocol && t.host === o.host;
  } catch {
    return false;
  }
}

/**
 * Builds a short link. `base` must be an absolute https URL in production;
 * http is tolerated for local development only.
 */
export function buildShortLink(base: string, code: string): string {
  const cleaned = base.replace(/\/+$/, '');
  return `${cleaned}/r/${encodeURIComponent(code)}`;
}
