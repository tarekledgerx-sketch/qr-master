import { Ionicons } from '@expo/vector-icons';
import type { TextInputProps } from 'react-native';
import {
  buildQrPayload,
  normalizePhone,
  validateUrl,
  type MessageKey,
} from '@qrmaster/core';
import type {
  QrContentInput,
  QrContentType,
  SocialPlatform,
  WifiInput,
} from '@qrmaster/types';

export type IconName = keyof typeof Ionicons.glyphMap;

export interface FieldSpec {
  key: string;
  labelKey: MessageKey;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  multiline?: boolean;
  required?: boolean;
  /** Force LTR for URLs, e-mails and phone numbers inside an RTL layout. */
  ltr?: boolean;
  maxLength?: number;
}

export interface ContentTypeSpec {
  type: QrContentType;
  icon: IconName;
  fields: FieldSpec[];
}

const URL_FIELD = (labelKey: MessageKey, placeholder = 'https://example.com'): FieldSpec => ({
  key: 'url',
  labelKey,
  placeholder,
  keyboardType: 'url',
  autoCapitalize: 'none',
  required: true,
  ltr: true,
});

export const CONTENT_TYPES: ContentTypeSpec[] = [
  { type: 'url', icon: 'link-outline', fields: [URL_FIELD('gen.content.url')] },
  {
    type: 'text',
    icon: 'text-outline',
    fields: [{ key: 'text', labelKey: 'gen.content.text', multiline: true, required: true, maxLength: 2000 }],
  },
  {
    type: 'wifi',
    icon: 'wifi-outline',
    fields: [
      { key: 'ssid', labelKey: 'gen.content.wifi.ssid', required: true, autoCapitalize: 'none' },
      {
        key: 'password',
        labelKey: 'gen.content.wifi.password',
        autoCapitalize: 'none',
        ltr: true,
        maxLength: 63,
      },
    ],
  },
  {
    type: 'vcard',
    icon: 'person-outline',
    fields: [
      { key: 'firstName', labelKey: 'gen.content.vcard.firstName', required: true, autoCapitalize: 'words' },
      { key: 'lastName', labelKey: 'gen.content.vcard.lastName', autoCapitalize: 'words' },
      { key: 'organization', labelKey: 'gen.content.vcard.organization', autoCapitalize: 'words' },
      { key: 'title', labelKey: 'gen.content.vcard.title', autoCapitalize: 'words' },
      { key: 'phone', labelKey: 'gen.content.vcard.phone', keyboardType: 'phone-pad', ltr: true },
      { key: 'email', labelKey: 'gen.content.vcard.email', keyboardType: 'email-address', autoCapitalize: 'none', ltr: true },
      { key: 'website', labelKey: 'gen.content.vcard.website', keyboardType: 'url', autoCapitalize: 'none', ltr: true },
    ],
  },
  {
    type: 'phone',
    icon: 'call-outline',
    fields: [
      {
        key: 'phone',
        labelKey: 'gen.content.phone.number',
        placeholder: '+1 555 010 2030',
        keyboardType: 'phone-pad',
        required: true,
        ltr: true,
      },
    ],
  },
  {
    type: 'email',
    icon: 'mail-outline',
    fields: [
      {
        key: 'email',
        labelKey: 'gen.content.email.address',
        placeholder: 'hello@example.com',
        keyboardType: 'email-address',
        autoCapitalize: 'none',
        required: true,
        ltr: true,
      },
      { key: 'subject', labelKey: 'gen.content.email.subject' },
      { key: 'body', labelKey: 'gen.content.email.body', multiline: true, maxLength: 1000 },
    ],
  },
  {
    type: 'sms',
    icon: 'chatbubble-ellipses-outline',
    fields: [
      {
        key: 'phone',
        labelKey: 'gen.content.sms.number',
        keyboardType: 'phone-pad',
        required: true,
        ltr: true,
      },
      { key: 'message', labelKey: 'gen.content.sms.message', multiline: true, maxLength: 500 },
    ],
  },
  {
    type: 'whatsapp',
    icon: 'logo-whatsapp',
    fields: [
      {
        key: 'phone',
        labelKey: 'gen.content.whatsapp.number',
        placeholder: '+1 555 010 2030',
        keyboardType: 'phone-pad',
        required: true,
        ltr: true,
      },
      { key: 'message', labelKey: 'gen.content.whatsapp.message', multiline: true, maxLength: 500 },
    ],
  },
  {
    type: 'location',
    icon: 'location-outline',
    fields: [
      {
        key: 'latitude',
        labelKey: 'gen.content.location.latitude',
        placeholder: '24.7136',
        keyboardType: 'numbers-and-punctuation',
        required: true,
        ltr: true,
      },
      {
        key: 'longitude',
        labelKey: 'gen.content.location.longitude',
        placeholder: '46.6753',
        keyboardType: 'numbers-and-punctuation',
        required: true,
        ltr: true,
      },
      { key: 'label', labelKey: 'gen.content.location.label' },
    ],
  },
  {
    type: 'social',
    icon: 'share-social-outline',
    fields: [
      {
        key: 'handle',
        labelKey: 'gen.content.social.handle',
        placeholder: '@username',
        autoCapitalize: 'none',
        required: true,
        ltr: true,
      },
    ],
  },
  {
    type: 'event',
    icon: 'calendar-outline',
    fields: [
      { key: 'title', labelKey: 'gen.content.event.title', required: true },
      {
        key: 'start',
        labelKey: 'gen.content.event.start',
        placeholder: '2026-12-31T18:00',
        autoCapitalize: 'none',
        required: true,
        ltr: true,
      },
      {
        key: 'end',
        labelKey: 'gen.content.event.end',
        placeholder: '2026-12-31T20:00',
        autoCapitalize: 'none',
        ltr: true,
      },
      { key: 'location', labelKey: 'gen.content.event.location' },
      { key: 'description', labelKey: 'gen.content.event.description', multiline: true },
    ],
  },
  { type: 'file', icon: 'document-outline', fields: [URL_FIELD('gen.content.file.url'), { key: 'title', labelKey: 'common.name' }] },
  {
    type: 'product',
    icon: 'pricetag-outline',
    fields: [
      URL_FIELD('gen.content.product.url'),
      { key: 'title', labelKey: 'common.name' },
      { key: 'sku', labelKey: 'gen.content.product.sku', autoCapitalize: 'characters', ltr: true },
      {
        key: 'price',
        labelKey: 'gen.content.product.price',
        placeholder: '19.99',
        keyboardType: 'decimal-pad',
        ltr: true,
      },
    ],
  },
  { type: 'payment', icon: 'card-outline', fields: [URL_FIELD('gen.content.payment.url'), { key: 'title', labelKey: 'common.name' }] },
];

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'instagram',
  'x',
  'facebook',
  'linkedin',
  'tiktok',
  'youtube',
  'github',
  'snapchat',
  'telegram',
];

