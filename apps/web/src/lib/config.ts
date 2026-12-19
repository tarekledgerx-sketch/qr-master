/**
 * Public runtime configuration. Only NEXT_PUBLIC_* values are inlined into the
 * browser bundle — never read secrets here.
 */

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').trim();

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

export const BASE_PATH =
  rawBasePath === '' || rawBasePath === '/'
    ? ''
    : `/${rawBasePath.replace(/^\/+|\/+$/g, '')}`;

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://tarekledgerx-sketch.github.io/qr-master'
).replace(/\/+$/, '');

/** Base that serves short links, e.g. https://<ref>.supabase.co/functions/v1 */
export const SHORT_LINK_BASE = (process.env.NEXT_PUBLIC_SHORT_LINK_BASE ?? '').trim().replace(/\/+$/, '');

export const PAYMENTS_ENABLED = (process.env.NEXT_PUBLIC_PAYMENTS_ENABLED ?? '').toLowerCase() === 'true';

/** Supabase is configured when both URL and anon key are present. */
export const isSupabaseConfigured = Boolean(
  /^https:\/\/.+\.supabase\.co\/?$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20,
);

/** Prefixes a public asset path with the deployment base path. */
export function withBasePath(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PATH}${clean}`;
}

/** Builds an absolute URL inside the deployed site. */
export function siteUrl(path = '/'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${clean === '/' ? '/' : clean}`;
}

/** Builds a short link from a code. Falls back to the static /r resolver. */
export function shortLinkFor(code: string): string {
  if (SHORT_LINK_BASE) return `${SHORT_LINK_BASE}/r/${encodeURIComponent(code)}`;
  return `${SITE_URL}/r/?c=${encodeURIComponent(code)}`;
}
