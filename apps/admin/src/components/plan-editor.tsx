'use client';

import * as React from 'react';
import { Crown, Loader2, Save, Sparkles, Zap } from 'lucide-react';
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
  Switch,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useAdmin } from '@/lib/admin-context';
import { updatePlanConfig, type AdminPlanConfigRow } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

const PLAN_ICONS: Record<PlanId, React.ComponentType<{ className?: string }>> = {
  free: Sparkles,
  pro: Zap,
  business: Crown,
};

const FEATURES: Array<{ key: keyof AdminPlanConfigRow; labelKey: MessageKey }> = [
  { key: 'customLogo', labelKey: 'admin.planFeature.customLogo' },
  { key: 'customFrames', labelKey: 'admin.planFeature.customFrames' },
  { key: 'pdfExport', labelKey: 'plan.feature.pdfExport' },
  { key: 'advancedAnalytics', labelKey: 'plan.feature.advancedAnalytics' },
  { key: 'apiAccess', labelKey: 'plan.feature.apiAccess' },
];

export function PlanEditor({ plan, onSaved }: { plan: AdminPlanConfigRow; onSaved: () => void }) {
  const { t, formatCurrency } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();

  const [price, setPrice] = React.useState(String(plan.priceMonthlyUsd));
  const [maxStatic, setMaxStatic] = React.useState(String(plan.maxStaticQr));
  const [maxDynamic, setMaxDynamic] = React.useState(String(plan.maxDynamicQr));
  const [maxScans, setMaxScans] = React.useState(String(plan.maxScansPerMonth));
  const [maxFolders, setMaxFolders] = React.useState(String(plan.maxFolders));
  const [teamMembers, setTeamMembers] = React.useState(String(plan.teamMembers));
  const [retention, setRetention] = React.useState(String(plan.dataRetentionDays));
  const [features, setFeatures] = React.useState<Record<string, boolean>>({
    customLogo: plan.customLogo,
    customFrames: plan.customFrames,
    pdfExport: plan.pdfExport,
    advancedAnalytics: plan.advancedAnalytics,
    apiAccess: plan.apiAccess,
  });
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setPrice(String(plan.priceMonthlyUsd));
    setMaxStatic(String(plan.maxStaticQr));
    setMaxDynamic(String(plan.maxDynamicQr));
    setMaxScans(String(plan.maxScansPerMonth));
    setMaxFolders(String(plan.maxFolders));
    setTeamMembers(String(plan.teamMembers));
    setRetention(String(plan.dataRetentionDays));
    setFeatures({
      customLogo: plan.customLogo,
      customFrames: plan.customFrames,
      pdfExport: plan.pdfExport,
      advancedAnalytics: plan.advancedAnalytics,
      apiAccess: plan.apiAccess,
    });
  }, [
    plan.priceMonthlyUsd,
    plan.maxStaticQr,
    plan.maxDynamicQr,
    plan.maxScansPerMonth,
    plan.maxFolders,
    plan.teamMembers,
    plan.dataRetentionDays,
    plan.customLogo,
    plan.customFrames,
    plan.pdfExport,
    plan.advancedAnalytics,
    plan.apiAccess,
  ]);

  const dirty =
    price !== String(plan.priceMonthlyUsd) ||
    maxStatic !== String(plan.maxStaticQr) ||
    maxDynamic !== String(plan.maxDynamicQr) ||
    maxScans !== String(plan.maxScansPerMonth) ||
    maxFolders !== String(plan.maxFolders) ||
    teamMembers !== String(plan.teamMembers) ||
    retention !== String(plan.dataRetentionDays) ||
    features.customLogo !== plan.customLogo ||
    features.customFrames !== plan.customFrames ||
    features.pdfExport !== plan.pdfExport ||
    features.advancedAnalytics !== plan.advancedAnalytics ||
    features.apiAccess !== plan.apiAccess;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const toNumber = (value: string) => (value.trim() === '' ? NaN : Number(value));
    const numbers = {
      price: toNumber(price),
      maxStatic: toNumber(maxStatic),
      maxDynamic: toNumber(maxDynamic),
      maxScans: toNumber(maxScans),
      maxFolders: toNumber(maxFolders),
      teamMembers: toNumber(teamMembers),
      retention: toNumber(retention),
    };
    if (Object.values(numbers).some((value) => !Number.isFinite(value))) {
      setError(t('validation.number'));
      return;
    }
    const parsed = planUpdateSchema.safeParse({
      planId: plan.planId,
      priceMonthlyUsd: numbers.price,
      maxStaticQr: numbers.maxStatic,
      maxDynamicQr: numbers.maxDynamic,
      maxScansPerMonth: numbers.maxScans,
      maxFolders: numbers.maxFolders,
      teamMembers: numbers.teamMembers,
      dataRetentionDays: numbers.retention,
      customLogo: features.customLogo,
      customFrames: features.customFrames,
      pdfExport: features.pdfExport,
      advancedAnalytics: features.advancedAnalytics,
      apiAccess: features.apiAccess,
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
          <Field label={t('dash.quota.static')} htmlFor={`static-${plan.planId}`}>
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
          <Field label={t('dash.quota.dynamic')} htmlFor={`dynamic-${plan.planId}`}>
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
          <Field label={t('admin.plans.scansPerMonth')} htmlFor={`scans-${plan.planId}`}>
            <Input
              id={`scans-${plan.planId}`}
              type="number"
              min={0}
              max={100000000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={maxScans}
              onChange={(event) => setMaxScans(event.target.value)}
            />
          </Field>
          <Field label={t('nav.folders')} htmlFor={`folders-${plan.planId}`}>
            <Input
              id={`folders-${plan.planId}`}
              type="number"
              min={0}
              max={100000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={maxFolders}
              onChange={(event) => setMaxFolders(event.target.value)}
            />
          </Field>
          <Field label={t('admin.teamMembers')} htmlFor={`team-${plan.planId}`}>
            <Input
              id={`team-${plan.planId}`}
              type="number"
              min={1}
              max={10000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={teamMembers}
              onChange={(event) => setTeamMembers(event.target.value)}
            />
          </Field>
          <Field label={t('admin.plans.retentionDays')} htmlFor={`retention-${plan.planId}`}>
            <Input
              id={`retention-${plan.planId}`}
              type="number"
              min={1}
              max={3650}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={retention}
              onChange={(event) => setRetention(event.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-2 border-t border-border/60 pt-4">
          <p className="text-xs font-semibold text-muted-foreground">{t('admin.plans.features')}</p>
          {FEATURES.map((feature) => (
            <label
              key={feature.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs"
            >
              <span>{t(feature.labelKey)}</span>
              <Switch
                checked={Boolean(features[feature.key])}
                onCheckedChange={(checked) =>
                  setFeatures((prev) => ({ ...prev, [feature.key]: checked }))
                }
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!dirty || saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
