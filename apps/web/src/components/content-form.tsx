'use client';

import * as React from 'react';
import type { QrContentType, SocialPlatform } from '@qrmaster/types';
import {
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@qrmaster/ui';
import { useI18n } from '@/lib/i18n';

export type ContentValues = Record<string, unknown>;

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

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: 'Instagram',
  x: 'X (Twitter)',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  github: 'GitHub',
  snapchat: 'Snapchat',
  telegram: 'Telegram',
};

/** Fresh form values for a content type. */
export function defaultContentValues(type: QrContentType): ContentValues {
  switch (type) {
    case 'url':
      return { url: '' };
    case 'text':
      return { text: '' };
    case 'wifi':
      return { ssid: '', password: '', encryption: 'WPA', hidden: false };
    case 'vcard':
      return {
        firstName: '',
        lastName: '',
        organization: '',
        title: '',
        phone: '',
        email: '',
        website: '',
        address: '',
        note: '',
      };
    case 'phone':
      return { phone: '' };
    case 'email':
      return { email: '', subject: '', body: '' };
    case 'sms':
      return { phone: '', message: '' };
    case 'whatsapp':
      return { phone: '', message: '' };
    case 'location':
      return { latitude: '', longitude: '', label: '', provider: 'google' };
    case 'social':
      return { platform: 'instagram', handle: '' };
    case 'event':
      return { title: '', start: '', end: '', location: '', description: '' };
    case 'file':
    case 'payment':
      return { url: '' };
    case 'product':
      return { url: '', sku: '', price: '', title: '' };
    default:
      return {};
  }
}

/**
 * Converts raw form values (strings) into the typed input object expected by
 * the validation schema.
 */
export function buildContentCandidate(type: QrContentType, values: ContentValues): Record<string, unknown> {
  const str = (key: string) => (typeof values[key] === 'string' ? (values[key] as string) : '');
  switch (type) {
    case 'location': {
      const lat = str('latitude').trim();
      const lng = str('longitude').trim();
      return {
        type,
        latitude: lat === '' ? Number.NaN : Number(lat),
        longitude: lng === '' ? Number.NaN : Number(lng),
        label: str('label'),
        provider: values.provider === 'geo' ? 'geo' : 'google',
      };
    }
    case 'event': {
      const toIso = (value: string) => {
        if (!value) return '';
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '' : date.toISOString();
      };
      return {
        type,
        title: str('title'),
        start: toIso(str('start')),
        end: str('end') ? toIso(str('end')) : '',
        location: str('location'),
        description: str('description'),
      };
    }
    case 'social':
      return { type, platform: str('platform') || 'instagram', handle: str('handle') };
    case 'product':
      return {
        type,
        url: str('url'),
        sku: str('sku') || undefined,
        price: str('price') || undefined,
        title: str('title') || undefined,
      };
    case 'wifi':
      return {
        type,
        ssid: str('ssid'),
        password: str('password'),
        encryption: str('encryption') || 'WPA',
        hidden: values.hidden === true,
      };
    default: {
      const out: Record<string, unknown> = { type };
      for (const [key, value] of Object.entries(values)) out[key] = value;
      return out;
    }
  }
}

interface ContentFormProps {
  type: QrContentType;
  values: ContentValues;
  errors: Record<string, string>;
  onChange: (patch: ContentValues) => void;
}

