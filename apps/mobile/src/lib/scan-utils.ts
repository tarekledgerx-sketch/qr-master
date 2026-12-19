import { validateUrl } from '@qrmaster/core';
import type { QrContentType } from '@qrmaster/types';

/**
 * Best-effort classification of scanned payloads for display. It never decides
 * whether something is safe to open — that is `openableUrl` below.
 */
export function detectScanType(payload: string): QrContentType | null {
  const value = payload.trim();
  if (/^WIFI:/i.test(value)) return 'wifi';
  if (/^BEGIN:VCARD/i.test(value)) return 'vcard';
  if (/^BEGIN:VEVENT/i.test(value)) return 'event';
  if (/^mailto:/i.test(value)) return 'email';
  if (/^tel:/i.test(value)) return 'phone';
  if (/^smsto:/i.test(value)) return 'sms';
  if (/^geo:/i.test(value)) return 'location';
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(value)) return 'whatsapp';
  if (/^https?:\/\//i.test(value)) return 'url';
  return null;
}

/**
 * Returns a normalised http(s) URL only when it is safe to hand to the OS.
 * Non-web schemes (tel:, sms:, file:, javascript:, intent:, …) and private
 * hosts are rejected so a malicious QR code cannot trigger them.
 */
export function openableUrl(payload: string): string | null {
  const result = validateUrl(payload, { upgradeBareHost: true });
  if (!result.ok || !result.url) return null;
  return result.url.toString();
}
