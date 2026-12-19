const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODE_PATTERN = /^[0-9A-Za-z]{6,16}$/;

/**
 * Cryptographically strong, unbiased base62 identifier.
 * Rejection sampling keeps the distribution uniform (no modulo bias).
 */
export function generateShortCode(length = 8): string {
  if (!Number.isInteger(length) || length < 6 || length > 16) {
    throw new Error('Short code length must be an integer between 6 and 16');
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('A cryptographically secure random source is required');
  }
  const max = 256 - (256 % ALPHABET.length); // 248
  const out: string[] = [];
  const buffer = new Uint8Array(length * 2);
  while (out.length < length) {
    cryptoObj.getRandomValues(buffer);
    for (let i = 0; i < buffer.length && out.length < length; i += 1) {
      const byte = buffer[i] as number;
      if (byte < max) out.push(ALPHABET[byte % ALPHABET.length] as string);
    }
  }
  return out.join('');
}

export function isValidShortCode(code: unknown): code is string {
  return typeof code === 'string' && CODE_PATTERN.test(code);
}

/** Random opaque identifier for local records (not a UUID dependency). */
export function createId(prefix = ''): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.randomUUID) {
    return `${prefix}${cryptoObj.randomUUID()}`;
  }
  return `${prefix}${generateShortCode(8)}${Date.now().toString(36)}`;
}
