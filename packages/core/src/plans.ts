import type { Plan, PlanId, PlanLimits, QrMode } from '@qrmaster/types';

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    maxStaticQr: 10,
    maxDynamicQr: 3,
    maxScansPerMonth: 1_000,
    maxFolders: 2,
    customLogo: false,
    customFrames: false,
    pdfExport: false,
    advancedAnalytics: false,
    teamMembers: 1,
    apiAccess: false,
    dataRetentionDays: 30,
  },
  pro: {
    maxStaticQr: 250,
    maxDynamicQr: 100,
    maxScansPerMonth: 100_000,
    maxFolders: 25,
    customLogo: true,
    customFrames: true,
    pdfExport: true,
    advancedAnalytics: true,
    teamMembers: 1,
    apiAccess: true,
    dataRetentionDays: 365,
  },
  business: {
    maxStaticQr: 5_000,
    maxDynamicQr: 2_000,
    maxScansPerMonth: 1_000_000,
    maxFolders: 200,
    customLogo: true,
    customFrames: true,
    pdfExport: true,
    advancedAnalytics: true,
    teamMembers: 10,
    apiAccess: true,
    dataRetentionDays: 1095,
  },
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    description: 'Everything you need to start sharing QR codes.',
    priceMonthlyUsd: 0,
    priceYearlyUsd: 0,
    limits: PLAN_LIMITS.free,
    features: [
      'plan.feature.staticBasic',
      'plan.feature.dynamicTrial',
      'plan.feature.basicAnalytics',
      'plan.feature.pngSvg',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    description: 'For creators and small teams who need dynamic codes.',
    priceMonthlyUsd: 9,
    priceYearlyUsd: 90,
    limits: PLAN_LIMITS.pro,
    features: [
      'plan.feature.staticPro',
      'plan.feature.dynamicPro',
      'plan.feature.advancedAnalytics',
      'plan.feature.logoFrames',
      'plan.feature.pdfExport',
      'plan.feature.apiAccess',
    ],
    highlighted: true,
  },
  business: {
    id: 'business',
    name: 'Business',
    description: 'Scale campaigns with team access and higher limits.',
    priceMonthlyUsd: 29,
    priceYearlyUsd: 290,
    limits: PLAN_LIMITS.business,
    features: [
      'plan.feature.everythingPro',
      'plan.feature.team',
      'plan.feature.highLimits',
      'plan.feature.prioritySupport',
      'plan.feature.extendedRetention',
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ['free', 'pro', 'business'];

export function getPlan(planId: PlanId | string | null | undefined): Plan {
  if (planId === 'pro' || planId === 'business') return PLANS[planId];
  return PLANS.free;
}

export interface QuotaCheckInput {
  planId: PlanId;
  mode: QrMode;
  staticCount: number;
  dynamicCount: number;
  /** Live limits loaded from plan_configs; falls back to bundled defaults. */
  limits?: PlanLimits;
}

export interface QuotaCheckResult {
  allowed: boolean;
  limit: number;
  used: number;
  reason?: 'static_limit' | 'dynamic_limit';
}

export function checkQrQuota(input: QuotaCheckInput): QuotaCheckResult {
  const limits = input.limits ?? PLAN_LIMITS[input.planId] ?? PLAN_LIMITS.free;
  if (input.mode === 'dynamic') {
    return {
      allowed: input.dynamicCount < limits.maxDynamicQr,
      limit: limits.maxDynamicQr,
      used: input.dynamicCount,
      reason: input.dynamicCount < limits.maxDynamicQr ? undefined : 'dynamic_limit',
    };
  }
  return {
    allowed: input.staticCount < limits.maxStaticQr,
    limit: limits.maxStaticQr,
    used: input.staticCount,
    reason: input.staticCount < limits.maxStaticQr ? undefined : 'static_limit',
  };
}

/** Plan features are gated in the UI *and* re-checked on the server. */
export function planAllows(planId: PlanId, feature: keyof PlanLimits): boolean {
  const value = (PLAN_LIMITS[planId] ?? PLAN_LIMITS.free)[feature];
  return typeof value === 'boolean' ? value : value > 0;
}

export function isPlanId(value: unknown): value is PlanId {
  return value === 'free' || value === 'pro' || value === 'business';
}
