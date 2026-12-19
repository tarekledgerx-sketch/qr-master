'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  FolderOpen,
  Plus,
  QrCode,
  ScanLine,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { buildScanSeries } from '@qrmaster/core';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  StatCard,
  cn,
} from '@qrmaster/ui';
import { useDashboard } from '@/lib/dashboard-context';
import { useI18n } from '@/lib/i18n';

export default function DashboardOverviewPage() {
  const { t, formatNumber, formatRelative } = useI18n();
  const { user, codes, scans, loading, scansLoading, planId, limits } = useDashboard();

  const active = React.useMemo(() => codes.filter((c) => !c.archived), [codes]);
  const dynamicCodes = React.useMemo(() => active.filter((c) => c.mode === 'dynamic'), [active]);
  const activeDynamic = dynamicCodes.filter((c) => c.status === 'active').length;

  const now = React.useMemo(() => new Date(), []);
  const weekAgo = React.useMemo(() => new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), [now]);
  const scans7d = React.useMemo(
    () => scans.filter((s) => new Date(s.scannedAt).getTime() >= weekAgo.getTime()).length,
    [scans, weekAgo],
  );

  const series = React.useMemo(() => buildScanSeries(scans, weekAgo, now), [scans, weekAgo, now]);
  const maxPoint = Math.max(1, ...series.map((p) => p.count));

  const perCode = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const scan of scans) map.set(scan.qrId, (map.get(scan.qrId) ?? 0) + 1);
    return map;
  }, [scans]);

  const topCodes = React.useMemo(
    () =>
      [...dynamicCodes]
        .filter((c) => (perCode.get(c.id) ?? 0) > 0)
        .sort((a, b) => (perCode.get(b.id) ?? 0) - (perCode.get(a.id) ?? 0))
        .slice(0, 5),
    [dynamicCodes, perCode],
  );

  const recentScans = React.useMemo(() => scans.slice(0, 6), [scans]);
  const codeById = React.useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  const firstName = (user.fullName || user.email).split(/[\s@]/)[0] ?? '';

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-indigo-600 to-violet-600 p-6 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-white/75">{t('dash.welcome')}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{firstName}</h2>
            <p className="mt-1 text-sm text-white/75">{t('app.tagline')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="bg-white text-brand-700 hover:bg-white/90" asChild>
              <Link href="/dashboard/generator">
                <Plus className="size-4" /> {t('dash.newCode')}
              </Link>
            </Button>
            <Button variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" asChild>
              <Link href="/dashboard/scanner">
                <ScanLine className="size-4" /> {t('nav.scanner')}
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('dash.totalCodes')}
          value={formatNumber(active.length)}
          icon={QrCode}
          accent="primary"
          hint={`${active.filter((c) => c.mode === 'static').length} ${t('gen.mode.static')} · ${dynamicCodes.length} ${t('gen.mode.dynamic')}`}
        />
        <StatCard
          label={t('dash.activeDynamic')}
          value={formatNumber(activeDynamic)}
          icon={Zap}
          accent="violet"
          hint={t(`plan.${planId}` as never)}
        />
        <StatCard
          label={t('dash.scans7d')}
          value={formatNumber(scans7d)}
          icon={TrendingUp}
          accent="emerald"
          hint={t('dash.noScansHint').split('.')[0]}
        />
        <StatCard
          label={t('dash.totalScans')}
          value={formatNumber(scans.length)}
          icon={BarChart3}
          accent="sky"
          hint={`${formatNumber(limits.maxScansPerMonth)} ${t('common.perMonth')}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* Recent codes */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
            <h3 className="text-sm font-bold">{t('dash.recent')}</h3>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/codes">
                {t('dash.viewAll')} <ArrowRight className="size-3.5 rtl:rotate-180" />
              </Link>
            </Button>
          </div>

          {active.length === 0 ? (
            <EmptyState
              className="m-5 border-0"
              icon={QrCode}
              title={t('dash.empty')}
              description={t('dash.emptyHint')}
              action={
                <Button asChild>
                  <Link href="/dashboard/generator">
                    <Plus className="size-4" /> {t('dash.newCode')}
                  </Link>
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {[...active]
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 6)
                .map((code) => (
                  <li key={code.id}>
                    <Link
                      href={`/dashboard/codes/view/?id=${encodeURIComponent(code.id)}`}
                      className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-muted/50"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <QrCode className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{code.name}</span>
                          {code.favorite ? <span className="text-amber-500">★</span> : null}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground" dir="auto">
                          {t(`type.${code.type}` as never)} · {code.mode === 'dynamic' ? t('gen.mode.dynamic') : t('gen.mode.static')}
                        </span>
                      </span>
                      <span className="hidden text-end text-xs text-muted-foreground sm:block">
                        <span className="block tabular-nums">
                          {formatNumber(perCode.get(code.id) ?? 0)} {t('codes.scans')}
                        </span>
                        <span className="block">{formatRelative(code.createdAt)}</span>
                      </span>
                      <StatusDot status={code.status} archived={code.archived} />
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </Card>

        {/* Quick actions + weekly activity */}
        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold">{t('dash.scans7d')}</h3>
            {scansLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <>
                <div className="flex h-24 items-end gap-1.5">
                  {series.map((point) => (
                    <div key={point.date} className="group relative flex flex-1 flex-col items-center justify-end">
                      <div
                        className={cn(
                          'w-full rounded-t-md transition-all',
                          point.count > 0 ? 'bg-primary/80 group-hover:bg-primary' : 'bg-muted',
                        )}
                        style={{ height: `${Math.max(6, (point.count / maxPoint) * 100)}%` }}
                        title={`${point.date}: ${point.count}`}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
                  <span>{series[0]?.date.slice(5)}</span>
                  <span>{series[series.length - 1]?.date.slice(5)}</span>
                </div>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">{t('dash.quickActions')}</h3>
            <div className="grid gap-2">
              <QuickAction href="/dashboard/generator" icon={Plus} label={t('dash.newCode')} />
              <QuickAction href="/dashboard/analytics" icon={BarChart3} label={t('nav.analytics')} />
              <QuickAction href="/dashboard/folders" icon={FolderOpen} label={t('folders.new')} />
              <QuickAction href="/dashboard/billing" icon={Zap} label={t('common.upgrade')} />
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top codes */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
            <h3 className="text-sm font-bold">{t('dash.topCodes')}</h3>
            <Badge variant="secondary">
              <TrendingUp className="size-3" /> {t('analytics.totalScans')}
            </Badge>
          </div>
          {topCodes.length === 0 ? (
            <EmptyState
              className="m-5 border-0"
              icon={BarChart3}
              title={t('dash.noScans')}
              description={t('dash.noScansHint')}
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {topCodes.map((code, index) => (
                <li key={code.id}>
                  <Link
                    href={`/dashboard/codes/view/?id=${encodeURIComponent(code.id)}`}
                    className="flex items-center gap-3 px-5 py-3 transition hover:bg-muted/50"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{code.name}</span>
                    <span className="text-sm font-bold tabular-nums">
                      {formatNumber(perCode.get(code.id) ?? 0)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent scans */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
            <h3 className="text-sm font-bold">{t('dash.recentScans')}</h3>
            <Badge variant="secondary">
              <Activity className="size-3" /> {t('dash.scanHistory')}
            </Badge>
          </div>
          {recentScans.length === 0 ? (
            <EmptyState
              className="m-5 border-0"
              icon={Activity}
              title={t('dash.noScans')}
              description={t('dash.noScansHint')}
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {recentScans.map((scan) => {
                const code = codeById.get(scan.qrId);
                return (
                  <li key={scan.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <ScanLine className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{code?.name ?? t('common.unknown')}</span>
                      <span className="block text-xs text-muted-foreground">
                        {[scan.device, scan.browser, scan.country].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(scan.scannedAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function QuickAction({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border border-border/70 px-3.5 py-2.5 text-sm font-medium transition hover:border-primary/40 hover:bg-primary/5"
    >
      <Icon className="size-4 text-primary" />
      <span className="flex-1">{label}</span>
      <ArrowRight className="size-3.5 text-muted-foreground rtl:rotate-180" />
    </Link>
  );
}

function StatusDot({ status, archived }: { status: string; archived: boolean }) {
  const color = archived ? 'bg-slate-400' : status === 'active' ? 'bg-emerald-500' : status === 'paused' ? 'bg-amber-500' : 'bg-red-500';
  return <span className={cn('size-2 shrink-0 rounded-full', color)} />;
}
