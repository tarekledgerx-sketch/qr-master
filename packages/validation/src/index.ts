import { z } from 'zod';
import { QR_CONTENT_TYPES } from '@qrmaster/types';

/**
 * Validation schemas shared by web, admin, mobile and Edge Functions.
 * Error messages are i18n keys (see @qrmaster/core dictionaries).
 */

const REQ = 'validation.required';

export const emailSchema = z
  .string()
  .trim()
  .min(1, REQ)
  .max(254, 'validation.tooLong')
  .email('validation.email');

export const passwordSchema = z
  .string()
  .min(8, 'validation.passwordLength')
  .max(128, 'validation.tooLong')
  .regex(/\d/, 'validation.passwordNumber');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, REQ).max(128, 'validation.tooLong'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, REQ).max(80, 'validation.tooLong'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, REQ),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation.passwordMatch',
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, REQ),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation.passwordMatch',
  });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, REQ).max(80, 'validation.tooLong'),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .url('validation.url')
    .refine((v) => /^https?:\/\//i.test(v), 'validation.url')
    .or(z.literal('')),
  locale: z.enum(['en', 'ar']),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/* ------------------------------ QR design ------------------------------- */

const hexColor = z
  .string()
  .trim()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'validation.required');

const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export const qrDesignSchema = z.object({
  fgColor: hexColor,
  bgColor: hexColor,
  transparentBg: z.boolean(),
  useGradient: z.boolean(),
  gradientColor: hexColor,
  gradientType: z.enum(['linear', 'radial']),
  dotStyle: z.enum(['square', 'rounded', 'dots', 'classy', 'diamond']),
  cornerStyle: z.enum(['square', 'rounded', 'extra-rounded', 'dot']),
  eyeStyle: z.enum(['square', 'rounded', 'circle', 'leaf']),
  logoDataUrl: z
    .string()
    .max(1_500_000, 'validation.fileSize')
    .refine((v) => LOGO_DATA_URL.test(v), 'validation.fileType')
    .nullable(),
  logoSize: z.number().min(0.1).max(0.3),
  frame: z.enum(['none', 'simple', 'rounded', 'bottom-label', 'top-label', 'badge']),
  label: z.string().max(60, 'validation.tooLong'),
  ctaText: z.string().max(40, 'validation.tooLong'),
  size: z.number().int().min(128).max(4096),
  margin: z.number().int().min(0).max(10),
  errorCorrectionLevel: z.enum(['L', 'M', 'Q', 'H']),
});

/* ---------------------------- QR content -------------------------------- */

const phoneString = z
  .string()
  .trim()
  .min(5, 'validation.phone')
  .max(24, 'validation.phone')
  .regex(/^\+?[\d\s().-]{5,24}$/, 'validation.phone');

const httpUrl = z
  .string()
  .trim()
  .min(1, REQ)
  .max(2048, 'validation.tooLong')
  .url('validation.url')
  .refine((value) => /^https?:\/\//i.test(value), 'validation.url');

const optionalUrl = z.union([httpUrl, z.literal('')]).optional();

export const wifiSchema = z.object({
  type: z.literal('wifi'),
  ssid: z.string().trim().min(1, REQ).max(64, 'validation.tooLong'),
  password: z.string().max(128, 'validation.tooLong').optional().default(''),
  encryption: z.enum(['WPA', 'WEP', 'nopass']),
  hidden: z.boolean().optional().default(false),
});

export const vcardSchema = z.object({
  type: z.literal('vcard'),
  firstName: z.string().trim().min(1, REQ).max(60),
  lastName: z.string().trim().max(60).optional().default(''),
  organization: z.string().trim().max(100).optional().default(''),
  title: z.string().trim().max(100).optional().default(''),
  phone: z.union([phoneString, z.literal('')]).optional().default(''),
  email: z.union([emailSchema, z.literal('')]).optional().default(''),
  website: optionalUrl,
  address: z.string().trim().max(200).optional().default(''),
  note: z.string().trim().max(300).optional().default(''),
});

const isoDate = z
  .string()
  .min(1, REQ)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'validation.required');

