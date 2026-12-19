'use client';

import * as React from 'react';
import { Check, Crown, Loader2, RefreshCw, Save, Sparkles, X, Zap } from 'lucide-react';
import { firstIssue, planUpdateSchema } from '@qrmaster/validation';
import type { MessageKey } from '@qrmaster/core';
import type { PlanId } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Skeleton,
  cn,
  useToast,
} from '@qrmaster/ui';
import { ErrorState, PageHeader } from '@/components/page-parts';
import { useAdmin } from '@/lib/admin-context';
import { fetchPlans, updatePlanConfig, type AdminPlanConfigRow } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync } from '@/lib/use-async';

const PLAN_ICONS: Record<PlanId, React.ComponentType<{ className?: string }>> = {
  free: Sparkles,
  pro: Zap,
  business: Crown,
};

function PlanEditor({ plan, onSaved }: { plan: AdminPlanConfigRow; onSaved: () => void }) {
  const { t, formatNumber, formatCurrency } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();

  const [price, setPrice] = React.useState(String(plan.priceMonthlyUsd));
  const [maxStatic, setMaxStatic] = React.useState(String(plan.maxStaticQr));
  const [maxDynamic, setMaxDynamic] = React.useState(String(plan.maxDynamicQr));
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setPrice(String(plan.priceMonthlyUsd));
    setMaxStatic(String(plan.maxStaticQr));
    setMaxDynamic(String(plan.maxDynamicQr));
  }, [plan.priceMonthlyUsd, plan.maxStaticQr, plan.maxDynamicQr]);

  const dirty =
    price !== String(plan.priceMonthlyUsd) ||
    maxStatic !== String(plan.maxStaticQr) ||
    maxDynamic !== String(plan.maxDynamicQr);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const priceNum = price.trim() === '' ? NaN : Number(price);
    const staticNum = maxStatic.trim() === '' ? NaN : Number(maxStatic);
    const dynamicNum = maxDynamic.trim() === '' ? NaN : Number(maxDynamic);
    if (!Number.isFinite(priceNum) || !Number.isFinite(staticNum) || !Number.isFinite(dynamicNum)) {
      setError(t('validation.number'));
      return;
    }
    const parsed = planUpdateSchema.safeParse({
      planId: plan.planId,
      priceMonthlyUsd: priceNum,
      maxStaticQr: staticNum,
      maxDynamicQr: dynamicNum,
    });
    if (!parsed.success) {
      const issue = firstIssue(parsed.error);
      setError(t((issue.startsWith('validation.') ? issue : 'validation.number') as MessageKey));
      return;
    }
    setSaving(true);
    try {
      await updatePlanConfig(self?.email ?? '', parsed.data);
      toast({ title: t('admin.plans.saved'), variant: 'success' });
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'error.generic';
      setError(t((message.startsWith('error.') ? message : 'error.generic') as MessageKey));
    } finally {
      setSaving(false);
    }
  };

  const Icon = PLAN_ICONS[plan.planId];
  const featureEntries: Array<{ key: MessageKey; enabled: boolean }> = [
    { key: 'plan.feature.logoFrames' as MessageKey, enabled: plan.customLogo && plan.customFrames },
    { key: 'plan.feature.pdfExport' as MessageKey, enabled: plan.pdfExport },
    { key: 'plan.feature.advancedAnalytics' as MessageKey, enabled: plan.advancedAnalytics },
    { key: 'plan.feature.apiAccess' as MessageKey, enabled: plan.apiAccess },
  ];

  return (
    <Card className="flex flex-col p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              'grid size-10 place-items-center rounded-xl',
              plan.planId === 'free' && 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
              plan.planId === 'pro' && 'bg-primary/10 text-primary',
              plan.planId === 'business' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
            )}
          >
            <Icon className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold">{t(`plan.${plan.planId}` as MessageKey)}</h2>
            <p className="text-xs text-muted-foreground" dir="ltr">
              {plan.planId}
            </p>
          </div>
        </div>
        <Badge variant="outline">
          {formatCurrency(plan.priceYearlyUsd)} {t('common.perYear')}
        </Badge>
      </div>

      <form onSubmit={save} className="space-y-4" noValidate>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <Field label={t('admin.plans.price')} htmlFor={`price-${plan.planId}`}>
          <Input
            id={`price-${plan.planId}`}
            type="number"
            min={0}
            max={10000}
            step="0.01"
            inputMode="decimal"
            dir="ltr"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('admin.plans.limits')} · ${t('dash.quota.static')}`} htmlFor={`static-${plan.planId}`}>
            <Input
              id={`static-${plan.planId}`}
              type="number"
              min={0}
              max={1000000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={maxStatic}
              onChange={(event) => setMaxStatic(event.target.value)}
            />
          </Field>
          <Field label={`${t('admin.plans.limits')} · ${t('dash.quota.dynamic')}`} htmlFor={`dynamic-${plan.planId}`}>
            <Input
              id={`dynamic-${plan.planId}`}
              type="number"
              min={0}
              max={1000000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={maxDynamic}
              onChange={(event) => setMaxDynamic(event.target.value)}
            />
          </Field>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!dirty || saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {t('common.save')}
          </Button>
        </div>
      </form>

      <div className="mt-4 space-y-2 border-t border-border/60 pt-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{t('admin.metrics.scans')}</span>
          <span className="font-semibold tabular-nums">{formatNumber(plan.maxScansPerMonth)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{t('nav.folders')}</span>
          <span className="font-semibold tabular-nums">{formatNumber(plan.maxFolders)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{t('admin.teamMembers')}</span>
          <span className="font-semibold tabular-nums">{formatNumber(plan.teamMembers)}</span>
        </div>
        <div className="pt-1">
          {featureEntries.map(({ key, enabled }) => (
            <div key={key} className="flex items-center gap-2 py-1">
              {enabled ? (
                <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <X className="size-3.5 shrink-0 text-muted-foreground/60" />
              )}
              <span className={enabled ? '' : 'text-muted-foreground'}>{t(key)}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

export default function PlansPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(() => fetchPlans(), []);

  return (
    <div>
      <PageHeader
        title={t('admin.plans.title')}
        description={t('admin.plans.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <Alert variant="info" className="mb-5">
        <AlertDescription>{t('admin.plans.yearlyNote')}</AlertDescription>
      </Alert>

      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-[480px] rounded-2xl" />
          ))}
        </div>
      ) : data ? (
        <div className="grid items-start gap-5 lg:grid-cols-3">
          {data.map((plan) => (
            <PlanEditor key={plan.planId} plan={plan} onSaved={reload} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
