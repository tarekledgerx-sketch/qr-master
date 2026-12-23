import { normalizeDesign, PLAN_LIMITS } from '@qrmaster/core';
import type {
  Folder,
  Payment,
  PlanId,
  PlanLimits,
  QrCodeRecord,
  ScanEvent,
  ShortLink,
  SubscriptionStatus,
} from '@qrmaster/types';
import { isBrowser, readLocal, writeLocal } from './local-store';
import { getSupabase } from './supabase';

export type DataMode = 'cloud' | 'local';

export function dataMode(): DataMode {
  return getSupabase() ? 'cloud' : 'local';
}

export interface SubscriptionInfo {
  planId: PlanId;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider: 'manual' | 'stripe' | 'local';
}

export const FREE_SUBSCRIPTION: SubscriptionInfo = {
  planId: 'free',
  status: 'active',
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  provider: 'local',
};

/** Maps database errors to translatable message keys. */
export function mapDbError(error: unknown): string {
  const message =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  if (/quota_exceeded/i.test(message)) return 'gen.quotaReached';
  if (/folder_limit/i.test(message)) return 'gen.quotaReached';
  if (/slug_taken|short_code_taken|short_links_slug_idx/i.test(message)) return 'links.error.aliasTaken';
  if (/invalid_link_slug/i.test(message)) return 'links.error.invalidAlias';
  if (/row-level security|permission denied|not authorized|JWT/i.test(message)) {
    return 'error.forbidden';
  }
  if (/duplicate key/i.test(message)) return 'error.generic';
  if (/rate limit|too many/i.test(message)) return 'error.rateLimited';
  return 'error.generic';
}

/* ------------------------------ Row mapping ------------------------------- */

type Row = Record<string, unknown>;

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function rowToCode(row: Row): QrCodeRecord {
  return {
    id: str(row.id),
    userId: typeof row.user_id === 'string' ? row.user_id : null,
    name: str(row.name),
    type: (str(row.type, 'url') as QrCodeRecord['type']) ?? 'url',
    mode: row.mode === 'dynamic' ? 'dynamic' : 'static',
    payload: str(row.payload),
    content: (row.content && typeof row.content === 'object' ? row.content : {}) as Record<string, unknown>,
    design: normalizeDesign((row.design ?? {}) as Partial<QrCodeRecord['design']>),
    status: row.status === 'paused' || row.status === 'disabled' ? row.status : 'active',
    shortCode: typeof row.short_code === 'string' ? row.short_code : null,
    folderId: typeof row.folder_id === 'string' ? row.folder_id : null,
    favorite: Boolean(row.favorite),
    archived: Boolean(row.archived),
    startsAt: typeof row.starts_at === 'string' ? row.starts_at : null,
    expiresAt: typeof row.expires_at === 'string' ? row.expires_at : null,
    createdAt: str(row.created_at, new Date().toISOString()),
    updatedAt: str(row.updated_at, new Date().toISOString()),
  };
}

function codePatchToRow(patch: Partial<QrCodeRecord>): Row {
  const row: Row = {};
  const map: Record<string, string> = {
    name: 'name',
    payload: 'payload',
    content: 'content',
    design: 'design',
    status: 'status',
    shortCode: 'short_code',
    folderId: 'folder_id',
    favorite: 'favorite',
    archived: 'archived',
    startsAt: 'starts_at',
    expiresAt: 'expires_at',
  };
  for (const [key, column] of Object.entries(map)) {
    if (key in patch) row[column] = (patch as Record<string, unknown>)[key];
  }
  return row;
}

function rowToFolder(row: Row): Folder {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    name: str(row.name),
    color: str(row.color, '#6366f1'),
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function rowToShortLink(row: Row): ShortLink {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    slug: str(row.slug),
    destination: str(row.destination),
    title: str(row.title),
    status: row.status === 'disabled' ? 'disabled' : 'active',
    createdAt: str(row.created_at, new Date().toISOString()),
    updatedAt: str(row.updated_at, new Date().toISOString()),
  };
}

function rowToScan(row: Row): ScanEvent {
  const device = str(row.device, 'unknown');
  return {
    id: String(row.id ?? ''),
    qrId: str(row.qr_id),
    scannedAt: str(row.scanned_at),
    device: (['mobile', 'tablet', 'desktop', 'unknown'].includes(device)
      ? device
      : 'unknown') as ScanEvent['device'],
    browser: str(row.browser, 'unknown'),
    os: str(row.os, 'unknown'),
    country: typeof row.country === 'string' ? row.country : null,
    region: typeof row.region === 'string' ? row.region : null,
    referrer: typeof row.referrer === 'string' ? row.referrer : null,
  };
}

function rowToPayment(row: Row): Payment {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    subscriptionId: typeof row.subscription_id === 'string' ? row.subscription_id : null,
    amountUsd: Number(row.amount_usd ?? 0),
    currency: str(row.currency, 'USD'),
    status: (str(row.status, 'pending') as Payment['status']) ?? 'pending',
    provider: row.provider === 'stripe' ? 'stripe' : 'manual',
    providerPaymentId: typeof row.provider_payment_id === 'string' ? row.provider_payment_id : null,
    description: str(row.description),
    createdAt: str(row.created_at),
  };
}

