'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  DollarSign,
  FileClock,
  Flag,
  QrCode,
  RefreshCw,
  ScanLine,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card, Skeleton, StatCard, cn } from '@qrmaster/ui';
import { ErrorState, PageHeader } from '@/components/page-parts';
import { fetchAuditLogs, fetchPlatformMetrics, fetchReports } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync } from '@/lib/use-async';

const REPORT_VARIANT: Record<string, 'warning' | 'success' | 'secondary' | 'destructive'> = {
  open: 'warning',
  reviewing: 'warning',
  resolved: 'success',
  dismissed: 'secondary',
};

export default function OverviewPage() {
  const { t, formatNumber, formatCurrency, formatRelative, formatDateTime } = useI18n();
  const { data, loading, error, reload } = useAsync(
    () =>
      Promise.all([
        fetchPlatformMetrics(),
        fetchReports(5),
        fetchAuditLogs(7),
      ]).then(([metrics, reports, audit]) => ({ metrics, reports, audit })),
    [],
  );

  return (
    <div>
      <PageHeader
        title={t('admin.overview')}
        description={t('admin.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 7 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Users}
              accent="primary"
              label={t('admin.metrics.users')}
              value={formatNumber(data.metrics.totalUsers)}
            />
            <StatCard
              icon={Activity}
              accent="emerald"
              label={t('admin.metrics.activeUsers')}
              value={formatNumber(data.metrics.activeUsers30d)}
            />
            <StatCard
              icon={QrCode}
              accent="sky"
              label={t('admin.metrics.codes')}
              value={formatNumber(data.metrics.totalCodes)}
              hint={`${formatNumber(data.metrics.dynamicCodes)} ${t('admin.metrics.dynamic').toLowerCase()}`}
            />
            <StatCard
              icon={ScanLine}
              accent="violet"
              label={t('admin.metrics.scans')}
              value={formatNumber(data.metrics.scans30d)}
            />
            <StatCard
              icon={Zap}
              accent="primary"
              label={t('admin.metrics.dynamic')}
              value={formatNumber(data.metrics.dynamicCodes)}
            />
            <StatCard
              icon={DollarSign}
              accent="emerald"
              label={t('admin.metrics.mrr')}
              value={formatCurrency(data.metrics.mrrUsd)}
              hint={`${formatNumber(data.metrics.paidSubscriptions)} × ${t('nav.subscriptions')}`}
            />
            <StatCard
              icon={TrendingUp}
              accent="amber"
              label={t('admin.metrics.conversion')}
              value={`${formatNumber(Math.round(data.metrics.conversionRate * 1000) / 10)}%`}
              hint={`${formatNumber(data.metrics.paidUsers)} / ${formatNumber(data.metrics.totalUsers)}`}
            />
            <StatCard
              icon={Flag}
              accent="amber"
              label={t('nav.reports')}
              value={formatNumber(data.reports.filter((report) => report.status === 'open').length)}
              hint={`${t('common.total')}: ${formatNumber(data.reports.length)}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Flag className="size-4 text-primary" /> {t('admin.reports.title')}
                </h2>
                <Link href="/reports" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  {t('common.view')} <ArrowRight className="size-3.5 rtl:rotate-180" />
                </Link>
              </div>
              {data.reports.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t('admin.reports.empty')}</p>
              ) : (
                <ul className="divide-y divide-border/50">
                  {data.reports.map((report) => (
                    <li key={report.id} className="flex items-start justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium capitalize">
                          {report.reason}
                          {report.shortCode ? (
                            <span className="ms-2 font-mono text-xs text-muted-foreground" dir="ltr">
                              {report.shortCode}
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {report.reporterEmail ?? t('common.unknown')} · {formatRelative(report.createdAt)}
                        </p>
                      </div>
                      <Badge variant={REPORT_VARIANT[report.status] ?? 'secondary'}>{report.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <FileClock className="size-4 text-primary" /> {t('admin.audit.title')}
                </h2>
                <Link href="/audit" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  {t('common.view')} <ArrowRight className="size-3.5 rtl:rotate-180" />
                </Link>
              </div>
              {data.audit.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t('admin.noResults')}</p>
              ) : (
                <ul className="divide-y divide-border/50">
                  {data.audit.map((entry) => (
                    <li key={entry.id} className="flex items-start justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" dir="ltr">
                          {entry.action}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                          {entry.targetType}
                          {entry.targetId ? ` · ${entry.targetId}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
