'use client';

import * as React from 'react';
import {
  Check,
  CreditCard,
  Crown,
  FlaskConical,
  Loader2,
  Package,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  Sparkles,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  BRANDING_PRESETS,
  DEFAULT_BRANDING,
  PLAN_ORDER,
  applyBranding,
  broadcastBranding,
  isBrandingColor,
  type BrandingColors,
  type MessageKey,
} from '@qrmaster/core';
import { brandingSchema, firstIssue, platformSettingsSchema } from '@qrmaster/validation';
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
  Switch,
  cn,
  useToast,
} from '@qrmaster/ui';
import { ErrorState, PageHeader } from '@/components/page-parts';
import { PlanEditor } from '@/components/plan-editor';
import { useAdmin } from '@/lib/admin-context';
import {
  adminSetUserPlan,
  effectivePlan,
  fetchPlans,
  fetchPlatformSettings,
  fetchUserSubscription,
  updateBranding,
  updatePlatformSettingsRow,
  type AdminPlanConfigRow,
  type AdminPlatformSettings,
  type AdminSubscriptionRow,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { useAsync } from '@/lib/use-async';

type SettingsTab = 'general' | 'plans' | 'appearance' | 'testing';

const TABS: Array<{ id: SettingsTab; labelKey: MessageKey; icon: LucideIcon }> = [
  { id: 'general', labelKey: 'admin.settings.tab.general', icon: Settings2 },
  { id: 'plans', labelKey: 'admin.settings.tab.plans', icon: Package },
  { id: 'appearance', labelKey: 'admin.settings.tab.appearance', icon: Palette },
  { id: 'testing', labelKey: 'admin.settings.tab.testing', icon: FlaskConical },
];

const PLAN_ICONS: Record<PlanId, LucideIcon> = {
  free: Sparkles,
  pro: Zap,
  business: Crown,
};

/* --------------------------------- General -------------------------------- */

function GeneralForm({ settings, onSaved }: { settings: AdminPlatformSettings; onSaved: () => void }) {
  const { t } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();

  const [maintenance, setMaintenance] = React.useState(settings.maintenanceMode);
  const [signups, setSignups] = React.useState(settings.signupsEnabled);
  const [rateLimit, setRateLimit] = React.useState(String(settings.scanRateLimitPerMinute));
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setMaintenance(settings.maintenanceMode);
    setSignups(settings.signupsEnabled);
    setRateLimit(String(settings.scanRateLimitPerMinute));
  }, [settings.maintenanceMode, settings.signupsEnabled, settings.scanRateLimitPerMinute]);

  const dirty =
    maintenance !== settings.maintenanceMode ||
    signups !== settings.signupsEnabled ||
    rateLimit !== String(settings.scanRateLimitPerMinute);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!self) return;
    setError(null);
    const limitNum = rateLimit.trim() === '' ? NaN : Number(rateLimit);
    if (!Number.isFinite(limitNum)) {
      setError(t('validation.number'));
      return;
    }
    const parsed = platformSettingsSchema.safeParse({
      maintenanceMode: maintenance,
      signupsEnabled: signups,
      redirectRateLimitPerMinute: limitNum,
    });
    if (!parsed.success) {
      const issue = firstIssue(parsed.error);
      setError(t((issue.startsWith('validation.') ? issue : 'validation.number') as MessageKey));
      return;
    }
    setSaving(true);
    try {
      await updatePlatformSettingsRow(self.email, self.id, {
        maintenanceMode: parsed.data.maintenanceMode,
        signupsEnabled: parsed.data.signupsEnabled,
        scanRateLimitPerMinute: parsed.data.redirectRateLimitPerMinute,
      });
      toast({ title: t('admin.platform.saved'), variant: 'success' });
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'error.generic';
      setError(t((message.startsWith('error.') ? message : 'error.generic') as MessageKey));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Settings2 className="size-4 text-primary" />
          <h2 className="text-base font-bold">{t('admin.settings.tab.general')}</h2>
        </div>
        <form onSubmit={save} className="space-y-5" noValidate>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 p-4">
            <div className="min-w-0">
              <label htmlFor="platform-maintenance" className="flex items-center gap-2 text-sm font-semibold">
                <Wrench className="size-4 text-amber-600 dark:text-amber-400" /> {t('admin.platform.maintenance')}
              </label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('admin.platform.maintenanceHint')}
              </p>
            </div>
            <Switch id="platform-maintenance" checked={maintenance} onCheckedChange={setMaintenance} />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 p-4">
            <div className="min-w-0">
              <label htmlFor="platform-signups" className="text-sm font-semibold">
                {t('admin.platform.signups')}
              </label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('auth.register.subtitle')}</p>
            </div>
            <Switch id="platform-signups" checked={signups} onCheckedChange={setSignups} />
          </div>

          <Field label={t('admin.platform.rateLimit')} htmlFor="platform-rate-limit">
            <Input
              id="platform-rate-limit"
              type="number"
              min={10}
              max={10000}
              step="1"
              inputMode="numeric"
              dir="ltr"
              value={rateLimit}
              onChange={(event) => setRateLimit(event.target.value)}
              className="max-w-[220px]"
            />
          </Field>

          <div className="flex justify-end">
            <Button type="submit" disabled={!dirty || saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-5">
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
            <CreditCard className="size-4 text-primary" /> {t('admin.platform.payments')}
          </h3>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">{t('billing.status')}</span>
            <Badge variant={settings.paymentsEnabled ? 'success' : 'secondary'}>
              {settings.paymentsEnabled ? t('admin.enabled') : t('admin.disabled')}
            </Badge>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t('admin.platform.paymentsReadOnly')}</p>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
            <ShieldAlert className="size-4 text-primary" /> {t('admin.reports.title')}
          </h3>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{t('admin.platform.abuseThreshold')}</span>
            <span className="font-semibold tabular-nums">{settings.abuseAutoBlockThreshold}</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t('admin.platform.abuseThresholdHint')}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">{t('admin.platform.serverManaged')}</p>
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------- Plans --------------------------------- */

