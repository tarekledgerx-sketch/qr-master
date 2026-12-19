import { describe, expect, it } from 'vitest';
import { detectScanType, openableUrl } from '../scan-utils';

describe('scan helpers', () => {
  it('classifies common payload shapes', () => {
    expect(detectScanType('WIFI:T:WPA;S:Office;P:secret;;')).toBe('wifi');
    expect(detectScanType('BEGIN:VCARD\nVERSION:3.0\nFN:A')).toBe('vcard');
    expect(detectScanType('mailto:a@example.com')).toBe('email');
    expect(detectScanType('tel:+15550100')).toBe('phone');
    expect(detectScanType('SMSTO:+15550100:hi')).toBe('sms');
    expect(detectScanType('geo:24.7,46.6')).toBe('location');
    expect(detectScanType('https://wa.me/15550100')).toBe('whatsapp');
    expect(detectScanType('https://example.com/page')).toBe('url');
    expect(detectScanType('just some text')).toBeNull();
  });

  it('only exposes safe http(s) destinations', () => {
    expect(openableUrl('https://example.com/page')).toBe('https://example.com/page');
    expect(openableUrl('example.com')).toBe('https://example.com/');
    expect(openableUrl('javascript:alert(1)')).toBeNull();
    expect(openableUrl('file:///etc/passwd')).toBeNull();
    expect(openableUrl('tel:+15550100')).toBeNull();
    expect(openableUrl('http://localhost:3000')).toBeNull();
    expect(openableUrl('http://192.168.1.10/admin')).toBeNull();
    expect(openableUrl('')).toBeNull();
  });
});
