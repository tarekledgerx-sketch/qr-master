import { describe, expect, it } from 'vitest';
import { isValidLinkSlug, normalizeLinkAlias } from '../links';

describe('normalizeLinkAlias', () => {
  it('lower-cases Latin phrases and turns spaces into single hyphens', () => {
    expect(normalizeLinkAlias('  My Store  ')).toBe('my-store');
    expect(normalizeLinkAlias('Login')).toBe('login');
    expect(normalizeLinkAlias('hello_world!!')).toBe('hello-world');
    expect(normalizeLinkAlias('a---b')).toBe('a-b');
  });

  it('keeps Arabic words and phrases and strips diacritics', () => {
    expect(normalizeLinkAlias('متجر أحمد')).toBe('متجر-أحمد');
    expect(normalizeLinkAlias('مُتجر')).toBe('متجر');
    expect(normalizeLinkAlias('  متجر-احمد  ')).toBe('متجر-احمد');
  });

  it('drops unsupported characters and caps the length at 40', () => {
    expect(normalizeLinkAlias('???')).toBe('');
    expect(normalizeLinkAlias('my shop 🚀')).toBe('my-shop');
    const long = normalizeLinkAlias('a'.repeat(39) + ' bbbbb');
    expect(long).toBe('a'.repeat(39));
    expect(Array.from(long).length).toBeLessThanOrEqual(40);
  });
});

describe('isValidLinkSlug', () => {
  it('accepts lowercase Latin/Arabic aliases and digits', () => {
    expect(isValidLinkSlug('login')).toBe(true);
    expect(isValidLinkSlug('my-shop-2')).toBe(true);
    expect(isValidLinkSlug('متجر-احمد')).toBe(true);
    expect(isValidLinkSlug('متجري123')).toBe(true);
  });

  it('rejects too short/long, uppercase, punctuation and unsafe values', () => {
    expect(isValidLinkSlug('a')).toBe(false);
    expect(isValidLinkSlug('a'.repeat(41))).toBe(false);
    expect(isValidLinkSlug('MyShop')).toBe(false);
    expect(isValidLinkSlug('-shop')).toBe(false);
    expect(isValidLinkSlug('shop-')).toBe(false);
    expect(isValidLinkSlug('my--shop')).toBe(false);
    expect(isValidLinkSlug('my shop')).toBe(false);
    expect(isValidLinkSlug('shop/path')).toBe(false);
    expect(isValidLinkSlug('shop?x=1')).toBe(false);
    expect(isValidLinkSlug('shop.example')).toBe(false);
    expect(isValidLinkSlug('javascript:alert(1)')).toBe(false);
    expect(isValidLinkSlug('')).toBe(false);
    expect(isValidLinkSlug(null)).toBe(false);
    expect(isValidLinkSlug(123)).toBe(false);
  });
});
