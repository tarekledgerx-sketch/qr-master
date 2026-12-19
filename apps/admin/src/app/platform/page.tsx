'use client';

import * as React from 'react';
import { CreditCard, Loader2, RefreshCw, Save, Settings2, ShieldAlert, Wrench } from 'lucide-react';
import { firstIssue, platformSettingsSchema } from '@qrmaster/validation';
import type { MessageKey } from '@qrmaster/core';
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
import { useAdmin } from '@/lib/admin-context';
import {
  fetchPlatformSettings,
  updatePlatformSettingsRow,
  type AdminPlatformSettings,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync } from '@/lib/use-async';

function PlatformForm({ settings, onSaved }: { settings: AdminPlatformSettings; onSaved: () => void }) {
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
          <h2 className="text-base font-bold">{t('admin.platform.title')}</h2>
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

export default function PlatformPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAsync(() => fetchPlatformSettings(), []);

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

      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {loading && !data ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-[420px] rounded-2xl" />
          <Skeleton className="h-[260px] rounded-2xl" />
        </div>
      ) : data ? (
        <PlatformForm settings={data} onSaved={reload} />
      ) : null}
    </div>
  );
}
