import { describe, expect, it } from 'vitest';
import {
  buildQrPayload,
  describePayload,
  normalizeHandle,
  normalizePhone,
  toICalUtc,
} from '../qr/payloads';

describe('buildQrPayload', () => {
  it('keeps URL content untouched', () => {
    const url = 'https://example.com/path?x=1&y=2#frag';
    expect(buildQrPayload({ type: 'url', url })).toBe(url);
  });

  it('encodes plain text including unicode and Arabic', () => {
    const text = 'مرحبًا بالعالم — QR Master ✨ 你好';
    expect(buildQrPayload({ type: 'text', text })).toBe(text);
  });

  it('encodes Wi-Fi with WPA and escapes special characters', () => {
    const payload = buildQrPayload({
      type: 'wifi',
      ssid: 'Cafe;Guest:5G',
      password: 'p@ss\\word,1',
      encryption: 'WPA',
      hidden: false,
    });
    expect(payload).toBe('WIFI:T:WPA;S:Cafe\\;Guest\\:5G;P:p@ss\\\\word\\,1;;');
  });

  it('encodes open Wi-Fi without a password field', () => {
    const payload = buildQrPayload({ type: 'wifi', ssid: 'OpenNet', encryption: 'nopass' });
    expect(payload).toBe('WIFI:T:nopass;S:OpenNet;;');
  });

  it('marks hidden Wi-Fi networks', () => {
    const payload = buildQrPayload({
      type: 'wifi',
      ssid: 'Hidden',
      password: 'secret',
      encryption: 'WEP',
      hidden: true,
    });
    expect(payload).toBe('WIFI:T:WEP;S:Hidden;P:secret;H:true;;');
  });

  it('encodes a vCard with escaping and CRLF line endings', () => {
    const payload = buildQrPayload({
      type: 'vcard',
      firstName: 'Tarek',
      lastName: 'Ahmed',
      organization: 'QR, Master; Inc',
      title: 'Engineer',
      phone: '+20 100 000 0000',
      email: 'tarek@example.com',
      website: 'https://example.com',
      address: 'Cairo, Egypt',
      note: 'Line1\nLine2',
    });
    expect(payload.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true);
    expect(payload.endsWith('END:VCARD')).toBe(true);
    expect(payload).toContain('FN:Tarek Ahmed');
    expect(payload).toContain('N:Ahmed;Tarek;;;');
    expect(payload).toContain('ORG:QR\\, Master\\; Inc');
    expect(payload).toContain('TEL;TYPE=CELL:+201000000000');
    expect(payload).toContain('NOTE:Line1\\nLine2');
  });

  it('encodes Arabic contact details without corruption', () => {
    const payload = buildQrPayload({
      type: 'vcard',
      firstName: 'طارق',
      lastName: 'أحمد',
      organization: 'شركة النور',
    });
    expect(payload).toContain('FN:طارق أحمد');
    expect(payload).toContain('ORG:شركة النور');
  });

  it('encodes phone numbers preserving a leading plus', () => {
    expect(buildQrPayload({ type: 'phone', phone: '+1 (555) 123-4567' })).toBe('tel:+15551234567');
    expect(buildQrPayload({ type: 'phone', phone: '01001234567' })).toBe('tel:01001234567');
  });

  it('encodes email with optional subject and body', () => {
    expect(buildQrPayload({ type: 'email', email: 'hi@example.com' })).toBe('mailto:hi@example.com');
    const withFields = buildQrPayload({
      type: 'email',
      email: 'hi@example.com',
      subject: 'Hello there',
      body: 'A & B',
    });
    expect(withFields).toBe('mailto:hi@example.com?subject=Hello+there&body=A+%26+B');
  });

  it('encodes SMS and WhatsApp', () => {
    expect(buildQrPayload({ type: 'sms', phone: '+201000000000', message: 'Hi' })).toBe(
      'SMSTO:+201000000000:Hi',
    );
    expect(
      buildQrPayload({ type: 'whatsapp', phone: '+20 100 000 0000', message: 'مرحبا' }),
    ).toBe(`https://wa.me/201000000000?text=${encodeURIComponent('مرحبا')}`);
  });

  it('encodes location as a Google Maps URL or geo URI', () => {
    expect(
      buildQrPayload({ type: 'location', latitude: 30.0444, longitude: 31.2357 }),
    ).toBe('https://www.google.com/maps/search/?api=1&query=30.0444%2C31.2357');
    expect(
      buildQrPayload({ type: 'location', latitude: 30.0444, longitude: 31.2357, provider: 'geo' }),
    ).toBe('geo:30.0444,31.2357');
    expect(
      buildQrPayload({
        type: 'location',
        latitude: 30.0444,
        longitude: 31.2357,
        provider: 'geo',
        label: 'Tahrir',
      }),
    ).toBe('geo:30.0444,31.2357?q=30.0444,31.2357(Tahrir)');
  });

  it('rejects out-of-range coordinates', () => {
    expect(() =>
      buildQrPayload({ type: 'location', latitude: 91, longitude: 0 }),
    ).toThrow(/range/);
    expect(() =>
      buildQrPayload({ type: 'location', latitude: 0, longitude: Number.NaN }),
    ).toThrow(/Invalid/);
  });

  it('encodes social profiles and normalises handles', () => {
    expect(buildQrPayload({ type: 'social', platform: 'instagram', handle: '@qrmaster' })).toBe(
      'https://instagram.com/qrmaster',
    );
    expect(
      buildQrPayload({
        type: 'social',
        platform: 'linkedin',
        handle: 'https://linkedin.com/in/tarek/',
      }),
    ).toBe('https://linkedin.com/in/tarek');
    expect(buildQrPayload({ type: 'social', platform: 'tiktok', handle: 'qr.master' })).toBe(
      'https://tiktok.com/@qr.master',
    );
    expect(normalizeHandle('  @@name ')).toBe('name');
  });

  it('encodes calendar events in iCalendar format', () => {
    const payload = buildQrPayload({
      type: 'event',
      title: 'Launch; party',
      start: '2026-03-01T10:00:00Z',
      end: '2026-03-01T12:00:00Z',
      location: 'Cairo',
      description: 'Come\njoin us',
    });
    expect(payload).toContain('BEGIN:VCALENDAR');
    expect(payload).toContain('BEGIN:VEVENT');
    expect(payload).toContain('DTSTART:20260301T100000Z');
    expect(payload).toContain('DTEND:20260301T120000Z');
    expect(payload).toContain('SUMMARY:Launch\\; party');
    expect(payload).toContain('DESCRIPTION:Come\\njoin us');
    expect(payload).toContain('END:VCALENDAR');
  });

  it('supports file, product and payment link content', () => {
    for (const type of ['file', 'product', 'payment'] as const) {
      expect(buildQrPayload({ type, url: `https://example.com/${type}` })).toBe(
        `https://example.com/${type}`,
      );
    }
  });

  it('throws on an unsupported type', () => {
    // @ts-expect-error testing runtime guard
    expect(() => buildQrPayload({ type: 'unknown', value: 'x' })).toThrow(/Unsupported/);
  });
});

describe('helpers', () => {
  it('formats UTC iCalendar dates', () => {
    expect(toICalUtc('2026-12-31T23:59:59Z')).toBe('20261231T235959Z');
    expect(() => toICalUtc('not-a-date')).toThrow();
  });

  it('normalizes phone numbers', () => {
    expect(normalizePhone('+20 (100) 123-4567')).toBe('+201001234567');
    expect(normalizePhone('  ')).toBe('');
  });

  it('truncates long payloads for display', () => {
    expect(describePayload('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`);
    expect(describePayload('short')).toBe('short');
  });
});