/* --------------------------------- QR codes ------------------------------- */

const LOCAL_CODES = 'codes';

function localCodes(): QrCodeRecord[] {
  return readLocal<QrCodeRecord[]>(LOCAL_CODES, []).map((c) => ({
    ...c,
    design: normalizeDesign(c.design),
  }));
}

export async function fetchCodes(userId: string): Promise<QrCodeRecord[]> {
  const supabase = getSupabase();
  if (!supabase) {
    return localCodes()
      .filter((code) => code.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(mapDbError(error));
  return (data ?? []).map((row) => rowToCode(row as Row));
}

export async function fetchCode(id: string): Promise<QrCodeRecord | null> {
  const supabase = getSupabase();
  if (!supabase) {
    return localCodes().find((code) => code.id === id) ?? null;
  }
  const { data, error } = await supabase.from('qr_codes').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(mapDbError(error));
  return data ? rowToCode(data as Row) : null;
}

export async function insertCode(record: QrCodeRecord): Promise<QrCodeRecord> {
  const supabase = getSupabase();
  if (!supabase) {
    const codes = localCodes();
    codes.unshift(record);
    writeLocal(LOCAL_CODES, codes);
    return record;
  }
  const { data, error } = await supabase
    .from('qr_codes')
    .insert({
      user_id: record.userId,
      name: record.name,
      type: record.type,
      mode: record.mode,
      payload: record.payload,
      content: record.content,
      design: record.design,
      status: record.status,
      short_code: record.shortCode,
      folder_id: record.folderId,
      favorite: record.favorite,
      archived: record.archived,
      starts_at: record.startsAt,
      expires_at: record.expiresAt,
    })
    .select('*')
    .single();
  if (error) throw new Error(mapDbError(error));
  return rowToCode(data as Row);
}

export async function updateCode(id: string, patch: Partial<QrCodeRecord>): Promise<QrCodeRecord> {
  const supabase = getSupabase();
  if (!supabase) {
    const codes = localCodes();
    const index = codes.findIndex((c) => c.id === id);
    if (index === -1) throw new Error('error.notFound');
    const updated: QrCodeRecord = {
      ...codes[index]!,
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    codes[index] = updated;
    writeLocal(LOCAL_CODES, codes);
    return updated;
  }
  const { data, error } = await supabase
    .from('qr_codes')
    .update({ ...codePatchToRow(patch), updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(mapDbError(error));
  return rowToCode(data as Row);
}

export async function deleteCodes(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const supabase = getSupabase();
  if (!supabase) {
    writeLocal(
      LOCAL_CODES,
      localCodes().filter((c) => !ids.includes(c.id)),
    );
    return;
  }
  const { error } = await supabase.from('qr_codes').delete().in('id', ids);
  if (error) throw new Error(mapDbError(error));
}

/* --------------------------------- Folders -------------------------------- */

const LOCAL_FOLDERS = 'folders';

function localFolders(): Folder[] {
  return readLocal<Folder[]>(LOCAL_FOLDERS, []);
}

export async function fetchFolders(userId: string): Promise<Folder[]> {
  const supabase = getSupabase();
  if (!supabase) {
    return localFolders()
      .filter((f) => f.userId === userId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  const { data, error } = await supabase
    .from('folders')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });
  if (error) throw new Error(mapDbError(error));
  return (data ?? []).map((row) => rowToFolder(row as Row));
}

export async function insertFolder(folder: Folder): Promise<Folder> {
  const supabase = getSupabase();
  if (!supabase) {
    const folders = localFolders();
    folders.push(folder);
    writeLocal(LOCAL_FOLDERS, folders);
    return folder;
  }
  const { data, error } = await supabase
    .from('folders')
    .insert({ user_id: folder.userId, name: folder.name, color: folder.color })
    .select('*')
    .single();
  if (error) throw new Error(mapDbError(error));
  return rowToFolder(data as Row);
}

export async function deleteFolder(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) {
    writeLocal(
      LOCAL_CODES,
      localCodes().map((c) => (c.folderId === id ? { ...c, folderId: null } : c)),
    );
    writeLocal(
      LOCAL_FOLDERS,
      localFolders().filter((f) => f.id !== id),
    );
    return;
  }
  const { error } = await supabase.from('folders').delete().eq('id', id);
  if (error) throw new Error(mapDbError(error));
}

/* ------------------------------- Short links ------------------------------ */

export interface ShortLinkInput {
  userId: string;
  slug: string;
  destination: string;
  title?: string;
}

export async function fetchShortLinks(userId: string): Promise<ShortLink[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('short_links')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(mapDbError(error));
  return (data ?? []).map((row) => rowToShortLink(row as Row));
}

export async function insertShortLink(record: ShortLinkInput): Promise<ShortLink> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('error.backendNotConfigured');
  const { data, error } = await supabase
    .from('short_links')
    .insert({
      user_id: record.userId,
      slug: record.slug,
      destination: record.destination,
      title: record.title?.trim().slice(0, 80) ?? '',
    })
    .select('*')
    .single();
  if (error) throw new Error(mapDbError(error));
  return rowToShortLink(data as Row);
}

export async function updateShortLink(
  id: string,
  patch: { destination?: string; title?: string },
): Promise<ShortLink> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('error.backendNotConfigured');
  const row: Row = { updated_at: new Date().toISOString() };
  if (patch.destination !== undefined) row.destination = patch.destination;
  if (patch.title !== undefined) row.title = patch.title.trim().slice(0, 80);
  const { data, error } = await supabase
    .from('short_links')
    .update(row)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(mapDbError(error));
  return rowToShortLink(data as Row);
}

export async function deleteShortLink(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('error.backendNotConfigured');
  const { error } = await supabase.from('short_links').delete().eq('id', id);
  if (error) throw new Error(mapDbError(error));
}

/* -------------------------------- Scan events ----------------------------- */

export async function fetchScans(qrIds: string[], limit = 5000): Promise<ScanEvent[]> {
  const supabase = getSupabase();
  if (!supabase || qrIds.length === 0) return [];
  const { data, error } = await supabase
    .from('qr_scans')
    .select('id, qr_id, scanned_at, device, browser, os, country, region, referrer')
    .in('qr_id', qrIds)
    .order('scanned_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(mapDbError(error));
  return (data ?? []).map((row) => rowToScan(row as Row));
}

/* --------------------------- Subscription & billing ----------------------- */

export async function fetchSubscription(userId: string): Promise<SubscriptionInfo> {
  const supabase = getSupabase();
  if (!supabase) return FREE_SUBSCRIPTION;
  const { data, error } = await supabase
    .from('subscriptions')
    .select('plan_id, status, current_period_end, cancel_at_period_end, provider')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return FREE_SUBSCRIPTION;
  const row = data as Row;
  const planId = row.plan_id === 'pro' || row.plan_id === 'business' ? row.plan_id : 'free';
  const status = str(row.status, 'active') as SubscriptionStatus;
  // Only active/trialing subscriptions unlock paid features.
  const effectivePlan: PlanId = status === 'active' || status === 'trialing' ? planId : 'free';
  return {
    planId: effectivePlan,
    status,
    currentPeriodEnd: typeof row.current_period_end === 'string' ? row.current_period_end : null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    provider: row.provider === 'stripe' ? 'stripe' : 'manual',
  };
}

/**
 * Loads the admin-editable plan limits so the UI mirrors what the database
 * enforces. Falls back to the bundled defaults when the table is unavailable.
 */
export interface PlanPricing {
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
}

/** Loads admin-editable plan prices from `plan_configs` (public read). */
export async function fetchPlanPricing(): Promise<Partial<Record<PlanId, PlanPricing>> | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('plan_configs')
    .select('plan_id,price_monthly_usd,price_yearly_usd');
  if (error || !Array.isArray(data)) return null;
  const pricing: Partial<Record<PlanId, PlanPricing>> = {};
  for (const raw of data) {
    const row = raw as Row;
    const planId = row.plan_id;
    if (planId !== 'free' && planId !== 'pro' && planId !== 'business') continue;
    pricing[planId] = {
      priceMonthlyUsd: Number(row.price_monthly_usd) || 0,
      priceYearlyUsd: Number(row.price_yearly_usd) || 0,
    };
  }
  return pricing;
}

export async function fetchPlanLimits(): Promise<Record<PlanId, PlanLimits> | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from('plan_configs').select('*');
  if (error || !Array.isArray(data)) return null;
  const limits: Record<PlanId, PlanLimits> = {
    free: { ...PLAN_LIMITS.free },
    pro: { ...PLAN_LIMITS.pro },
    business: { ...PLAN_LIMITS.business },
  };
  for (const raw of data) {
    const row = raw as Row;
    const planId = row.plan_id;
    if (planId !== 'free' && planId !== 'pro' && planId !== 'business') continue;
    limits[planId] = {
      maxStaticQr: Number(row.max_static_qr) || 0,
      maxDynamicQr: Number(row.max_dynamic_qr) || 0,
      maxScansPerMonth: Number(row.max_scans_per_month) || 0,
      maxFolders: Number(row.max_folders) || 0,
      customLogo: Boolean(row.custom_logo),
      customFrames: Boolean(row.custom_frames),
      pdfExport: Boolean(row.pdf_export),
      advancedAnalytics: Boolean(row.advanced_analytics),
      teamMembers: Number(row.team_members) || 1,
      apiAccess: Boolean(row.api_access),
      dataRetentionDays: Number(row.data_retention_days) || 30,
    };
  }
  return limits;
}

export async function fetchPayments(userId: string): Promise<Payment[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(mapDbError(error));
  return (data ?? []).map((row) => rowToPayment(row as Row));
}

/* ------------------------------ Local cleanup ----------------------------- */

export function clearLocalUserData(userId: string): void {
  if (!isBrowser()) return;
  writeLocal(
    LOCAL_CODES,
    localCodes().filter((c) => c.userId !== userId),
  );
  writeLocal(
    LOCAL_FOLDERS,
    localFolders().filter((f) => f.userId !== userId),
  );
}
