/**
 * @qrmaster/types
 * Shared domain types used by web, admin, mobile and backend functions.
 */

/* -------------------------------------------------------------------------- */
/*                                   Locale                                   */
/* -------------------------------------------------------------------------- */

export type Locale = 'en' | 'ar';
export type ThemePreference = 'light' | 'dark' | 'system';

/* -------------------------------------------------------------------------- */
/*                                  QR domain                                 */
/* -------------------------------------------------------------------------- */

export const QR_CONTENT_TYPES = [
  'url',
  'text',
  'wifi',
  'vcard',
  'phone',
  'email',
  'sms',
  'whatsapp',
  'location',
  'social',
  'event',
  'file',
  'product',
  'payment',
] as const;

export type QrContentType = (typeof QR_CONTENT_TYPES)[number];

export type QrMode = 'static' | 'dynamic';

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export type DotStyle = 'square' | 'rounded' | 'dots' | 'classy' | 'diamond';
export type CornerStyle = 'square' | 'rounded' | 'extra-rounded' | 'dot';
export type EyeStyle = 'square' | 'rounded' | 'circle' | 'leaf';
export type FrameStyle = 'none' | 'simple' | 'rounded' | 'bottom-label' | 'top-label' | 'badge';
export type GradientType = 'linear' | 'radial';

export interface QrDesign {
  fgColor: string;
  bgColor: string;
  transparentBg: boolean;
  useGradient: boolean;
  gradientColor: string;
  gradientType: GradientType;
  dotStyle: DotStyle;
  cornerStyle: CornerStyle;
  eyeStyle: EyeStyle;
  logoDataUrl: string | null;
  /** Logo width relative to the QR width, 0.10 – 0.30 */
  logoSize: number;
  frame: FrameStyle;
  label: string;
  ctaText: string;
  /** Rendered size of the exported square in pixels */
  size: number;
  /** Quiet-zone modules */
  margin: number;
  errorCorrectionLevel: ErrorCorrectionLevel;
}

/* ----------------------------- Content inputs ----------------------------- */

export interface WifiInput {
  type: 'wifi';
  ssid: string;
  password?: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}

export interface VCardInput {
  type: 'vcard';
  firstName: string;
  lastName?: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
}

export interface EventInput {
  type: 'event';
  title: string;
  start: string; // ISO 8601
  end?: string;
  location?: string;
  description?: string;
}

export interface SocialInput {
  type: 'social';
  platform: SocialPlatform;
  handle: string;
}

export type SocialPlatform =
  | 'instagram'
  | 'x'
  | 'facebook'
  | 'linkedin'
  | 'tiktok'
  | 'youtube'
  | 'github'
  | 'snapchat'
  | 'telegram';

export type UrlContentType = 'url' | 'file' | 'product' | 'payment';

export interface UrlInput {
  type: UrlContentType;
  url: string;
  title?: string;
  sku?: string;
  price?: string;
}

export interface TextInput {
  type: 'text';
  text: string;
}

export interface PhoneInput {
  type: 'phone';
  phone: string;
}

export interface EmailInput {
  type: 'email';
  email: string;
  subject?: string;
  body?: string;
}

export interface SmsInput {
  type: 'sms';
  phone: string;
  message?: string;
}

export interface WhatsAppInput {
  type: 'whatsapp';
  phone: string;
  message?: string;
}

export interface LocationInput {
  type: 'location';
  latitude: number;
  longitude: number;
  label?: string;
  provider?: 'google' | 'geo';
}

export type QrContentInput =
  | UrlInput
  | TextInput
  | WifiInput
  | VCardInput
  | PhoneInput
  | EmailInput
  | SmsInput
  | WhatsAppInput
  | LocationInput
  | SocialInput
  | EventInput;

/* --------------------------- Generator form state -------------------------- */

export interface GeneratorDraft {
  name: string;
  mode: QrMode;
  type: QrContentType;
  input: Record<string, unknown>;
  design: QrDesign;
  folderId: string | null;
}

/* ------------------------------- Persistence ------------------------------- */

export type QrStatus = 'active' | 'paused' | 'disabled';

export interface QrCodeRecord {
  id: string;
  userId: string | null;
  name: string;
  type: QrContentType;
  mode: QrMode;
  /** Static: the encoded payload. Dynamic: the current destination URL. */
  payload: string;
  /** Human readable snapshot of the input used to build the payload. */
  content: Record<string, unknown>;
  design: QrDesign;
  status: QrStatus;
  shortCode: string | null;
  folderId: string | null;
  favorite: boolean;
  archived: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Folder {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export type ShortLinkStatus = 'active' | 'disabled';

export interface ShortLink {
  id: string;
  userId: string;
  /** Lower-case custom word or phrase, e.g. `login` or `متجر-احمد`. */
  slug: string;
  destination: string;
  title: string;
  status: ShortLinkStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ScanEvent {
  id: string;
  qrId: string;
  scannedAt: string;
  device: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  browser: string;
  os: string;
  country: string | null;
  region: string | null;
  referrer: string | null;
}

/* --------------------------------- Accounts -------------------------------- */

export type UserRole = 'user' | 'admin' | 'super_admin';
export type AccountStatus = 'active' | 'suspended';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: AccountStatus;
  locale: Locale;
  createdAt: string;
  lastActiveAt: string | null;
}

export type PlanId = 'free' | 'pro' | 'business';
export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete';

export interface Plan {
  id: PlanId;
  name: string;
  description: string;
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
  limits: PlanLimits;
  features: string[];
  highlighted?: boolean;
}

export interface PlanLimits {
  maxStaticQr: number;
  maxDynamicQr: number;
  maxScansPerMonth: number;
  maxFolders: number;
  customLogo: boolean;
  customFrames: boolean;
  pdfExport: boolean;
  advancedAnalytics: boolean;
  teamMembers: number;
  apiAccess: boolean;
  dataRetentionDays: number;
}

export interface Subscription {
  id: string;
  userId: string;
  planId: PlanId;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  provider: 'manual' | 'stripe';
  providerSubscriptionId: string | null;
  createdAt: string;
}

export type PaymentStatus = 'succeeded' | 'pending' | 'failed' | 'refunded';

export interface Payment {
  id: string;
  userId: string;
  subscriptionId: string | null;
  amountUsd: number;
  currency: string;
  status: PaymentStatus;
  provider: 'manual' | 'stripe';
  providerPaymentId: string | null;
  description: string;
  createdAt: string;
}

/* ------------------------------- Admin / audit ------------------------------ */

export type AuditAction =
  | 'auth.login'
  | 'auth.logout'
  | 'auth.register'
  | 'qr.create'
  | 'qr.update'
  | 'qr.delete'
  | 'qr.archive'
  | 'admin.user.suspend'
  | 'admin.user.reactivate'
  | 'admin.qr.disable'
  | 'admin.qr.enable'
  | 'admin.plan.update'
  | 'admin.subscription.update'
  | 'plan.change';

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: AuditAction | string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type AbuseReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export interface AbuseReport {
  id: string;
  qrId: string | null;
  shortCode: string | null;
  reason: string;
  details: string;
  reporterEmail: string | null;
  status: AbuseReportStatus;
  createdAt: string;
  resolvedAt: string | null;
}

/* ----------------------------------- API ----------------------------------- */

export interface ApiKeyRecord {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

/* --------------------------------- Results --------------------------------- */

export interface Result<T, E = string> {
  ok: boolean;
  value?: T;
  error?: E;
}
