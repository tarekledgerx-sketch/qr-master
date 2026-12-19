import { validateUrl } from '@qrmaster/core';

export type ScanKind = 'url' | 'wifi' | 'vcard' | 'email' | 'phone' | 'sms' | 'geo' | 'text';

export interface WifiDetails {
  ssid: string;
  security: string;
  password: string;
  hidden: boolean;
}

export interface VCardDetails {
  name: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  note: string;
}

export interface ClassifiedScan {
  kind: ScanKind;
  raw: string;
  /** Safe http(s) URL, present only for `url` scans that pass validation. */
  safeUrl: string | null;
  /** True when the payload looks like a URL but failed the safety checks. */
  unsafeUrl: boolean;
  urlHost: string | null;
  wifi?: WifiDetails;
  vcard?: VCardDetails;
  email?: { to: string; subject: string; body: string };
  phone?: string;
  sms?: { phone: string; message: string };
  geo?: { latitude: number; longitude: number };
}

/** Decodes common backslash escapes used in WIFI:/MECARD payloads. */
export function unescapeWifi(value: string): string {
  return value
    .replace(/\\([\\,;:"])/g, '$1')
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

export function parseWifi(raw: string): WifiDetails {
  const body = raw.replace(/^WIFI:/i, '');
  const details: WifiDetails = { ssid: '', security: 'nopass', password: '', hidden: false };
  // Split on unescaped semicolons.
  const parts = body.split(/(?<!\\);/);
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).toUpperCase();
    const value = unescapeWifi(part.slice(idx + 1));
    if (key === 'S') details.ssid = value;
    else if (key === 'T') details.security = value || 'nopass';
    else if (key === 'P') details.password = value;
    else if (key === 'H') details.hidden = value === 'true';
  }
  return details;
}

export function parseVCard(raw: string): VCardDetails {
  const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const details: VCardDetails = {
    name: '',
    org: '',
    title: '',
    phone: '',
    email: '',
    website: '',
    address: '',
    note: '',
  };
  for (const line of lines) {
    // Remove grouping prefix and parameters: "item1.TEL;TYPE=CELL:123"
    const match = /^(?:[^:]*\.)?([A-Za-z-]+)(?:;[^:]*)?:(.*)$/.exec(line.trim());
    if (!match) continue;
    const key = match[1]!.toUpperCase();
    const value = match[2]!.replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').trim();
    if (key === 'FN' && !details.name) details.name = value;
    else if (key === 'N' && !details.name) {
      const bits = value.split(';').map((s) => s.trim()).filter(Boolean);
      details.name = [bits[1], bits[0]].filter(Boolean).join(' ') || bits[0] || '';
    } else if (key === 'ORG' && !details.org) details.org = value.replace(/;/g, ' ').trim();
    else if (key === 'TITLE' && !details.title) details.title = value;
    else if (key === 'TEL' && !details.phone) details.phone = value;
    else if (key === 'EMAIL' && !details.email) details.email = value;
    else if (key === 'URL' && !details.website) details.website = value;
    else if (key === 'ADR' && !details.address) {
      details.address = value.split(';').map((s) => s.trim()).filter(Boolean).join(', ');
    } else if (key === 'NOTE' && !details.note) details.note = value;
  }
  return details;
}

function tryDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Classifies raw scanned text. Links are validated with the same rules as
 * redirects (http/https only, no private hosts, no embedded credentials) and
 * are never opened automatically by the UI.
 */
export function classifyScan(rawInput: string): ClassifiedScan {
  const raw = rawInput.trim();
  const lower = raw.toLowerCase();

  if (lower.startsWith('wifi:')) {
    return { kind: 'wifi', raw, safeUrl: null, unsafeUrl: false, urlHost: null, wifi: parseWifi(raw) };
  }

  if (lower.startsWith('begin:vcard')) {
    return { kind: 'vcard', raw, safeUrl: null, unsafeUrl: false, urlHost: null, vcard: parseVCard(raw) };
  }

  if (lower.startsWith('mailto:')) {
    const address = raw.slice(7);
    const [to, query = ''] = address.split('?');
    const params = new URLSearchParams(query);
    return {
      kind: 'email',
      raw,
      safeUrl: null,
      unsafeUrl: false,
      urlHost: null,
      email: {
        to: tryDecode(to ?? ''),
        subject: params.get('subject') ?? '',
        body: params.get('body') ?? '',
      },
    };
  }

  if (lower.startsWith('tel:')) {
    return { kind: 'phone', raw, safeUrl: null, unsafeUrl: false, urlHost: null, phone: raw.slice(4) };
  }

  if (lower.startsWith('sms:') || lower.startsWith('smsto:')) {
    const body = raw.slice(raw.indexOf(':') + 1);
    const [phone, message = ''] = body.split(/[?:]/);
    return {
      kind: 'sms',
      raw,
      safeUrl: null,
      unsafeUrl: false,
      urlHost: null,
      sms: { phone: tryDecode(phone ?? ''), message: tryDecode(message) },
    };
  }

  if (lower.startsWith('geo:')) {
    const [coords] = raw.slice(4).split('?');
    const [lat, lng] = (coords ?? '').split(',');
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return {
        kind: 'geo',
        raw,
        safeUrl: null,
        unsafeUrl: false,
        urlHost: null,
        geo: { latitude, longitude },
      };
    }
  }

  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    // Private hosts are allowed for *viewing* (e.g. a router label on your own
    // network) but never opened through the confirmation flow.
    const privateAllowed = validateUrl(raw, { allowPrivateHosts: true });
    const publicOnly = validateUrl(raw);
    const host = privateAllowed.ok && privateAllowed.url ? privateAllowed.url.hostname : null;
    return {
      kind: 'url',
      raw,
      safeUrl: publicOnly.ok && publicOnly.url ? publicOnly.url.toString() : null,
      unsafeUrl: !publicOnly.ok,
      urlHost: host,
    };
  }

  // Other URI schemes (javascript:, data:, intent:, file: ...) are flagged so
  // the UI can warn instead of offering to open them.
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[a-z]:\\/i.test(raw) && !/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(raw)) {
    return { kind: 'url', raw, safeUrl: null, unsafeUrl: true, urlHost: null };
  }

  return { kind: 'text', raw, safeUrl: null, unsafeUrl: false, urlHost: null };
}

export interface DecodedImageResult {
  data: string | null;
  error: 'scan.invalid' | 'scan.imageError' | null;
}

/**
 * Decodes a QR code from an image file using jsQR. Tries a downscaled copy
 * first (fast, robust for large photos) and falls back to full resolution.
 */
export async function decodeImageFile(
  file: File,
  jsQR: (
    data: Uint8ClampedArray,
    width: number,
    height: number,
    options?: { inversionAttempts?: 'dontInvert' | 'onlyInvert' | 'attemptBoth' | 'invertFirst' },
  ) => { data: string } | null,
): Promise<DecodedImageResult> {
  if (file.size > 12 * 1024 * 1024) return { data: null, error: 'scan.imageError' };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { data: null, error: 'scan.imageError' };
  }

  const attempts = [1400, 640, 2200];
  try {
    for (const maxSide of attempts) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { data: null, error: 'scan.imageError' };
      ctx.drawImage(bitmap, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const result = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      if (result?.data) return { data: result.data, error: null };
    }
    return { data: null, error: 'scan.invalid' };
  } catch {
    return { data: null, error: 'scan.imageError' };
  } finally {
    bitmap.close();
  }
}
