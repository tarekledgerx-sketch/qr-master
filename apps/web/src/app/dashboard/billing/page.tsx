'use client';

import * as React from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { PLAN_LIMITS, PLAN_ORDER, PLANS, isPlanId } from '@qrmaster/core';
import type { MessageKey } from '@qrmaster/core';
import type { Payment, PlanId } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Progress,
  Skeleton,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useAuth } from '@/lib/auth';
import { PAYMENTS_ENABLED, isSupabaseConfigured } from '@/lib/config';
import { useDashboard } from '@/lib/dashboard-context';
import { fetchPayments, fetchPlanPricing, type PlanPricing } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { getSupabase } from '@/lib/supabase';
import { useQueryParam } from '@/lib/use-query';

const PLAN_ICONS: Record<PlanId, React.ComponentType<{ className?: string }>> = {
  free: Sparkles,
  pro: Zap,
  business: Crown,
};

const PAYMENT_STATUS_VARIANT: Record<Payment['status'], 'success' | 'warning' | 'destructive' | 'secondary'> = {
  succeeded: 'success',
  pending: 'warning',
  failed: 'destructive',
  refunded: 'secondary',
};

interface CheckoutResponse {
  url?: string;
  error?: string;
}

export default function BillingPage() {
  const { t, formatCurrency, formatDate } = useI18n();
  const { toast } = useToast();
  const { mode } = useAuth();
  const { user, subscription, planId, limits, codes, folders, loading, refresh } = useDashboard();
  const planParam = useQueryParam('plan');

  const [interval, setInterval] = React.useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlan, setSelectedPlan] = React.useState<PlanId | null>(
    planParam && isPlanId(planParam) && planParam !== 'free' ? planParam : null,
  );
  const [payments, setPayments] = React.useState<Payment[]>([]);
  const [pricing, setPricing] = React.useState<Partial<Record<PlanId, PlanPricing>>>({});
  const [paymentsLoading, setPaymentsLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<'checkout' | 'cancel' | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);

  const paymentsAvailable = PAYMENTS_ENABLED && isSupabaseConfigured && mode === 'cloud';

  const loadPayments = React.useCallback(async () => {
    if (!user) return;
    setPaymentsLoading(true);
    try {
      const rows = await fetchPayments(user.id);
      setPayments(rows);
    } catch {
      setPayments([]);
    } finally {
      setPaymentsLoading(false);
    }
  }, [user]);

  React.useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  React.useEffect(() => {
    let active = true;
    fetchPlanPricing().then(
      (next) => {
        if (active && next) setPricing(next);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (planParam && isPlanId(planParam) && planParam !== 'free' && planParam !== planId) {
      setSelectedPlan(planParam);
    }
    // Only react to the initial/query plan value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planParam]);

  const activeCodes = codes.filter((c) => !c.archived);
  const staticCount = activeCodes.filter((c) => c.mode === 'static').length;
  const dynamicCount = activeCodes.filter((c) => c.mode === 'dynamic').length;

  const choosePlan = (next: PlanId) => {
    if (next === 'free' || next === planId) {
      setSelectedPlan(null);
      return;
    }
    setCheckoutError(null);
    setSelectedPlan(next);
    if (typeof document !== 'undefined') {
      document.getElementById('checkout-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const startCheckout = async () => {
    if (!selectedPlan) return;
    if (!paymentsAvailable) {
      toast({ title: t('billing.paymentsDisabled'), description: t('billing.paymentsDisabledHint'), variant: 'warning' });
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy('checkout');
    setCheckoutError(null);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { planId: selectedPlan, billingInterval: interval },
      });
      if (error) throw error;
      const payload = (data ?? {}) as CheckoutResponse;
      if (payload.error) throw new Error(payload.error);
      if (!payload.url) throw new Error('missing checkout url');
      window.location.assign(payload.url);
    } catch {
      setCheckoutError('billing.checkoutFailed');
      toast({ title: t('billing.checkoutFailed'), variant: 'error' });
      setBusy(null);
    }
  };

  const cancelSubscription = async () => {
    if (!paymentsAvailable) return;
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy('cancel');
    try {
      const { data, error } = await supabase.functions.invoke('cancel-subscription', { body: {} });
      if (error) throw error;
      if (data && (data as { error?: string }).error) throw new Error('cancel failed');
      setCancelOpen(false);
      toast({ title: t('billing.cancelSuccess'), variant: 'success' });
      await refresh();
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const currentPlan = PLANS[planId];
  const selectedPlanData = selectedPlan ? PLANS[selectedPlan] : null;
  const priceFor = (id: PlanId): number => {
    const live = pricing[id];
    const base = live ?? PLANS[id];
    return interval === 'yearly' ? base.priceYearlyUsd : base.priceMonthlyUsd;
  };
  const selectedPrice = selectedPlan ? priceFor(selectedPlan) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('billing.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('billing.subtitle')}</p>
      </div>

      {!paymentsAvailable ? (
        <Alert variant="info">
          <AlertDescription>
            <p className="font-semibold">{t('billing.paymentsDisabled')}</p>
            <p className="mt-1">{t('billing.paymentsDisabledHint')}</p>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="success">
          <AlertDescription>{t('billing.manageHint')}</AlertDescription>
        </Alert>
      )}

      {/* Current plan */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'grid size-12 shrink-0 place-items-center rounded-2xl',
                planId === 'free' && 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
                planId === 'pro' && 'bg-primary/10 text-primary',
                planId === 'business' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
              )}
            >
              {React.createElement(PLAN_ICONS[planId], { className: 'size-6' })}
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('billing.currentPlan')}
              </p>
              <h3 className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-extrabold">
                {t(`plan.${planId}` as MessageKey)}
                <Badge variant={subscription.status === 'active' || subscription.status === 'trialing' ? 'success' : 'warning'}>
                  {subscription.status}
                </Badge>
                {subscription.cancelAtPeriodEnd ? (
                  <Badge variant="warning">{t('billing.cancelsOn', { date: subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : '' })}</Badge>
                ) : null}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(`billing.plan.${planId}Desc` as MessageKey)}
              </p>
              {subscription.currentPeriodEnd && planId !== 'free' && !subscription.cancelAtPeriodEnd ? (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarClock className="size-3.5" />
                  {t('billing.renewsOn', { date: formatDate(subscription.currentPeriodEnd) })}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {planId !== 'free' && subscription.provider === 'stripe' && !subscription.cancelAtPeriodEnd ? (
              <Button
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setCancelOpen(true)}
                disabled={!paymentsAvailable || busy !== null}
              >
                <XCircle className="size-4" /> {t('billing.cancel')}
              </Button>
            ) : null}
            {planId === 'free' ? (
              <Button onClick={() => choosePlan('pro')}>
                <Sparkles className="size-4" /> {t('common.upgrade')}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-3 sm:p-6">
          <UsageMeter
            icon={QrCode}
            label={t('dash.quota.static')}
            used={staticCount}
            limit={limits.maxStaticQr}
          />
          <UsageMeter
            icon={Zap}
            label={t('dash.quota.dynamic')}
            used={dynamicCount}
            limit={limits.maxDynamicQr}
          />
          <UsageMeter
            icon={FolderOpen}
            label={t('nav.folders')}
            used={folders.length}
            limit={limits.maxFolders}
          />
        </div>
      </Card>

      {/* Checkout panel */}
      {selectedPlan && selectedPlanData ? (
        <Card id="checkout-panel" className="border-primary/40 p-5 shadow-glow sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold">{t('billing.checkoutTitle')}</h3>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t('billing.checkoutHint')}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedPlan(null)} disabled={busy !== null}>
              {t('common.cancel')}
            </Button>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-2xl border border-border/70 bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    {React.createElement(PLAN_ICONS[selectedPlanData.id], { className: 'size-4' })}
                  </span>
                  <div>
                    <p className="font-bold">{t(`plan.${selectedPlanData.id}` as MessageKey)}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`billing.plan.${selectedPlanData.id}Desc` as MessageKey)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                {(['monthly', 'yearly'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setInterval(value)}
                    disabled={busy !== null}
                    className={cn(
                      'flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                      interval === value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border/70 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(value === 'monthly' ? 'pricing.monthly' : 'pricing.yearly')}
                    {value === 'yearly' ? (
                      <span className="ms-1 text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                        ({t('pricing.yearlyHint')})
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex items-end justify-between gap-2 border-t border-border/60 pt-4">
                <span className="text-sm text-muted-foreground">{t('billing.amount')}</span>
                <span className="text-2xl font-extrabold tabular-nums">
                  {formatCurrency(selectedPrice)}
                  <span className="ms-1 text-xs font-normal text-muted-foreground">
                    {t(interval === 'yearly' ? 'common.perYear' : 'common.perMonth')}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <ul className="space-y-2 text-sm">
                {selectedPlanData.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Check className="size-3" />
                    </span>
                    <span className="text-muted-foreground">{t(feature as MessageKey)}</span>
                  </li>
                ))}
              </ul>

              {checkoutError ? (
                <Alert variant="destructive">
                  <AlertDescription>{t(checkoutError as MessageKey)}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-2">
                <Button
                  className="w-full"
                  size="lg"
                  onClick={() => void startCheckout()}
                  disabled={!paymentsAvailable || busy !== null}
                >
                  {busy === 'checkout' ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
                  {t('billing.payNow')}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Button>
                {!paymentsAvailable ? (
                  <p className="text-center text-xs text-muted-foreground">{t('billing.paymentsDisabled')}</p>
                ) : (
                  <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
                    <ShieldCheck className="size-3.5" /> {t('billing.paymentsDisabledHint').split('.')[0]}.
                  </p>
                )}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Plans */}
      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">{t('billing.changePlan')}</h3>
            <p className="text-sm text-muted-foreground">{t('billing.subtitle')}</p>
          </div>
          <div className="inline-flex rounded-xl border border-border/70 bg-muted/40 p-1">
            {(['monthly', 'yearly'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setInterval(value)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition',
                  interval === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(value === 'monthly' ? 'pricing.monthly' : 'pricing.yearly')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {PLAN_ORDER.map((id) => {
            const plan = PLANS[id];
            const Icon = PLAN_ICONS[id];
            const isCurrent = planId === id;
            const isSelected = selectedPlan === id;
            const price = priceFor(id);
            const highlight = plan.highlighted;
            return (
              <Card
                key={id}
                className={cn(
                  'relative flex flex-col p-6 transition',
                  highlight && 'border-primary/50 shadow-glow',
                  isSelected && 'ring-2 ring-primary',
                )}
              >
                {highlight ? (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-gradient-to-r from-[var(--brand-from)] via-[var(--brand-mid)] to-[var(--brand-to)]" />
                ) : null}
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        'grid size-10 place-items-center rounded-xl',
                        id === 'free' && 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
                        id === 'pro' && 'bg-primary/10 text-primary',
                        id === 'business' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <h4 className="text-lg font-bold">{t(`plan.${id}` as MessageKey)}</h4>
                  </div>
                  {isCurrent ? <Badge variant="success">{t('pricing.currentPlan')}</Badge> : null}
                </div>
                <p className="mb-5 min-h-[2.5rem] text-sm text-muted-foreground">
                  {t(`billing.plan.${id}Desc` as MessageKey)}
                </p>
                <div className="mb-5 flex items-end gap-1">
                  <span className="text-4xl font-extrabold tracking-tight tabular-nums">
                    {price === 0 ? t('common.free') : formatCurrency(price)}
                  </span>
                  {price !== 0 ? (
                    <span className="pb-1 text-sm text-muted-foreground">
                      {t(interval === 'yearly' ? 'common.perYear' : 'common.perMonth')}
                    </span>
                  ) : null}
                </div>
                <ul className="mb-6 flex-1 space-y-2.5 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                        <Check className="size-3" />
                      </span>
                      <span className="text-muted-foreground">{t(feature as MessageKey)}</span>
                    </li>
                  ))}
                </ul>
                {isCurrent ? (
                  <Button variant="outline" className="w-full" disabled>
                    <Check className="size-4" /> {t('pricing.currentPlan')}
                  </Button>
                ) : id === 'free' ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      if (subscription.cancelAtPeriodEnd) setSelectedPlan(null);
                    }}
                    disabled
                  >
                    {t('plan.free')}
                  </Button>
                ) : (
                  <Button
                    variant={highlight ? 'default' : 'outline'}
                    className="w-full"
                    onClick={() => choosePlan(id)}
                  >
                    {isSelected ? t('common.apply') : t('pricing.choosePlan')}
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* Payment history */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <FileText className="size-4 text-primary" /> {t('billing.history')}
          </h3>
          <Badge variant="outline">{payments.length}</Badge>
        </div>
        {paymentsLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            className="m-5 border-0"
            icon={FileText}
            title={t('billing.noPayments')}
            description={t('billing.noPaymentsHint')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30 text-start text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">{t('billing.date')}</th>
                  <th className="px-5 py-3 font-medium">{t('billing.invoice')}</th>
                  <th className="px-5 py-3 text-end font-medium">{t('billing.amount')}</th>
                  <th className="px-5 py-3 font-medium">{t('billing.status')}</th>
                  <th className="px-5 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-muted-foreground">
                      {formatDate(payment.createdAt)}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium">{payment.description || t(`plan.${planId}` as MessageKey)}</p>
                      <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {payment.providerPaymentId ?? payment.id}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-end font-semibold tabular-nums">
                      {formatCurrency(payment.amountUsd, payment.currency)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={PAYMENT_STATUS_VARIANT[payment.status]}>{payment.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-end">
                      {payment.provider === 'stripe' && payment.providerPaymentId ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                          title={t('billing.manageHint')}
                        >
                          <ExternalLink className="size-3.5" />
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('billing.cancel')}
        description={t('billing.cancelConfirm')}
        confirmLabel={t('billing.cancel')}
        cancelLabel={t('common.cancel')}
        loading={busy === 'cancel'}
        onConfirm={cancelSubscription}
      />
    </div>
  );
}

function UsageMeter({
  icon: Icon,
  label,
  used,
  limit,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  used: number;
  limit: number;
}) {
  const { t, formatNumber } = useI18n();
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Icon className="size-3.5 text-primary" /> {label}
        </span>
        <span className="text-xs font-semibold tabular-nums">
          {formatNumber(used)} / {formatNumber(limit)}
        </span>
      </div>
      <Progress value={pct} className="h-1.5" indicatorClassName={pct >= 100 ? 'bg-destructive' : undefined} />
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        {t('dash.quota')} · {t('common.total')}
      </p>
    </div>
  );
}
