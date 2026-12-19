'use client';

import { Generator } from '@/components/generator';
import { useDashboard } from '@/lib/dashboard-context';
import { useI18n } from '@/lib/i18n';

export default function DashboardGeneratorPage() {
  const { t } = useI18n();
  const { planId, limits, refresh } = useDashboard();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('gen.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('gen.subtitle')}</p>
      </div>
      <Generator planId={planId} limits={limits} onSaved={() => void refresh()} />
    </div>
  );
}