export function ContentForm({ type, values, errors, onChange }: ContentFormProps) {
  const { t } = useI18n();

  const str = (key: string): string => (typeof values[key] === 'string' ? (values[key] as string) : '');
  const err = (key: string): string | null => (errors[key] ? t(errors[key] as never) : null);
  const set = (key: string, value: unknown) => onChange({ [key]: value });

  const text = (
    key: string,
    label: string,
    opts: {
      placeholder?: string;
      type?: string;
      optional?: boolean;
      autoFocus?: boolean;
      hint?: string;
      dir?: 'ltr' | 'rtl';
      inputMode?: React.HTMLInputTypeAttribute extends never ? never : React.InputHTMLAttributes<HTMLInputElement>['inputMode'];
      maxLength?: number;
    } = {},
  ) => (
    <Field
      label={label}
      htmlFor={`cf-${key}`}
      error={err(key)}
      optional={opts.optional ? t('common.optional') : undefined}
      hint={opts.hint}
    >
      <Input
        id={`cf-${key}`}
        type={opts.type ?? 'text'}
        value={str(key)}
        placeholder={opts.placeholder}
        autoFocus={opts.autoFocus}
        dir={opts.dir}
        inputMode={opts.inputMode}
        maxLength={opts.maxLength}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  );

  switch (type) {
    case 'url':
      return (
        <div className="grid gap-4">
          {text('url', t('gen.content.url'), {
            placeholder: 'https://example.com/landing',
            type: 'url',
            dir: 'ltr',
            inputMode: 'url',
            autoFocus: true,
          })}
        </div>
      );

    case 'file':
      return (
        <div className="grid gap-4">
          {text('url', t('gen.content.file.url'), {
            placeholder: 'https://example.com/menu.pdf',
            type: 'url',
            dir: 'ltr',
            inputMode: 'url',
            autoFocus: true,
          })}
        </div>
      );

    case 'payment':
      return (
        <div className="grid gap-4">
          {text('url', t('gen.content.payment.url'), {
            placeholder: 'https://buy.stripe.com/…',
            type: 'url',
            dir: 'ltr',
            inputMode: 'url',
            autoFocus: true,
          })}
        </div>
      );

    case 'product':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            {text('url', t('gen.content.product.url'), {
              placeholder: 'https://shop.example.com/product/123',
              type: 'url',
              dir: 'ltr',
              inputMode: 'url',
              autoFocus: true,
            })}
          </div>
          {text('title', t('gen.content.vcard.title'), { placeholder: 'Product name', optional: true })}
          {text('sku', t('gen.content.product.sku'), { placeholder: 'SKU-001', optional: true, dir: 'ltr' })}
          {text('price', t('gen.content.product.price'), { placeholder: '49.00', optional: true, dir: 'ltr' })}
        </div>
      );

    case 'text':
      return (
        <Field
          label={t('gen.content.text')}
          htmlFor="cf-text"
          error={err('text')}
          hint={`${str('text').length} / 2000`}
        >
          <Textarea
            id="cf-text"
            rows={5}
            maxLength={2000}
            autoFocus
            placeholder={t('gen.content.text')}
            value={str('text')}
            aria-invalid={Boolean(errors.text)}
            onChange={(e) => set('text', e.target.value)}
          />
        </Field>
      );

    case 'wifi': {
      const encryption = str('encryption') || 'WPA';
      return (
        <div className="grid gap-4">
          {text('ssid', t('gen.content.wifi.ssid'), { placeholder: 'Cafe-Guest', autoFocus: true, dir: 'ltr' })}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('gen.content.wifi.encryption')} htmlFor="cf-encryption">
              <Select value={encryption} onValueChange={(value) => set('encryption', value)}>
                <SelectTrigger id="cf-encryption" aria-label={t('gen.content.wifi.encryption')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
                  <SelectItem value="WEP">WEP</SelectItem>
                  <SelectItem value="nopass">{t('common.none')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {encryption !== 'nopass'
              ? text('password', t('gen.content.wifi.password'), {
                  placeholder: '••••••••',
                  optional: true,
                  dir: 'ltr',
                })
              : null}
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-4 py-3">
            <span className="text-sm font-medium">{t('gen.content.wifi.hidden')}</span>
            <Switch checked={values.hidden === true} onCheckedChange={(checked) => set('hidden', checked)} />
          </label>
        </div>
      );
    }

    case 'vcard':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          {text('firstName', t('gen.content.vcard.firstName'), { autoFocus: true })}
          {text('lastName', t('gen.content.vcard.lastName'), { optional: true })}
          {text('organization', t('gen.content.vcard.organization'), { optional: true })}
          {text('title', t('gen.content.vcard.title'), { optional: true })}
          {text('phone', t('gen.content.vcard.phone'), { type: 'tel', dir: 'ltr', inputMode: 'tel', optional: true, placeholder: '+20 100 000 0000' })}
          {text('email', t('gen.content.vcard.email'), { type: 'email', dir: 'ltr', inputMode: 'email', optional: true })}
          <div className="sm:col-span-2">
            {text('website', t('gen.content.vcard.website'), { type: 'url', dir: 'ltr', inputMode: 'url', optional: true, placeholder: 'https://example.com' })}
          </div>
          <div className="sm:col-span-2">
            {text('address', t('gen.content.vcard.address'), { optional: true })}
          </div>
          <div className="sm:col-span-2">
            <Field label={t('gen.content.vcard.note')} htmlFor="cf-note" optional={t('common.optional')}>
              <Textarea id="cf-note" rows={2} maxLength={300} value={str('note')} onChange={(e) => set('note', e.target.value)} />
            </Field>
          </div>
        </div>
      );

    case 'phone':
      return (
        <div className="grid gap-4">
          {text('phone', t('gen.content.phone.number'), {
            placeholder: '+20 100 000 0000',
            type: 'tel',
            dir: 'ltr',
            inputMode: 'tel',
            autoFocus: true,
          })}
        </div>
      );

    case 'email':
      return (
        <div className="grid gap-4">
          {text('email', t('gen.content.email.address'), { placeholder: 'hello@example.com', type: 'email', dir: 'ltr', inputMode: 'email', autoFocus: true })}
          {text('subject', t('gen.content.email.subject'), { optional: true })}
          <Field label={t('gen.content.email.body')} htmlFor="cf-body" optional={t('common.optional')}>
            <Textarea id="cf-body" rows={3} maxLength={500} value={str('body')} onChange={(e) => set('body', e.target.value)} />
          </Field>
        </div>
      );

    case 'sms':
      return (
        <div className="grid gap-4">
          {text('phone', t('gen.content.sms.number'), { placeholder: '+20 100 000 0000', type: 'tel', dir: 'ltr', inputMode: 'tel', autoFocus: true })}
          <Field label={t('gen.content.sms.message')} htmlFor="cf-message" optional={t('common.optional')}>
            <Textarea id="cf-message" rows={3} maxLength={300} value={str('message')} onChange={(e) => set('message', e.target.value)} />
          </Field>
        </div>
      );

    case 'whatsapp':
      return (
        <div className="grid gap-4">
          {text('phone', t('gen.content.whatsapp.number'), { placeholder: '+20 100 000 0000', type: 'tel', dir: 'ltr', inputMode: 'tel', autoFocus: true })}
          <Field label={t('gen.content.whatsapp.message')} htmlFor="cf-message" optional={t('common.optional')}>
            <Textarea id="cf-message" rows={3} maxLength={500} value={str('message')} onChange={(e) => set('message', e.target.value)} />
          </Field>
        </div>
      );

    case 'location':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          {text('latitude', t('gen.content.location.latitude'), { placeholder: '30.0444', inputMode: 'decimal', dir: 'ltr', autoFocus: true })}
          {text('longitude', t('gen.content.location.longitude'), { placeholder: '31.2357', inputMode: 'decimal', dir: 'ltr' })}
          {text('label', t('gen.content.location.label'), { placeholder: 'Tahrir Square', optional: true })}
          <Field label={t('gen.content.location.provider')} htmlFor="cf-location-provider">
            <Select value={str('provider') || 'google'} onValueChange={(value) => set('provider', value)}>
              <SelectTrigger id="cf-location-provider" aria-label={t('gen.content.location.provider')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="google">Google Maps</SelectItem>
                <SelectItem value="geo">geo: URI</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {t('gen.content.location.latitude')}: -90 → 90 · {t('gen.content.location.longitude')}: -180 → 180
          </p>
        </div>
      );

    case 'social':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('gen.content.social.platform')} htmlFor="cf-platform">
            <Select value={str('platform') || 'instagram'} onValueChange={(value) => set('platform', value)}>
              <SelectTrigger id="cf-platform" aria-label={t('gen.content.social.platform')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOCIAL_PLATFORMS.map((platform) => (
                  <SelectItem key={platform} value={platform}>
                    {PLATFORM_LABELS[platform]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {text('handle', t('gen.content.social.handle'), { placeholder: '@yourbrand', dir: 'ltr', autoFocus: true })}
        </div>
      );

    case 'event':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            {text('title', t('gen.content.event.title'), { placeholder: 'Product launch', autoFocus: true })}
          </div>
          {text('start', t('gen.content.event.start'), { type: 'datetime-local', dir: 'ltr' })}
          {text('end', t('gen.content.event.end'), { type: 'datetime-local', dir: 'ltr', optional: true })}
          <div className="sm:col-span-2">
            {text('location', t('gen.content.event.location'), { placeholder: 'Cairo, Egypt', optional: true })}
          </div>
          <div className="sm:col-span-2">
            <Field label={t('gen.content.event.description')} htmlFor="cf-description" optional={t('common.optional')}>
              <Textarea id="cf-description" rows={2} maxLength={500} value={str('description')} onChange={(e) => set('description', e.target.value)} />
            </Field>
          </div>
        </div>
      );

    default:
      return null;
  }
}
