import { DEFAULT_BRANDING, normalizeBranding, type BrandingColors } from '@qrmaster/core';
import type {
  AbuseReportStatus,
  AccountStatus,
  PaymentStatus,
  PlanId,
  QrStatus,
  SubscriptionStatus,
  UserRole,
} from '@qrmaster/types';
import { getSupabase } from './supabase';

/* --------------------------------- Errors --------------------------------- */

/** Maps database/PostgREST errors to i18n message keys. */
export function mapDbError(error: unknown): string {
  const message =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  if (/row-level security|permission denied|not authorized|forbidden|JWT|42501/i.test(message)) {
    return 'error.forbidden';
  }
  if (/rate limit|too many/i.test(message)) return 'error.rateLimited';
  if (/duplicate key/i.test(message)) return 'error.generic';
  return 'error.generic';
}

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error('error.backendNotConfigured');
  return supabase;
}

type Row = Record<string, unknown>;

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/* ---------------------------------- Types --------------------------------- */

export interface AdminProfileRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  locale: 'en' | 'ar';
  createdAt: string;
  lastActiveAt: string | null;
}

export interface AdminSubscriptionRow {
  id: string;
  userId: string;
  planId: PlanId;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider: 'manual' | 'stripe';
  providerSubscriptionId: string | null;
  providerCustomerId: string | null;
  createdAt: string;
}

