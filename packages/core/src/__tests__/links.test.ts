import { describe, expect, it } from 'vitest';
import { buildAliasClipboard, isValidLinkSlug, normalizeLinkAlias } from '../links';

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

describe('buildAliasClipboard', () => {
  it('uses the alias as the visible text and keeps the URL as the hidden link target', () => {
    const url = 'https://lnptokrmdnhnkdinetgt.supabase.co/functions/v1/r/%D9%85%D8%AA%D8%AC%D8%B1';
    const payload = buildAliasClipboard('متجر-احمد', url);
    expect(payload.plain).toBe('متجر-احمد');
    expect(payload.html).toBe(
      `<a href="${url}" target="_blank" rel="noopener noreferrer">متجر-احمد</a>`,
    );
  });

  it('escapes HTML metacharacters in both the alias and the URL', () => {
    const payload = buildAliasClipboard('a<b>&"', 'https://example.com/?a=1&b="2"');
    expect(payload.plain).toBe('a<b>&"');
    expect(payload.html).toContain('href="https://example.com/?a=1&amp;b=&quot;2&quot;"');
    expect(payload.html).toContain('>a&lt;b&gt;&amp;&quot;</a>');
  });
});
