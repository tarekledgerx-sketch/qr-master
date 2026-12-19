import { describe, expect, it } from 'vitest';
import {
  isBlockedHostname,
  isPrivateIpv4,
  isPrivateIpv6,
  isSameOrigin,
  validateRedirectTarget,
  validateUrl,
} from '../qr/url-safety';
import { generateShortCode, isValidShortCode } from '../qr/short-code';

describe('validateUrl', () => {
  it('accepts public http and https URLs', () => {
    expect(validateUrl('https://example.com/a?b=c').ok).toBe(true);
    expect(validateUrl('http://example.com').ok).toBe(true);
  });

  it('rejects dangerous or unsupported schemes', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'ftp://example.com',
      'blob:https://example.com/123',
    ]) {
      const result = validateUrl(bad);
      expect(result.ok, bad).toBe(false);
      expect(result.error, bad).toBe('scheme');
    }
  });

  it('rejects embedded credentials', () => {
    expect(validateUrl('https://user:pass@example.com').error).toBe('credentials');
    expect(validateUrl('https://user@example.com').error).toBe('credentials');
  });

  it('rejects empty, invalid and overlong URLs', () => {
    expect(validateUrl('').error).toBe('empty');
    expect(validateUrl('https://').error).toBe('invalid');
    expect(validateUrl('https://exa mple.com').error).toBe('invalid');
    expect(validateUrl(`https://example.com/${'a'.repeat(2100)}`).error).toBe('too_long');
    expect(validateUrl(42).error).toBe('empty');
  });

  it('requires an explicit scheme unless upgrading bare hosts', () => {
    expect(validateUrl('example.com').error).toBe('scheme');
    const upgraded = validateUrl('example.com/path', { upgradeBareHost: true });
    expect(upgraded.ok).toBe(true);
    expect(upgraded.url?.toString()).toBe('https://example.com/path');
  });

  it('blocks private and loopback hosts by default', () => {
    for (const host of [
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.0.0.5',
      'http://192.168.1.1',
      'http://172.16.0.1',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/',
      'http://service.internal',
      'http://printer.local',
      'http://metadata.google.internal',
      'http://100.64.0.1',
    ]) {
      const result = validateUrl(host);
      expect(result.ok, host).toBe(false);
      expect(result.error, host).toBe('private_host');
    }
  });

  it('allows private hosts only when explicitly requested (non-redirect use)', () => {
    const result = validateUrl('http://192.168.1.50/admin', { allowPrivateHosts: true });
    expect(result.ok).toBe(true);
  });

  it('does not treat public IPs as private', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.32.0.1', '192.169.0.1']) {
      expect(isPrivateIpv4(ip), ip).toBe(false);
      expect(isBlockedHostname(ip), ip).toBe(false);
    }
  });
});

describe('validateRedirectTarget', () => {
  it('is stricter than general URL validation', () => {
    expect(validateRedirectTarget('example.com').ok).toBe(false);
    expect(validateRedirectTarget('http://localhost/').ok).toBe(false);
    expect(validateRedirectTarget('https://qr-master.example/promo').ok).toBe(true);
  });
});

describe('isPrivateIpv6', () => {
  it('detects loopback, link-local and unique-local ranges', () => {
    expect(isPrivateIpv6('::1')).toBe(true);
    expect(isPrivateIpv6('[fe80::1]')).toBe(true);
    expect(isPrivateIpv6('fd12:3456::1')).toBe(true);
    expect(isPrivateIpv6('2606:4700:4700::1111')).toBe(false);
  });
});

describe('isSameOrigin', () => {
  it('compares protocol, host and port', () => {
    expect(isSameOrigin('https://a.com/x', 'https://a.com/y')).toBe(true);
    expect(isSameOrigin('http://a.com', 'https://a.com')).toBe(false);
    expect(isSameOrigin('https://a.com:444', 'https://a.com')).toBe(false);
    expect(isSameOrigin('not a url', 'https://a.com')).toBe(false);
  });
});

describe('generateShortCode', () => {
  it('generates codes of the requested length using base62', () => {
    for (const length of [6, 8, 12, 16]) {
      const code = generateShortCode(length);
      expect(code).toHaveLength(length);
      expect(isValidShortCode(code)).toBe(true);
    }
  });

  it('does not repeat across many generations', () => {
    const set = new Set(Array.from({ length: 2000 }, () => generateShortCode(8)));
    expect(set.size).toBe(2000);
  });

  it('validates length bounds', () => {
    expect(() => generateShortCode(4)).toThrow();
    expect(() => generateShortCode(20)).toThrow();
    expect(() => generateShortCode(8.5)).toThrow();
  });

  it('rejects malformed short codes', () => {
    expect(isValidShortCode('abc')).toBe(false);
    expect(isValidShortCode('abc-def-123')).toBe(false);
    expect(isValidShortCode('https://x')).toBe(false);
    expect(isValidShortCode(null)).toBe(false);
  });
});