const eventBaseSchema = z.object({
  type: z.literal('event'),
  title: z.string().trim().min(1, REQ).max(120),
  start: isoDate,
  end: z.union([isoDate, z.literal('')]).optional(),
  location: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
});

/** Event content with chronological validation. */
export const eventSchema = eventBaseSchema.refine(
  (data) => !data.end || new Date(data.end).getTime() > new Date(data.start).getTime(),
  { path: ['end'], message: 'validation.dateOrder' },
);

export const socialSchema = z.object({
  type: z.literal('social'),
  platform: z.enum([
    'instagram',
    'x',
    'facebook',
    'linkedin',
    'tiktok',
    'youtube',
    'github',
    'snapchat',
    'telegram',
  ]),
  handle: z
    .string()
    .trim()
    .min(1, REQ)
    .max(120, 'validation.tooLong')
    .regex(/^(@{0,2}|https?:\/\/)[A-Za-z0-9._\-/]+$/, 'validation.handle'),
});

export const locationSchema = z.object({
  type: z.literal('location'),
  latitude: z.number().min(-90, 'validation.latitudeRange').max(90, 'validation.latitudeRange'),
  longitude: z.number().min(-180, 'validation.longitudeRange').max(180, 'validation.longitudeRange'),
  label: z.string().trim().max(80).optional().default(''),
  provider: z.enum(['google', 'geo']).optional().default('google'),
});

export const urlSchema = z.object({
  type: z.enum(['url', 'file', 'product', 'payment']),
  url: httpUrl,
  title: z.string().trim().max(120).optional(),
  sku: z.string().trim().max(60).optional(),
  price: z.string().trim().max(30).optional(),
});

export const textSchema = z.object({
  type: z.literal('text'),
  text: z.string().min(1, REQ).max(2000, 'validation.textTooLong'),
});

export const phoneSchema = z.object({ type: z.literal('phone'), phone: phoneString });

export const emailContentSchema = z.object({
  type: z.literal('email'),
  email: emailSchema,
  subject: z.string().trim().max(150).optional().default(''),
  body: z.string().trim().max(500).optional().default(''),
});

export const smsSchema = z.object({
  type: z.literal('sms'),
  phone: phoneString,
  message: z.string().trim().max(300).optional().default(''),
});

export const whatsappSchema = z.object({
  type: z.literal('whatsapp'),
  phone: phoneString,
  message: z.string().trim().max(500).optional().default(''),
});

export const qrContentSchema = z.discriminatedUnion('type', [
  urlSchema,
  textSchema,
  wifiSchema,
  vcardSchema,
  phoneSchema,
  emailContentSchema,
  smsSchema,
  whatsappSchema,
  locationSchema,
  socialSchema,
  eventBaseSchema,
]);

export type QrContentData = z.infer<typeof qrContentSchema>;

/** Convenience for `safeParse` on raw form data, including chronological checks. */
export function validateQrContent(input: unknown) {
  const result = qrContentSchema.safeParse(input);
  if (result.success && result.data.type === 'event') {
    const event = eventSchema.safeParse(result.data);
    if (!event.success) return { success: false as const, error: event.error };
  }
  return result;
}

/** A URL that a user is allowed to encode. Private hosts are permitted here. */
export function validateEncodableUrl(value: unknown) {
  if (typeof value !== 'string' || value.trim() === '') {
    return { ok: false as const, error: 'validation.required' };
  }
  const trimmed = value.trim();
  if (trimmed.length > 2048) return { ok: false as const, error: 'validation.tooLong' };
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false as const, error: 'validation.url' };
    }
    if (!url.hostname) return { ok: false as const, error: 'validation.url' };
    return { ok: true as const, value: url.toString() };
  } catch {
    return { ok: false as const, error: 'validation.url' };
  }
}

