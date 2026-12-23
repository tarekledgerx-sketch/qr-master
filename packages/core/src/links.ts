/**
 * Custom-alias short links.
 *
 * A short link maps a human-friendly word or phrase (for example `login` or
 * `متجر-احمد`) to a destination URL. Aliases are normalised to lower case,
 * spaces/punctuation collapse to single hyphens, and Arabic or Latin letters
 * plus digits are supported.
 */

export const SHORT_LINK_SLUG_MIN = 2;
export const SHORT_LINK_SLUG_MAX = 40;

const LINK_SLUG_BODY = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;

/** Turns free-form text (a word or phrase) into a URL-safe alias. */
export function normalizeLinkAlias(input: string): string {
  const cleaned = input
    .normalize('NFKC')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const chars = Array.from(cleaned);
  if (chars.length <= SHORT_LINK_SLUG_MAX) return cleaned;
  return chars
    .slice(0, SHORT_LINK_SLUG_MAX)
    .join('')
    .replace(/-+$/g, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Clipboard payload for copying an alias "as a link": the alias is the visible
 * text, while the real short URL is attached behind it as a hyperlink. Plain
 * text targets receive the alias itself.
 */
export function buildAliasClipboard(alias: string, url: string): { plain: string; html: string } {
  return {
    plain: alias,
    html: `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(alias)}</a>`,
  };
}

/** Validates a stored/requested alias: lowercase, 2-40 chars, letters/digits/hyphens. */
export function isValidLinkSlug(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value !== value.toLowerCase()) return false;
  const length = Array.from(value).length;
  if (length < SHORT_LINK_SLUG_MIN || length > SHORT_LINK_SLUG_MAX) return false;
  return LINK_SLUG_BODY.test(value);
}