function PlansSection({ plans, onSaved }: { plans: AdminPlanConfigRow[]; onSaved: () => void }) {
  const { t } = useI18n();
  return (
    <div>
      <Alert variant="info" className="mb-5">
        <AlertDescription>{t('admin.plans.yearlyNote')}</AlertDescription>
      </Alert>
      <p className="mb-5 text-sm text-muted-foreground">{t('admin.settings.plans.subtitle')}</p>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanEditor key={plan.planId} plan={plan} onSaved={onSaved} />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------- Appearance ------------------------------ */

function sameBranding(a: BrandingColors, b: BrandingColors): boolean {
  return (
    a.primary.toLowerCase() === b.primary.toLowerCase() &&
    a.accent.toLowerCase() === b.accent.toLowerCase() &&
    a.gradientFrom.toLowerCase() === b.gradientFrom.toLowerCase() &&
    a.gradientTo.toLowerCase() === b.gradientTo.toLowerCase()
  );
}

const COLOR_FIELDS: Array<{ key: keyof BrandingColors; labelKey: MessageKey }> = [
  { key: 'primary', labelKey: 'admin.settings.appearance.primary' },
  { key: 'accent', labelKey: 'admin.settings.appearance.accent' },
  { key: 'gradientFrom', labelKey: 'admin.settings.appearance.gradientFrom' },
  { key: 'gradientTo', labelKey: 'admin.settings.appearance.gradientTo' },
];

function AppearanceForm({ branding, onSaved }: { branding: BrandingColors; onSaved: () => void }) {
  const { t } = useI18n();
  const { profile: self } = useAdmin();
  const { resolvedTheme } = useTheme();
  const { toast } = useToast();

  const [draft, setDraft] = React.useState<BrandingColors>(branding);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const savedRef = React.useRef(branding);
  const darkRef = React.useRef(resolvedTheme === 'dark');
  savedRef.current = branding;
  darkRef.current = resolvedTheme === 'dark';

  React.useEffect(() => {
    setDraft(branding);
  }, [branding]);

  // Live preview while editing.
  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    applyBranding(document.documentElement, draft, resolvedTheme === 'dark');
  }, [draft, resolvedTheme]);

  // Revert unsaved preview colors when leaving the page.
  React.useEffect(
    () => () => {
      if (typeof document !== 'undefined') {
        applyBranding(document.documentElement, savedRef.current, darkRef.current);
      }
    },
    [],
  );

  const dirty = !sameBranding(draft, branding);

  const setColor = (key: keyof BrandingColors, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!self) return;
    setError(null);
    const parsed = brandingSchema.safeParse(draft);
    if (!parsed.success) {
      setError(t('validation.required'));
      return;
    }
    setSaving(true);
    try {
      await updateBranding(self.email, self.id, parsed.data);
      broadcastBranding(parsed.data);
      toast({ title: t('admin.settings.appearance.saved'), variant: 'success' });
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'error.generic';
      setError(t((message.startsWith('error.') ? message : 'error.generic') as MessageKey));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="p-5 sm:p-6">
        <div className="mb-1 flex items-center gap-2">
          <Palette className="size-4 text-primary" />
          <h2 className="text-base font-bold">{t('admin.settings.appearance.title')}</h2>
        </div>
        <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
          {t('admin.settings.appearance.subtitle')}
        </p>

        <form onSubmit={save} className="space-y-5" noValidate>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              {t('admin.settings.appearance.presets')}
            </p>
            <div className="flex flex-wrap gap-2">
              {BRANDING_PRESETS.map((preset) => {
                const active = sameBranding(draft, preset.colors);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.id}
                    aria-label={preset.id}
                    aria-pressed={active}
                    onClick={() => setDraft(preset.colors)}
                    className={cn(
                      'grid size-9 place-items-center rounded-full border-2 text-white shadow-sm transition hover:scale-105',
                      active ? 'border-foreground ring-2 ring-primary/40' : 'border-transparent',
                    )}
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${preset.colors.gradientFrom}, ${preset.colors.accent}, ${preset.colors.gradientTo})`,
                    }}
                  >
                    {active ? <Check className="size-4 drop-shadow" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {COLOR_FIELDS.map((field) => (
              <Field key={field.key} label={t(field.labelKey)} htmlFor={`brand-${field.key}`}>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={t(field.labelKey)}
                    value={isBrandingColor(draft[field.key]) ? draft[field.key] : '#6366f1'}
                    onChange={(event) => setColor(field.key, event.target.value)}
                    className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-border bg-background p-1"
                  />
                  <Input
                    id={`brand-${field.key}`}
                    dir="ltr"
                    maxLength={7}
                    value={draft[field.key]}
                    onChange={(event) => setColor(field.key, event.target.value)}
                    className="font-mono"
                  />
                </div>
              </Field>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDraft(DEFAULT_BRANDING)}
              disabled={sameBranding(draft, DEFAULT_BRANDING)}
            >
              <RotateCcw className="size-4" /> {t('admin.settings.appearance.reset')}
            </Button>
            <Button type="submit" disabled={!dirty || saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="mb-4 text-sm font-bold">{t('admin.settings.appearance.preview')}</h3>
        <div className="space-y-4">
          <div
            className="h-2 rounded-full"
            style={{
              backgroundImage:
                'linear-gradient(to right, var(--brand-from), var(--brand-mid), var(--brand-to))',
            }}
          />
          <p className="gradient-text text-2xl font-extrabold tracking-tight">
            {t('admin.settings.appearance.previewHeading')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button">{t('admin.settings.appearance.previewButton')}</Button>
            <Button type="button" variant="outline">
              {t('common.cancel')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-transparent bg-accent text-accent-foreground">
              {t('admin.settings.appearance.previewBadge')}
            </Badge>
            <Badge variant="outline">{t('common.active')}</Badge>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{t('admin.settings.appearance.primary')}</p>
            <p className="mt-1 text-sm font-semibold text-primary">{t('admin.settings.testing.currentPlan')}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}

/* --------------------------------- Testing -------------------------------- */

function TestPlanSection({
  subscription,
  plans,
  onSaved,
}: {
  subscription: AdminSubscriptionRow | null;
  plans: AdminPlanConfigRow[];
  onSaved: () => void;
}) {
  const { t, formatCurrency, formatNumber } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState<PlanId | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const currentPlan = effectivePlan(subscription ?? undefined);
  const planById = new Map<PlanId, AdminPlanConfigRow>(plans.map((plan) => [plan.planId, plan]));

  const applyPlan = async (planId: PlanId) => {
    if (!self || busy) return;
    setError(null);
    setBusy(planId);
    try {
      await adminSetUserPlan(self.id, planId);
      toast({ title: t('admin.settings.testing.saved'), description: t(`plan.${planId}` as MessageKey), variant: 'success' });
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'error.generic';
      setError(t((message.startsWith('error.') ? message : 'error.generic') as MessageKey));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="mb-1 flex items-center gap-2">
          <FlaskConical className="size-4 text-primary" />
          <h2 className="text-base font-bold">{t('admin.settings.testing.title')}</h2>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('admin.settings.testing.subtitle')}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-sm">
          <span className="text-muted-foreground">{t('admin.settings.testing.currentPlan')}</span>
          <Badge variant={currentPlan === 'free' ? 'outline' : currentPlan === 'pro' ? 'default' : 'warning'}>
            {t(`plan.${currentPlan}` as MessageKey)}
          </Badge>
          {subscription ? (
            <span className="text-xs text-muted-foreground" dir="ltr">
              {subscription.provider} · {subscription.status}
            </span>
          ) : null}
        </div>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {PLAN_ORDER.map((planId) => {
          const plan = planById.get(planId);
          const Icon = PLAN_ICONS[planId];
          const active = currentPlan === planId;
          return (
            <Card key={planId} className={cn('flex flex-col p-5', active && 'border-primary/60 shadow-glow')}>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'grid size-10 place-items-center rounded-xl',
                      planId === 'free' && 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
                      planId === 'pro' && 'bg-primary/10 text-primary',
                      planId === 'business' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold">{t(`plan.${planId}` as MessageKey)}</h3>
                    {plan ? (
                      <p className="text-xs text-muted-foreground">
                        {formatCurrency(plan.priceMonthlyUsd)} {t('common.perMonth')}
                      </p>
                    ) : null}
                  </div>
                </div>
                {active ? (
                  <Badge variant="success">
                    <Check className="size-3" /> {t('admin.settings.testing.current')}
                  </Badge>
                ) : null}
              </div>

              {plan ? (
                <dl className="mb-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('dash.quota.dynamic')}</dt>
                    <dd className="font-semibold tabular-nums">{formatNumber(plan.maxDynamicQr)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('dash.quota.static')}</dt>
                    <dd className="font-semibold tabular-nums">{formatNumber(plan.maxStaticQr)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('admin.plans.scansPerMonth')}</dt>
                    <dd className="font-semibold tabular-nums">{formatNumber(plan.maxScansPerMonth)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('nav.folders')}</dt>
                    <dd className="font-semibold tabular-nums">{formatNumber(plan.maxFolders)}</dd>
                  </div>
                </dl>
              ) : null}

              <div className="mt-auto">
                <Button
                  type="button"
                  variant={active ? 'outline' : 'default'}
                  className="w-full"
                  disabled={active || busy !== null}
                  onClick={() => void applyPlan(planId)}
                >
                  {busy === planId ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />}
                  {active ? t('admin.settings.testing.current') : t('admin.settings.testing.usePlan')}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">{t('admin.settings.testing.hint')}</p>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function PlatformPage() {
  const { t } = useI18n();
  const { profile: self } = useAdmin();
  const [tab, setTab] = React.useState<SettingsTab>('general');

  const { data, loading, error, reload } = useAsync(async () => {
    const [settings, plans, subscription] = await Promise.all([
      fetchPlatformSettings(),
      fetchPlans(),
      self ? fetchUserSubscription(self.id) : Promise.resolve(null),
    ]);
    return { settings, plans, subscription };
  }, [self?.id]);

  return (
    <div>
      <PageHeader
        title={t('admin.platform.title')}
        description={t('admin.platform.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <div
        role="tablist"
        aria-label={t('admin.platform.title')}
        className="mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-border/70 bg-card/60 p-1.5"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition',
                active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <item.icon className="size-4" />
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <div className="space-y-5">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-[420px] rounded-2xl" />
        </div>
      ) : data ? (
        <>
          {tab === 'general' ? <GeneralForm settings={data.settings} onSaved={reload} /> : null}
          {tab === 'plans' ? <PlansSection plans={data.plans} onSaved={reload} /> : null}
          {tab === 'appearance' ? <AppearanceForm branding={data.settings.branding} onSaved={reload} /> : null}
          {tab === 'testing' ? (
            <TestPlanSection subscription={data.subscription} plans={data.plans} onSaved={reload} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