/** Dynamic QR destinations are always public http(s) URLs. */
export function validateDynamicDestination(value: unknown) {
  if (typeof value !== 'string' || value.trim() === '') {
    return { ok: false as const, error: 'validation.required' };
  }
  const trimmed = value.trim();
  if (trimmed.length > 2048) return { ok: false as const, error: 'validation.tooLong' };
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false as const, error: 'validation.unsafeUrl' };
    }
    if (url.username || url.password) {
      return { ok: false as const, error: 'validation.unsafeUrl' };
    }
    if (isPrivateOrBlockedHost(url.hostname)) {
      return { ok: false as const, error: 'validation.unsafeUrl' };
    }
    return { ok: true as const, value: url.toString() };
  } catch {
    return { ok: false as const, error: 'validation.url' };
  }
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (['localhost', 'metadata.google.internal', 'metadata', 'instance-data'].includes(host)) return true;
  if (['.localhost', '.local', '.internal', '.home.arpa', '.onion'].some((s) => host.endsWith(s))) return true;
  if (host === '::1' || host === '::' || host.startsWith('fe80') || /^f[cd][0-9a-f]{2}/.test(host)) return true;
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (v4.slice(1).some((p) => Number(p) > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

/* ------------------------------ QR record ------------------------------- */

export const qrModeSchema = z.enum(['static', 'dynamic']);
export const qrContentTypeSchema = z.enum(QR_CONTENT_TYPES);

export const qrNameSchema = z.string().trim().min(1, REQ).max(80, 'validation.tooLong');

export const createQrSchema = z.object({
  name: qrNameSchema,
  mode: qrModeSchema,
  type: qrContentTypeSchema,
  content: z.record(z.unknown()),
  design: qrDesignSchema,
  folderId: z.string().nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const updateDynamicQrSchema = z.object({
  destination: z.string().trim().min(1, REQ).max(2048).url('validation.url'),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const folderSchema = z.object({
  name: z.string().trim().min(1, REQ).max(50, 'validation.tooLong'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'validation.required')
    .default('#6366f1'),
});

export const abuseReportSchema = z.object({
  qrId: z.string().min(1).optional(),
  shortCode: z
    .string()
    .regex(/^[0-9A-Za-z]{6,16}$/)
    .optional(),
  reason: z.enum(['phishing', 'malware', 'spam', 'illegal', 'copyright', 'other']),
  details: z.string().trim().max(1000, 'validation.tooLong').optional().default(''),
  reporterEmail: z.union([emailSchema, z.literal('')]).optional(),
});

/* ------------------------------- Admin ---------------------------------- */

export const planUpdateSchema = z.object({
  planId: z.enum(['free', 'pro', 'business']),
  priceMonthlyUsd: z.number().min(0).max(10_000),
  priceYearlyUsd: z.number().min(0).max(100_000).optional(),
  maxStaticQr: z.number().int().min(0).max(1_000_000),
  maxDynamicQr: z.number().int().min(0).max(1_000_000),
  maxScansPerMonth: z.number().int().min(0).max(100_000_000).optional(),
  maxFolders: z.number().int().min(0).max(100_000).optional(),
  customLogo: z.boolean().optional(),
  customFrames: z.boolean().optional(),
  pdfExport: z.boolean().optional(),
  advancedAnalytics: z.boolean().optional(),
  teamMembers: z.number().int().min(1).max(10_000).optional(),
  apiAccess: z.boolean().optional(),
  dataRetentionDays: z.number().int().min(1).max(3_650).optional(),
});

const brandColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'validation.required');

export const brandingSchema = z.object({
  primary: brandColor,
  accent: brandColor,
  gradientFrom: brandColor,
  gradientTo: brandColor,
});

export const suspendUserSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().min(3, 'validation.required').max(300, 'validation.tooLong'),
});

export const platformSettingsSchema = z.object({
  maintenanceMode: z.boolean(),
  signupsEnabled: z.boolean(),
  redirectRateLimitPerMinute: z.number().int().min(10).max(10_000),
});

/* ------------------------------- Helpers -------------------------------- */

/** Flattens Zod issues into `{ field: messageKey }`. */
export function flattenIssues(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_root';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'error.generic';
}
