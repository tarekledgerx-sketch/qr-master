'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, Button, Skeleton, cn } from '@qrmaster/ui';
import { ErrorState, PageHeader } from '@/components/page-parts';
import { PlanEditor } from '@/components/plan-editor';
import { fetchPlans } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync } from '@/lib/use-async';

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
            <Skeleton key={item} className="h-[560px] rounded-2xl" />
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
