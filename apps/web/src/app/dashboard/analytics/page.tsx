'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  CalendarRange,
  Download,
  Lock,
  MousePointerClick,
  QrCode,
  TrendingUp,
} from 'lucide-react';
import {
  aggregateScans,
  bucketSeries,
  buildScanSeries,
  filterByRange,
  granularityFor,
  planAllows,
  rangeDays,
  rangeMonths,
  trendPercent,
} from '@qrmaster/core';
import { downloadText, sanitizeFilename } from '@qrmaster/qr-engine/raster';
import type { MessageKey } from '@qrmaster/core';
import type { ScanEvent } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  EmptyState,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatCard,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useDashboard } from '@/lib/dashboard-context';
import { useI18n } from '@/lib/i18n';

type RangeKey = '7d' | '30d' | '90d' | '12m';

const RANGES: Array<{ key: RangeKey; labelKey: MessageKey; days: number }> = [
  { key: '7d', labelKey: 'analytics.range.7d', days: 7 },
  { key: '30d', labelKey: 'analytics.range.30d', days: 30 },
  { key: '90d', labelKey: 'analytics.range.90d', days: 90 },
  { key: '12m', labelKey: 'analytics.range.12m', days: 365 },
];

function csvCell(value: string | number): string {
  const raw = String(value);
  return /[",\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export default function AnalyticsPage() {
  const { t, formatNumber, locale } = useI18n();
  const { toast } = useToast();
  const { codes, scans, loading, scansLoading, planId } = useDashboard();

  const [range, setRange] = React.useState<RangeKey>('30d');
  const [codeFilter, setCodeFilter] = React.useState<string>('all');

  const advanced = planAllows(planId, 'advancedAnalytics');
  const dynamicCodes = React.useMemo(() => codes.filter((c) => c.mode === 'dynamic'), [codes]);
  const codeById = React.useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);

  const now = React.useMemo(() => new Date(), [range, scans.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = React.useMemo(() => {
    if (range === '12m') return rangeMonths(12, now);
    const days = RANGES.find((r) => r.key === range)?.days ?? 30;
    return rangeDays(days, now);
  }, [range, now]);
  const previous = React.useMemo(() => {
    const span = current.to.getTime() - current.from.getTime();
    const prevTo = new Date(current.from.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - span);
    return { from: prevFrom, to: prevTo };
  }, [current]);

  const codeScoped = React.useMemo(
    () => scans.filter((s) => codeFilter === 'all' || s.qrId === codeFilter),
    [scans, codeFilter],
  );

  const currentScans = React.useMemo(
    () => filterByRange(codeScoped, current.from, current.to),
    [codeScoped, current],
  );
  const previousScans = React.useMemo(
    () => filterByRange(codeScoped, previous.from, previous.to),
    [codeScoped, previous],
  );

  const days = Math.max(1, Math.round((current.to.getTime() - current.from.getTime()) / 86400000));
  const granularity = granularityFor(days);
  const series = React.useMemo(
    () => bucketSeries(buildScanSeries(currentScans, current.from, current.to), granularity),
    [currentScans, current, granularity],
  );
  const aggregate = React.useMemo(() => aggregateScans(currentScans), [currentScans]);
  const trend = trendPercent(currentScans.length, previousScans.length);

  const maxPoint = Math.max(1, ...series.map((p) => p.count));
  const dailyAvg = days > 0 ? currentScans.length / days : 0;
  const peak = series.reduce<{ label: string; count: number }>(
    (best, point) => (point.count > best.count ? { label: point.date, count: point.count } : best),
    { label: '-', count: 0 },
  );

  // CSV export includes only aggregated, non-identifying scan data.
  const exportCsv = () => {
    const lines = ['date,scans'];
    for (const point of series) lines.push(`${csvCell(point.date)},${point.count}`);
    lines.push('');
    lines.push('metric,value');
    lines.push(`total_scans,${currentScans.length}`);
    lines.push(`previous_period_scans,${previousScans.length}`);
    for (const [key, value] of Object.entries(aggregate.byDevice)) {
      lines.push(`device:${csvCell(key)},${value}`);
    }
    for (const [key, value] of Object.entries(aggregate.byBrowser)) {
      lines.push(`browser:${csvCell(key)},${value}`);
    }
    for (const [key, value] of Object.entries(aggregate.byOs)) {
      lines.push(`os:${csvCell(key)},${value}`);
    }
    for (const [key, value] of Object.entries(aggregate.byCountry)) {
      lines.push(`country:${csvCell(key)},${value}`);
    }
    downloadText(
      `\uFEFF${lines.join('\n')}`,
      `${sanitizeFilename('qr-analytics')}-${range}.csv`,
      'text/csv;charset=utf-8',
    );
    toast({ title: t('common.download'), variant: 'success' });
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const hasAnyScans = scans.length > 0;
  const rangeLabel = t(RANGES.find((r) => r.key === range)?.labelKey ?? 'analytics.range.30d');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{t('analytics.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('analytics.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {codeFilter !== 'all' || range !== '30d' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRange('30d');
                setCodeFilter('all');
              }}
            >
              {t('common.reset')}
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={currentScans.length === 0 && series.length === 0}>
            <Download className="size-3.5" /> {t('analytics.exportCsv')}
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card className="flex flex-wrap items-center gap-3 p-3.5">
        <Tabs value={range} onValueChange={(value) => setRange(value as RangeKey)}>
          <TabsList>
            {RANGES.map((item) => (
              <TabsTrigger key={item.key} value={item.key}>
                {t(item.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ms-auto w-full sm:w-64">
          <Select value={codeFilter} onValueChange={setCodeFilter}>
            <SelectTrigger aria-label={t('analytics.selectCode')}>
              <SelectValue placeholder={t('analytics.selectCode')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('common.all')}</SelectItem>
              {dynamicCodes.map((code) => (
                <SelectItem key={code.id} value={code.id}>
                  {code.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {dynamicCodes.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={BarChart3}
            title={t('analytics.noData')}
            description={t('gen.dynamicHint')}
            action={
              <Button asChild>
                <Link href="/dashboard/generator">{t('dash.newCode')}</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {/* Stats */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('analytics.totalScans')}
              value={formatNumber(currentScans.length)}
              icon={MousePointerClick}
              accent="primary"
              hint={
                <span className="inline-flex items-center gap-1">
                  {trend === null ? (
                    t('common.today')
                  ) : (
                    <>
                      <TrendingUp className={cn('size-3', trend < 0 && 'rotate-180')} />
                      {trend > 0 ? '+' : ''}
                      {formatNumber(trend)}% {t('analytics.change')}
                    </>
                  )}
                </span>
              }
            />
            <StatCard
              label={t('analytics.dailyAvg')}
              value={formatNumber(Math.round(dailyAvg * 10) / 10)}
              icon={CalendarRange}
              accent="sky"
              hint={rangeLabel}
            />
            <StatCard
              label={t('analytics.peakDay')}
              value={formatNumber(peak.count)}
              icon={BarChart3}
              accent="violet"
              hint={peak.label}
            />
            <StatCard
              label={t('analytics.topCodes')}
              value={formatNumber(aggregate.topQrCodes.length)}
              icon={QrCode}
              accent="emerald"
              hint={`${formatNumber(dynamicCodes.length)} ${t('gen.mode.dynamic')}`}
            />
          </div>

          {scansLoading ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : (
            <>
              {/* Time series */}
              <Card className="p-5 sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">{t('analytics.overTime')}</h3>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{rangeLabel}</Badge>
                    <Badge variant="outline">
                      {t(`analytics.granularity.${granularity}` as MessageKey)}
                    </Badge>
                  </div>
                </div>
                {currentScans.length === 0 ? (
                  <EmptyState
                    className="border-0"
                    icon={BarChart3}
                    title={t('analytics.noData')}
                    description={hasAnyScans ? t('analytics.noDataHint') : t('dash.noScansHint')}
                  />
                ) : (
                  <div dir="ltr" className="relative">
                    {/* y-axis guides */}
                    <div className="absolute inset-0 flex flex-col justify-between pb-6 text-[10px] text-muted-foreground">
                      {[maxPoint, Math.round(maxPoint / 2), 0].map((v, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="w-8 text-end tabular-nums">{formatNumber(v)}</span>
                          <span className="h-px flex-1 bg-border/60" />
                        </div>
                      ))}
                    </div>
                    <div className="relative flex h-56 items-end gap-[3px] ps-10 pb-6 pt-2">
                      {series.map((point) => (
                        <div
                          key={point.date}
                          className="group relative flex h-full flex-1 flex-col items-center justify-end"
                          title={`${point.date}: ${point.count}`}
                        >
                          <div
                            className={cn(
                              'w-full max-w-[46px] rounded-t-md transition-all',
                              point.count > 0
                                ? 'bg-gradient-to-t from-brand-600 to-brand-400 group-hover:from-brand-700 group-hover:to-brand-300'
                                : 'bg-muted',
                            )}
                            style={{ height: `${point.count > 0 ? Math.max(4, (point.count / maxPoint) * 100) : 2}%` }}
                          />
                          <span className="pointer-events-none absolute -top-1 hidden -translate-y-full whitespace-nowrap rounded-md bg-popover px-2 py-1 text-[11px] font-semibold text-popover-foreground shadow-md group-hover:block">
                            {point.date}: {formatNumber(point.count)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between ps-10 text-[10px] text-muted-foreground">
                      <span>{series[0]?.date}</span>
                      <span>{series[Math.floor(series.length / 2)]?.date}</span>
                      <span>{series[series.length - 1]?.date}</span>
                    </div>
                  </div>
                )}
              </Card>

              {/* Top codes */}
              <Card className="overflow-hidden">
                <div className="border-b border-border/60 px-5 py-4">
                  <h3 className="text-sm font-bold">{t('analytics.topCodes')}</h3>
                </div>
                {aggregate.topQrCodes.length === 0 ? (
                  <p className="px-5 py-6 text-center text-sm text-muted-foreground">{t('analytics.noData')}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {aggregate.topQrCodes.slice(0, 8).map((item, index) => {
                      const code = codeById.get(item.qrId);
                      const pct = currentScans.length > 0 ? (item.count / currentScans.length) * 100 : 0;
                      return (
                        <li key={item.qrId} className="flex items-center gap-4 px-5 py-3.5">
                          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-3">
                              <Link
                                href={`/dashboard/codes/view/?id=${encodeURIComponent(item.qrId)}`}
                                className="truncate text-sm font-semibold hover:text-primary"
                              >
                                {code?.name ?? t('common.unknown')}
                              </Link>
                              <span className="shrink-0 text-sm font-bold tabular-nums">
                                {formatNumber(item.count)}
                                <span className="ms-1 text-xs font-normal text-muted-foreground">
                                  ({formatNumber(Math.round(pct))}%)
                                </span>
                              </span>
                            </div>
                            <Progress value={pct} className="mt-2 h-1.5" />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>

              {/* Advanced breakdowns */}
              {!advanced ? (
                <Card className="flex flex-col items-start gap-4 border-dashed p-6 sm:flex-row sm:items-center">
                  <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Lock className="size-5" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">{t('analytics.locked')}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{t('analytics.lockedHint')}</p>
                  </div>
                  <Button asChild>
                    <Link href="/dashboard/billing">{t('common.upgrade')}</Link>
                  </Button>
                </Card>
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  <Breakdown
                    title={t('analytics.byDevice')}
                    data={aggregate.byDevice}
                    total={aggregate.total}
                    emptyLabel={t('analytics.noData')}
                  />
                  <Breakdown
                    title={t('analytics.byOs')}
                    data={aggregate.byOs}
                    total={aggregate.total}
                    emptyLabel={t('analytics.noData')}
                  />
                  <Breakdown
                    title={t('analytics.byBrowser')}
                    data={aggregate.byBrowser}
                    total={aggregate.total}
                    emptyLabel={t('analytics.noData')}
                  />
                  <Breakdown
                    title={t('analytics.byCountry')}
                    data={aggregate.byCountry}
                    total={aggregate.total}
                    emptyLabel={t('analytics.noData')}
                  />
                </div>
              )}

              <Alert variant="info">
                <AlertDescription>{t('analytics.privacyNote')}</AlertDescription>
              </Alert>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Breakdown({
  title,
  data,
  total,
  emptyLabel,
}: {
  title: string;
  data: Record<string, number>;
  total: number;
  emptyLabel: string;
}) {
  const { t } = useI18n();
  const entries = Object.entries(data)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const known = new Set(['unknown']);
  return (
    <Card className="p-5">
      <h3 className="mb-4 text-sm font-bold">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="space-y-3.5">
          {entries.map(([key, value]) => {
            const pct = total > 0 ? (value / total) * 100 : 0;
            return (
              <li key={key}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className={cn('truncate', known.has(key) && 'text-muted-foreground')}>
                    {known.has(key) ? t('common.unknown') : key}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {value} <span className="font-normal text-muted-foreground">({Math.round(pct)}%)</span>
                  </span>
                </div>
                <Progress value={pct} className="h-1.5" />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