export interface AdminCodeRow {
  id: string;
  userId: string;
  name: string;
  type: string;
  mode: 'static' | 'dynamic';
  status: QrStatus;
  shortCode: string | null;
  payload: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPaymentRow {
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

export interface AdminPlanConfigRow {
  planId: PlanId;
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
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
  updatedAt: string;
}

export interface AdminReportRow {
  id: string;
  qrId: string | null;
  shortCode: string | null;
  reporterEmail: string | null;
  reason: string;
  details: string;
  status: AbuseReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface AdminAuditRow {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminPlatformSettings {
  maintenanceMode: boolean;
  signupsEnabled: boolean;
  paymentsEnabled: boolean;
  scanRateLimitPerMinute: number;
  abuseAutoBlockThreshold: number;
  branding: BrandingColors;
  updatedAt: string;
}

/* --------------------------------- Mapping -------------------------------- */

function mapProfile(row: Row): AdminProfileRow {
  const role = row.role === 'super_admin' || row.role === 'admin' ? row.role : 'user';
  return {
    id: str(row.id),
    email: str(row.email),
    fullName: str(row.full_name),
    role,
    status: row.status === 'suspended' ? 'suspended' : 'active',
    locale: row.locale === 'ar' ? 'ar' : 'en',
    createdAt: str(row.created_at, new Date().toISOString()),
    lastActiveAt: typeof row.last_active_at === 'string' ? row.last_active_at : null,
  };
}

function mapSubscription(row: Row): AdminSubscriptionRow {
  const planId: PlanId = row.plan_id === 'pro' || row.plan_id === 'business' ? row.plan_id : 'free';
  const status = ['active', 'trialing', 'past_due', 'canceled', 'incomplete'].includes(str(row.status))
    ? (str(row.status) as SubscriptionStatus)
    : 'canceled';
  return {
    id: str(row.id),
    userId: str(row.user_id),
    planId,
    status,
    currentPeriodStart: str(row.current_period_start, new Date().toISOString()),
    currentPeriodEnd: typeof row.current_period_end === 'string' ? row.current_period_end : null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    provider: row.provider === 'stripe' ? 'stripe' : 'manual',
    providerSubscriptionId: typeof row.provider_subscription_id === 'string' ? row.provider_subscription_id : null,
    providerCustomerId: typeof row.provider_customer_id === 'string' ? row.provider_customer_id : null,
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapCode(row: Row): AdminCodeRow {
  const status: QrStatus = row.status === 'paused' || row.status === 'disabled' ? row.status : 'active';
  return {
    id: str(row.id),
    userId: str(row.user_id),
    name: str(row.name),
    type: str(row.type, 'url'),
    mode: row.mode === 'dynamic' ? 'dynamic' : 'static',
    status,
    shortCode: typeof row.short_code === 'string' ? row.short_code : null,
    payload: str(row.payload),
    archived: Boolean(row.archived),
    createdAt: str(row.created_at, new Date().toISOString()),
    updatedAt: str(row.updated_at, new Date().toISOString()),
  };
}

function mapPayment(row: Row): AdminPaymentRow {
  const status = ['succeeded', 'pending', 'failed', 'refunded'].includes(str(row.status))
    ? (str(row.status) as PaymentStatus)
    : 'pending';
  return {
    id: str(row.id),
    userId: str(row.user_id),
    subscriptionId: typeof row.subscription_id === 'string' ? row.subscription_id : null,
    amountUsd: num(row.amount_usd),
    currency: str(row.currency, 'USD'),
    status,
    provider: row.provider === 'stripe' ? 'stripe' : 'manual',
    providerPaymentId: typeof row.provider_payment_id === 'string' ? row.provider_payment_id : null,
    description: str(row.description),
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapPlan(row: Row): AdminPlanConfigRow {
  const planId: PlanId = row.plan_id === 'pro' || row.plan_id === 'business' ? row.plan_id : 'free';
  return {
    planId,
    priceMonthlyUsd: num(row.price_monthly_usd),
    priceYearlyUsd: num(row.price_yearly_usd),
    maxStaticQr: num(row.max_static_qr),
    maxDynamicQr: num(row.max_dynamic_qr),
    maxScansPerMonth: num(row.max_scans_per_month),
    maxFolders: num(row.max_folders),
    customLogo: Boolean(row.custom_logo),
    customFrames: Boolean(row.custom_frames),
    pdfExport: Boolean(row.pdf_export),
    advancedAnalytics: Boolean(row.advanced_analytics),
    teamMembers: num(row.team_members, 1),
    apiAccess: Boolean(row.api_access),
    dataRetentionDays: num(row.data_retention_days, 30),
    updatedAt: str(row.updated_at, new Date().toISOString()),
  };
}

function mapReport(row: Row): AdminReportRow {
  const status = ['open', 'reviewing', 'resolved', 'dismissed'].includes(str(row.status))
    ? (str(row.status) as AbuseReportStatus)
    : 'open';
  return {
    id: str(row.id),
    qrId: typeof row.qr_id === 'string' ? row.qr_id : null,
    shortCode: typeof row.short_code === 'string' ? row.short_code : null,
    reporterEmail: typeof row.reporter_email === 'string' ? row.reporter_email : null,
    reason: str(row.reason, 'other'),
    details: str(row.details),
    status,
    createdAt: str(row.created_at, new Date().toISOString()),
    resolvedAt: typeof row.resolved_at === 'string' ? row.resolved_at : null,
    resolvedBy: typeof row.resolved_by === 'string' ? row.resolved_by : null,
  };
}

function mapAudit(row: Row): AdminAuditRow {
  return {
    id: String(row.id ?? ''),
    actorId: typeof row.actor_id === 'string' ? row.actor_id : null,
    action: str(row.action),
    targetType: str(row.target_type),
    targetId: typeof row.target_id === 'string' ? row.target_id : null,
    metadata: row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {},
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

/** The plan a user effectively has right now (mirrors the DB function). */
export function effectivePlan(subscription: AdminSubscriptionRow | undefined, now = new Date()): PlanId {
  if (!subscription) return 'free';
  if (subscription.status !== 'active' && subscription.status !== 'trialing') return 'free';
  if (subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd).getTime() <= now.getTime()) {
    return 'free';
  }
  return subscription.planId;
}

/* ---------------------------------- Reads --------------------------------- */

export async function fetchProfiles(): Promise<AdminProfileRow[]> {
  const { data, error } = await client()
    .from('profiles')
    .select('id, email, full_name, role, status, locale, created_at, last_active_at')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapProfile);
}

export async function fetchSubscriptions(): Promise<AdminSubscriptionRow[]> {
  const { data, error } = await client()
    .from('subscriptions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapSubscription);
}

export async function fetchCodes(): Promise<AdminCodeRow[]> {
  const { data, error } = await client()
    .from('qr_codes')
    .select('id, user_id, name, type, mode, status, short_code, payload, archived, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapCode);
}

export async function fetchPayments(): Promise<AdminPaymentRow[]> {
  const { data, error } = await client().from('payments').select('*').order('created_at', { ascending: false }).limit(1000);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapPayment);
}

export async function fetchPlans(): Promise<AdminPlanConfigRow[]> {
  const { data, error } = await client().from('plan_configs').select('*');
  if (error) throw new Error(mapDbError(error));
  const order: Record<PlanId, number> = { free: 0, pro: 1, business: 2 };
  return ((data ?? []) as Row[]).map(mapPlan).sort((a, b) => order[a.planId] - order[b.planId]);
}

export async function fetchReports(limit = 300): Promise<AdminReportRow[]> {
  const { data, error } = await client()
    .from('abuse_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapReport);
}

export async function fetchAuditLogs(limit = 250): Promise<AdminAuditRow[]> {
  const { data, error } = await client()
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Row[]).map(mapAudit);
}

export async function fetchPlatformSettings(): Promise<AdminPlatformSettings> {
  const { data, error } = await client().from('platform_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(mapDbError(error));
  const row = (data ?? {}) as Row;
  return {
    maintenanceMode: Boolean(row.maintenance_mode),
    signupsEnabled: row.signups_enabled === undefined ? true : Boolean(row.signups_enabled),
    paymentsEnabled: Boolean(row.payments_enabled),
    scanRateLimitPerMinute: num(row.scan_rate_limit_per_minute, 120),
    abuseAutoBlockThreshold: num(row.abuse_auto_block_threshold, 3),
    branding: row.brand_primary
      ? normalizeBranding({
          brand_primary: row.brand_primary,
          brand_accent: row.brand_accent,
          brand_gradient_from: row.brand_gradient_from,
          brand_gradient_to: row.brand_gradient_to,
        })
      : DEFAULT_BRANDING,
    updatedAt: str(row.updated_at, new Date().toISOString()),
  };
}

export async function fetchUserSubscription(userId: string): Promise<AdminSubscriptionRow | null> {
  const { data, error } = await client()
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(mapDbError(error));
  return data ? mapSubscription(data as Row) : null;
}

function assertCount(
  result: { count: number | null; error: unknown },
): number {
  if (result.error) throw new Error(mapDbError(result.error));
  return result.count ?? 0;
}

export interface PlatformMetrics {
  totalUsers: number;
  activeUsers30d: number;
  totalCodes: number;
  dynamicCodes: number;
  scans30d: number;
  mrrUsd: number;
  paidSubscriptions: number;
  paidUsers: number;
  conversionRate: number; // 0..1
}

/**
 * Aggregates platform metrics from real rows. No synthetic or seeded values:
 * MRR is the sum of the configured monthly price for every active paid
 * subscription, and conversion is paid users divided by all users.
 */
export async function fetchPlatformMetrics(): Promise<PlatformMetrics> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const supabase = client();
  const [profiles, subscriptions, plans, totalCodesRes, dynamicCodesRes, scansRes] = await Promise.all([
    fetchProfiles(),
    fetchSubscriptions(),
    fetchPlans(),
    supabase.from('qr_codes').select('id', { count: 'exact', head: true }),
    supabase.from('qr_codes').select('id', { count: 'exact', head: true }).eq('mode', 'dynamic'),
    supabase.from('qr_scans').select('id', { count: 'exact', head: true }).gte('scanned_at', since),
  ]);
  const totalCodes = assertCount(totalCodesRes);
  const dynamicCodes = assertCount(dynamicCodesRes);
  const scans30d = assertCount(scansRes);

  const activeUsers30d = profiles.filter(
    (p) => new Date(p.createdAt).getTime() >= new Date(since).getTime() ||
      (p.lastActiveAt ? new Date(p.lastActiveAt).getTime() >= new Date(since).getTime() : false),
  ).length;

  const now = new Date();
  const priceByPlan = new Map<PlanId, number>(plans.map((p) => [p.planId, p.priceMonthlyUsd]));
  const paidSubs = subscriptions.filter((s) => effectivePlan(s, now) !== 'free');
  const paidUsers = new Set(paidSubs.map((s) => s.userId)).size;
  const mrrUsd = subscriptions.reduce((sum, s) => {
    const plan = effectivePlan(s, now);
    return plan === 'free' ? sum : sum + (priceByPlan.get(plan) ?? 0);
  }, 0);

  return {
    totalUsers: profiles.length,
    activeUsers30d,
    totalCodes,
    dynamicCodes,
    scans30d,
    mrrUsd,
    paidSubscriptions: paidSubs.length,
    paidUsers,
    conversionRate: profiles.length > 0 ? paidUsers / profiles.length : 0,
  };
}

/* -------------------------------- Mutations ------------------------------- */

async function logAdminAction(
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const { error } = await client().rpc('log_admin_action', {
    p_action: action,
    p_target_type: targetType,
    p_target_id: targetId,
    p_metadata: metadata,
  });
  // The mutation itself already succeeded and was captured by table triggers;
  // surface audit RPC failures so operators know the trail is incomplete.
  if (error) throw new Error(mapDbError(error));
}

export async function setUserStatus(
  actorEmail: string,
  target: AdminProfileRow,
  status: AccountStatus,
  reason: string,
): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from('profiles').update({ status }).eq('id', target.id);
  if (error) throw new Error(mapDbError(error));
  await logAdminAction(status === 'suspended' ? 'admin.user.suspend' : 'admin.user.reactivate', 'profiles', target.id, {
    reason,
    email: target.email,
    status,
    actor_email: actorEmail,
  });
}

export async function setCodeStatus(
  actorEmail: string,
  code: AdminCodeRow,
  status: 'disabled' | 'active',
  reason: string,
): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from('qr_codes').update({ status }).eq('id', code.id);
  if (error) throw new Error(mapDbError(error));
  await logAdminAction(status === 'disabled' ? 'admin.qr.disable' : 'admin.qr.enable', 'qr_codes', code.id, {
    reason,
    name: code.name,
    short_code: code.shortCode,
    status,
    actor_email: actorEmail,
  });
}

export interface PlanConfigUpdate {
  planId: PlanId;
  priceMonthlyUsd: number;
  priceYearlyUsd?: number;
  maxStaticQr: number;
  maxDynamicQr: number;
  maxScansPerMonth?: number;
  maxFolders?: number;
  customLogo?: boolean;
  customFrames?: boolean;
  pdfExport?: boolean;
  advancedAnalytics?: boolean;
  teamMembers?: number;
  apiAccess?: boolean;
  dataRetentionDays?: number;
}

export async function updatePlanConfig(actorEmail: string, input: PlanConfigUpdate): Promise<void> {
  const supabase = client();
  // Yearly pricing defaults to the "2 months free" relationship used by the
  // initial configuration (monthly × 10) unless explicitly provided.
  const priceYearlyUsd =
    input.priceYearlyUsd !== undefined
      ? input.priceYearlyUsd
      : Math.round(input.priceMonthlyUsd * 10 * 100) / 100;

  const patch: Record<string, unknown> = {
    price_monthly_usd: input.priceMonthlyUsd,
    price_yearly_usd: priceYearlyUsd,
    max_static_qr: input.maxStaticQr,
    max_dynamic_qr: input.maxDynamicQr,
  };
  if (input.maxScansPerMonth !== undefined) patch.max_scans_per_month = input.maxScansPerMonth;
  if (input.maxFolders !== undefined) patch.max_folders = input.maxFolders;
  if (input.customLogo !== undefined) patch.custom_logo = input.customLogo;
  if (input.customFrames !== undefined) patch.custom_frames = input.customFrames;
  if (input.pdfExport !== undefined) patch.pdf_export = input.pdfExport;
  if (input.advancedAnalytics !== undefined) patch.advanced_analytics = input.advancedAnalytics;
  if (input.teamMembers !== undefined) patch.team_members = input.teamMembers;
  if (input.apiAccess !== undefined) patch.api_access = input.apiAccess;
  if (input.dataRetentionDays !== undefined) patch.data_retention_days = input.dataRetentionDays;

  const { error } = await supabase.from('plan_configs').update(patch).eq('plan_id', input.planId);
  if (error) throw new Error(mapDbError(error));
  await logAdminAction('admin.plan.update', 'plan_configs', input.planId, {
    ...patch,
    actor_email: actorEmail,
  });
}

/** Assigns any plan (free/pro/business) to a user via the audited admin RPC. */
export async function adminSetUserPlan(userId: string, planId: PlanId): Promise<void> {
  const { error } = await client().rpc('admin_set_user_plan', {
    p_user_id: userId,
    p_plan_id: planId,
  });
  if (error) throw new Error(mapDbError(error));
}

export async function setReportStatus(
  actorId: string,
  report: AdminReportRow,
  status: Extract<AbuseReportStatus, 'resolved' | 'dismissed'>,
): Promise<void> {
  const supabase = client();
  const { error } = await supabase
    .from('abuse_reports')
    .update({ status, resolved_at: new Date().toISOString(), resolved_by: actorId })
    .eq('id', report.id);
  if (error) throw new Error(mapDbError(error));
}

export async function updatePlatformSettingsRow(
  actorEmail: string,
  actorId: string,
  input: {
    maintenanceMode: boolean;
    signupsEnabled: boolean;
    scanRateLimitPerMinute: number;
    branding?: BrandingColors;
  },
): Promise<void> {
  const supabase = client();
  const patch: Record<string, unknown> = {
    maintenance_mode: input.maintenanceMode,
    signups_enabled: input.signupsEnabled,
    scan_rate_limit_per_minute: input.scanRateLimitPerMinute,
    updated_by: actorId,
  };
  if (input.branding) {
    patch.brand_primary = input.branding.primary;
    patch.brand_accent = input.branding.accent;
    patch.brand_gradient_from = input.branding.gradientFrom;
    patch.brand_gradient_to = input.branding.gradientTo;
  }
  const { error } = await supabase.from('platform_settings').update(patch).eq('id', 1);
  if (error) throw new Error(mapDbError(error));
  await logAdminAction('admin.platform.update', 'platform_settings', '1', {
    ...input,
    actor_email: actorEmail,
  });
}

/** Persists only the brand color palette, leaving other settings untouched. */
export async function updateBranding(
  actorEmail: string,
  actorId: string,
  branding: BrandingColors,
): Promise<void> {
  const supabase = client();
  const { error } = await supabase
    .from('platform_settings')
    .update({
      brand_primary: branding.primary,
      brand_accent: branding.accent,
      brand_gradient_from: branding.gradientFrom,
      brand_gradient_to: branding.gradientTo,
      updated_by: actorId,
    })
    .eq('id', 1);
  if (error) throw new Error(mapDbError(error));
  await logAdminAction('admin.branding.update', 'platform_settings', '1', {
    branding,
    actor_email: actorEmail,
  });
}
