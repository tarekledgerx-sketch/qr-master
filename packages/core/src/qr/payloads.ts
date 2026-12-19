import type {
  EmailInput,
  EventInput,
  LocationInput,
  PhoneInput,
  QrContentInput,
  SmsInput,
  SocialInput,
  SocialPlatform,
  TextInput,
  UrlInput,
  VCardInput,
  WhatsAppInput,
  WifiInput,
} from '@qrmaster/types';

/**
 * Escapes a value for the WIFI: payload grammar (ZXing / Android convention).
 * Special characters `\ ; , : "` must be backslash escaped.
 */
export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** Escapes a value for vCard 3.0 text fields. */
export function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Escapes iCalendar text values (RFC 5545). */
export function escapeICalValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Normalises a phone number to a dial-safe form: keeps a single leading `+`. */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

/** Removes a leading @ and, for profile URLs, keeps the last path segment. */
export function normalizeHandle(raw: string): string {
  let value = raw.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const segments = new URL(value).pathname.split('/').filter(Boolean);
      value = segments[segments.length - 1] ?? '';
    } catch {
      /* fall through to plain cleanup */
    }
  } else if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(value)) {
    const segments = value.split('/').filter(Boolean);
    value = segments[segments.length - 1] ?? '';
  }
  return value.replace(/^@+/, '').replace(/\/+$/, '');
}

export const SOCIAL_URL_TEMPLATES: Record<SocialPlatform, (handle: string) => string> = {
  instagram: (h) => `https://instagram.com/${h}`,
  x: (h) => `https://x.com/${h}`,
  facebook: (h) => `https://facebook.com/${h}`,
  linkedin: (h) => `https://linkedin.com/in/${h}`,
  tiktok: (h) => `https://tiktok.com/@${h}`,
  youtube: (h) => `https://youtube.com/@${h}`,
  github: (h) => `https://github.com/${h}`,
  snapchat: (h) => `https://snapchat.com/add/${h}`,
  telegram: (h) => `https://t.me/${h}`,
};

/** Formats a Date (or ISO string) as an iCalendar UTC timestamp: 20240131T090000Z */
export function toICalUtc(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date');
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function buildWifi(input: WifiInput): string {
  const encryption = input.encryption === 'nopass' ? 'nopass' : input.encryption;
  const parts = [
    `T:${encryption}`,
    `S:${escapeWifiValue(input.ssid)}`,
    encryption === 'nopass' ? '' : `P:${escapeWifiValue(input.password ?? '')}`,
    input.hidden ? 'H:true' : '',
  ].filter(Boolean);
  return `WIFI:${parts.join(';')};;`;
}

function buildVCard(input: VCardInput): string {
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVCardValue(input.lastName ?? '')};${escapeVCardValue(input.firstName)};;;`,
    `FN:${escapeVCardValue([input.firstName, input.lastName].filter(Boolean).join(' '))}`,
  ];
  if (input.organization) lines.push(`ORG:${escapeVCardValue(input.organization)}`);
  if (input.title) lines.push(`TITLE:${escapeVCardValue(input.title)}`);
  if (input.phone) lines.push(`TEL;TYPE=CELL:${normalizePhone(input.phone)}`);
  if (input.email) lines.push(`EMAIL;TYPE=INTERNET:${input.email.trim()}`);
  if (input.website) lines.push(`URL:${input.website.trim()}`);
  if (input.address) lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(input.address)};;;;`);
  if (input.note) lines.push(`NOTE:${escapeVCardValue(input.note)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

function buildEvent(input: EventInput): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR Master//QR Master//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@qrmaster.app`,
    `DTSTAMP:${toICalUtc(new Date())}`,
    `DTSTART:${toICalUtc(input.start)}`,
    `SUMMARY:${escapeICalValue(input.title)}`,
  ];
  if (input.end) lines.push(`DTEND:${toICalUtc(input.end)}`);
  if (input.location) lines.push(`LOCATION:${escapeICalValue(input.location)}`);
  if (input.description) lines.push(`DESCRIPTION:${escapeICalValue(input.description)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

function buildEmail(input: EmailInput): string {
  const params = new URLSearchParams();
  if (input.subject) params.set('subject', input.subject);
  if (input.body) params.set('body', input.body);
  const query = params.toString();
  return `mailto:${input.email.trim()}${query ? `?${query}` : ''}`;
}

function buildSms(input: SmsInput): string {
  const phone = normalizePhone(input.phone);
  return input.message ? `SMSTO:${phone}:${input.message}` : `SMSTO:${phone}:`;
}

function buildWhatsApp(input: WhatsAppInput): string {
  const phone = normalizePhone(input.phone).replace(/^\+/, '');
  const query = input.message ? `?text=${encodeURIComponent(input.message)}` : '';
  return `https://wa.me/${phone}${query}`;
}

function buildLocation(input: LocationInput): string {
  const lat = Number(input.latitude);
  const lng = Number(input.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Invalid coordinates');
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error('Coordinates out of range');
  }
  if (input.provider === 'geo') {
    const label = input.label ? `(${encodeURIComponent(input.label)})` : '';
    return `geo:${lat},${lng}${label ? `?q=${lat},${lng}${label}` : ''}`;
  }
  const query = `${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function buildSocial(input: SocialInput): string {
  const template = SOCIAL_URL_TEMPLATES[input.platform];
  if (!template) throw new Error(`Unsupported platform: ${input.platform}`);
  const handle = normalizeHandle(input.handle);
  if (!handle) throw new Error('Empty social handle');
  return template(encodeURIComponent(handle).replace(/%40/g, '@'));
}

function buildUrl(input: UrlInput): string {
  return input.url.trim();
}

/**
 * Builds the raw string that gets encoded into a QR symbol.
 * Throws on structurally invalid input — callers should validate first.
 */
export function buildQrPayload(input: QrContentInput): string {
  switch (input.type) {
    case 'wifi':
      return buildWifi(input);
    case 'vcard':
      return buildVCard(input);
    case 'event':
      return buildEvent(input);
    case 'phone':
      return `tel:${normalizePhone((input as PhoneInput).phone)}`;
    case 'email':
      return buildEmail(input);
    case 'sms':
      return buildSms(input);
    case 'whatsapp':
      return buildWhatsApp(input);
    case 'location':
      return buildLocation(input);
    case 'social':
      return buildSocial(input);
    case 'url':
    case 'file':
    case 'product':
    case 'payment':
      return buildUrl(input);
    case 'text':
      return (input as TextInput).text;
    default: {
      const exhaustive: never = input;
      throw new Error(`Unsupported QR content type: ${JSON.stringify(exhaustive)}`);
    }
  }
}

/** A short, human readable description of encoded content (for lists / previews). */
export function describePayload(payload: string, maxLength = 80): string {
  const singleLine = payload.replace(/\r?\n/g, ' ').trim();
  return singleLine.length > maxLength ? `${singleLine.slice(0, maxLength - 1)}…` : singleLine;
}