export interface FormExtras {
  encryption: WifiInput['encryption'];
  hidden: boolean;
  platform: SocialPlatform;
}

export type DraftResult =
  | { ok: true; payload: string; input: QrContentInput }
  | { ok: false; error: MessageKey };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{5,15}$/;

function trimmed(values: Record<string, string>, key: string): string {
  return (values[key] ?? '').trim();
}

function optional(values: Record<string, string>, key: string): string | undefined {
  const value = trimmed(values, key);
  return value.length > 0 ? value : undefined;
}

/** Validates the form and returns the payload that would be encoded. */
export function buildDraft(
  type: QrContentType,
  values: Record<string, string>,
  extras: FormExtras,
): DraftResult {
  const spec = CONTENT_TYPES.find((item) => item.type === type);
  if (!spec) return { ok: false, error: 'error.generic' };

  for (const field of spec.fields) {
    if (field.required && trimmed(values, field.key).length === 0) {
      return { ok: false, error: 'validation.required' };
    }
  }

  if (type === 'text') {
    const text = values.text ?? '';
    if (text.length === 0) return { ok: false, error: 'validation.required' };
    if (text.length > 2000) return { ok: false, error: 'validation.textTooLong' };
  }

  if (type === 'url' || type === 'file' || type === 'product' || type === 'payment') {
    const url = validateUrl(trimmed(values, 'url'), { upgradeBareHost: true });
    if (!url.ok) {
      return { ok: false, error: url.error === 'private_host' || url.error === 'blocked_host' ? 'validation.unsafeUrl' : 'validation.url' };
    }
  }

  if (type === 'email' && !EMAIL_RE.test(trimmed(values, 'email'))) {
    return { ok: false, error: 'validation.email' };
  }

  if (type === 'phone' || type === 'sms' || type === 'whatsapp') {
    if (!PHONE_RE.test(normalizePhone(trimmed(values, 'phone')))) {
      return { ok: false, error: 'validation.phone' };
    }
  }

  if (type === 'location') {
    const lat = Number(trimmed(values, 'latitude'));
    const lng = Number(trimmed(values, 'longitude'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { ok: false, error: 'validation.coordinates' };
    }
    if (lat < -90 || lat > 90) return { ok: false, error: 'validation.latitudeRange' };
    if (lng < -180 || lng > 180) return { ok: false, error: 'validation.longitudeRange' };
  }

  if (type === 'event') {
    const start = Date.parse(trimmed(values, 'start'));
    if (Number.isNaN(start)) return { ok: false, error: 'validation.dateOrder' };
    const endRaw = trimmed(values, 'end');
    if (endRaw) {
      const end = Date.parse(endRaw);
      if (Number.isNaN(end) || end <= start) return { ok: false, error: 'validation.dateOrder' };
    }
  }

  const input = toInput(type, values, extras);
  try {
    return { ok: true, payload: buildQrPayload(input), input };
  } catch {
    return { ok: false, error: 'gen.preview.error' };
  }
}

function toInput(type: QrContentType, values: Record<string, string>, extras: FormExtras): QrContentInput {
  switch (type) {
    case 'text':
      return { type: 'text', text: values.text ?? '' };
    case 'wifi':
      return {
        type: 'wifi',
        ssid: trimmed(values, 'ssid'),
        password: optional(values, 'password'),
        encryption: extras.encryption,
        hidden: extras.hidden,
      };
    case 'vcard':
      return {
        type: 'vcard',
        firstName: trimmed(values, 'firstName'),
        lastName: optional(values, 'lastName'),
        organization: optional(values, 'organization'),
        title: optional(values, 'title'),
        phone: optional(values, 'phone'),
        email: optional(values, 'email'),
        website: optional(values, 'website'),
      };
    case 'phone':
      return { type: 'phone', phone: trimmed(values, 'phone') };
    case 'email':
      return {
        type: 'email',
        email: trimmed(values, 'email'),
        subject: optional(values, 'subject'),
        body: optional(values, 'body'),
      };
    case 'sms':
      return {
        type: 'sms',
        phone: trimmed(values, 'phone'),
        message: optional(values, 'message'),
      };
    case 'whatsapp':
      return {
        type: 'whatsapp',
        phone: trimmed(values, 'phone'),
        message: optional(values, 'message'),
      };
    case 'location':
      return {
        type: 'location',
        latitude: Number(trimmed(values, 'latitude')),
        longitude: Number(trimmed(values, 'longitude')),
        label: optional(values, 'label'),
        provider: 'google',
      };
    case 'social':
      return { type: 'social', platform: extras.platform, handle: trimmed(values, 'handle') };
    case 'event':
      return {
        type: 'event',
        title: trimmed(values, 'title'),
        start: trimmed(values, 'start'),
        end: optional(values, 'end'),
        location: optional(values, 'location'),
        description: optional(values, 'description'),
      };
    case 'file':
    case 'product':
    case 'payment':
      return {
        type,
        url: trimmed(values, 'url'),
        title: optional(values, 'title'),
        sku: optional(values, 'sku'),
        price: optional(values, 'price'),
      };
    case 'url':
    default:
      return { type: 'url', url: trimmed(values, 'url') };
  }
}
