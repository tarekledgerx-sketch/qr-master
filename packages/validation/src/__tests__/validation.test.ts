import { describe, expect, it } from 'vitest';
import {
  createQrSchema,
  flattenIssues,
  loginSchema,
  qrContentSchema,
  registerSchema,
  validateDynamicDestination,
  validateEncodableUrl,
  validateQrContent,
} from '../index';

describe('auth schemas', () => {
  it('accepts a valid login', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'secret' }).success).toBe(true);
  });

  it('rejects malformed emails and empty passwords', () => {
    const res = loginSchema.safeParse({ email: 'not-an-email', password: '' });
    expect(res.success).toBe(false);
    if (!res.success) {
      const issues = flattenIssues(res.error);
      expect(issues.email).toBe('validation.email');
      expect(issues.password).toBe('validation.required');
    }
  });

  it('validates registration strength and confirmation', () => {
    const weak = registerSchema.safeParse({
      fullName: 'Tarek',
      email: 't@example.com',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.success).toBe(false);
    const mismatch = registerSchema.safeParse({
      fullName: 'Tarek',
      email: 't@example.com',
      password: 'password1',
      confirmPassword: 'password2',
    });
    expect(mismatch.success).toBe(false);
    const ok = registerSchema.safeParse({
      fullName: 'Tarek',
      email: 't@example.com',
      password: 'password1',
      confirmPassword: 'password1',
    });
    expect(ok.success).toBe(true);
  });
});

describe('QR content schemas', () => {
  it('validates each of the 14 content types', () => {
    const cases: unknown[] = [
      { type: 'url', url: 'https://example.com' },
      { type: 'text', text: 'مرحبا' },
      { type: 'wifi', ssid: 'Cafe', password: 'secret', encryption: 'WPA', hidden: false },
      { type: 'vcard', firstName: 'Tarek', email: 't@example.com' },
      { type: 'phone', phone: '+201000000000' },
      { type: 'email', email: 't@example.com', subject: 'Hi' },
      { type: 'sms', phone: '+201000000000', message: 'Hi' },
      { type: 'whatsapp', phone: '+201000000000', message: 'Hi' },
      { type: 'location', latitude: 30.04, longitude: 31.23 },
      { type: 'social', platform: 'instagram', handle: '@qrmaster' },
      { type: 'event', title: 'Launch', start: '2026-03-01T10:00:00Z' },
      { type: 'file', url: 'https://example.com/file.pdf' },
      { type: 'product', url: 'https://example.com/p/1', sku: 'SKU1', price: '10' },
      { type: 'payment', url: 'https://pay.example.com/abc' },
    ];
    for (const input of cases) {
      const result = validateQrContent(input);
      expect(result.success, JSON.stringify(input)).toBe(true);
    }
  });

  it('rejects non-http urls for link types', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com', 'example.com']) {
      expect(qrContentSchema.safeParse({ type: 'url', url }).success, url).toBe(false);
    }
  });

  it('rejects event end before start', () => {
    const res = validateQrContent({
      type: 'event',
      title: 'Bad',
      start: '2026-03-01T12:00:00Z',
      end: '2026-03-01T10:00:00Z',
    });
    expect(res.success).toBe(false);
  });

  it('rejects invalid coordinates and phone numbers', () => {
    expect(validateQrContent({ type: 'location', latitude: 100, longitude: 0 }).success).toBe(false);
    expect(validateQrContent({ type: 'phone', phone: 'abc' }).success).toBe(false);
    expect(validateQrContent({ type: 'whatsapp', phone: '12' }).success).toBe(false);
  });

  it('rejects overly long text', () => {
    expect(validateQrContent({ type: 'text', text: 'a'.repeat(2001) }).success).toBe(false);
    expect(validateQrContent({ type: 'text', text: 'a'.repeat(2000) }).success).toBe(true);
  });

  it('rejects unknown content types', () => {
    expect(validateQrContent({ type: 'eval', payload: 'x' }).success).toBe(false);
  });
});

describe('URL destination guards', () => {
  it('allows http(s) URLs for static encoding', () => {
    expect(validateEncodableUrl('https://example.com').ok).toBe(true);
    expect(validateEncodableUrl('http://192.168.1.10/status').ok).toBe(true);
    expect(validateEncodableUrl('example.com').ok).toBe(false);
    expect(validateEncodableUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateEncodableUrl('').error).toBe('validation.required');
  });

  it('blocks private and dangerous destinations for dynamic redirects', () => {
    for (const bad of [
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.1.2.3',
      'http://192.168.0.1',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'https://user:pass@example.com',
      'javascript:alert(1)',
      'ftp://example.com',
      'http://intranet.local',
    ]) {
      const result = validateDynamicDestination(bad);
      expect(result.ok, bad).toBe(false);
    }
    expect(validateDynamicDestination('https://example.com/landing').ok).toBe(true);
  });
});

describe('createQrSchema', () => {
  it('validates a complete QR create payload', () => {
    const res = createQrSchema.safeParse({
      name: 'Menu',
      mode: 'dynamic',
      type: 'url',
      content: { type: 'url', url: 'https://example.com' },
      design: {
        fgColor: '#000000',
        bgColor: '#ffffff',
        transparentBg: false,
        useGradient: false,
        gradientColor: '#6366f1',
        gradientType: 'linear',
        dotStyle: 'rounded',
        cornerStyle: 'rounded',
        eyeStyle: 'rounded',
        logoDataUrl: null,
        logoSize: 0.2,
        frame: 'none',
        label: '',
        ctaText: '',
        size: 1024,
        margin: 4,
        errorCorrectionLevel: 'M',
      },
    });
    expect(res.success).toBe(true);
  });

  it('rejects an empty name and invalid design colour', () => {
    const res = createQrSchema.safeParse({
      name: '',
      mode: 'static',
      type: 'url',
      content: {},
      design: { fgColor: 'red' },
    });
    expect(res.success).toBe(false);
  });
});
