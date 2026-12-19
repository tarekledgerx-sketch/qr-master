'use client';

import { ScannerView } from '@/components/scanner-view';
import { useI18n } from '@/lib/i18n';

export default function DashboardScannerPage() {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('scan.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('scan.subtitle')}</p>
      </div>
      <ScannerView />
    </div>
  );
}
