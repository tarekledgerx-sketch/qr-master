'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CalendarClock,
  Copy,
  Eye,
  FileText,
  FileType2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Pause,
  Play,
  QrCode,
  Save,
  Share2,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  aggregateScans,
  buildScanSeries,
  evaluateDesign,
  normalizeDesign,
} from '@qrmaster/core';
import { validateDynamicDestination } from '@qrmaster/validation';
import type { MessageKey } from '@qrmaster/core';
import { downloadBlob, downloadText, sanitizeFilename, svgToPngBlob } from '@qrmaster/qr-engine/raster';
import { exportQrPdf } from '@qrmaster/qr-engine/pdf';
import type { PlanLimits, QrCodeRecord, QrDesign } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Progress,
  Skeleton,
  StatCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  useToast,
} from '@qrmaster/ui';
import { DesignPanel } from '@/components/design-panel';
import { QrPreview } from '@/components/qr-preview';
import { effectivePayload } from '@/components/qr-thumb';
import { shortLinkFor as shortLinkForCode } from '@/lib/config';
import { useDashboard } from '@/lib/dashboard-context';
import { deleteCodes, updateCode } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { shareQrFromSvg } from '@/lib/share';
import { useQueryParam } from '@/lib/use-query';

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function applyPlanToDesign(design: QrDesign, limits: PlanLimits): QrDesign {
  return normalizeDesign({
    ...design,
    logoDataUrl: limits.customLogo ? design.logoDataUrl : null,
    frame: limits.customFrames ? design.frame : 'none',
  });
}

export default function CodeDetailPage() {
  const { t, locale, formatNumber, formatDateTime, formatRelative } = useI18n();
  const { toast } = useToast();
  const router = useRouter();
  const id = useQueryParam('id');
  const { codes, scans, loading, refresh, planId, limits, folders } = useDashboard();

  const code = React.useMemo(() => codes.find((c) => c.id === id) ?? null, [codes, id]);

  const [tab, setTab] = React.useState('overview');
  const [design, setDesign] = React.useState<QrDesign | null>(null);
  const [destination, setDestination] = React.useState('');
  const [startsAt, setStartsAt] = React.useState('');
  const [expiresAt, setExpiresAt] = React.useState('');
  const [name, setName] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState<string | null>(null);
  const [destError, setDestError] = React.useState<string | null>(null);
  const [scheduleError, setScheduleError] = React.useState<string | null>(null);

  // Reset drafts whenever the selected record changes.
  React.useEffect(() => {
    if (!code) return;
    setDesign(normalizeDesign(code.design));
    setDestination(code.payload);
    setStartsAt(toLocalInput(code.startsAt));
    setExpiresAt(toLocalInput(code.expiresAt));
    setName(code.name);
    setDestError(null);
    setScheduleError(null);
  }, [code?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const codeScans = React.useMemo(
    () => (code ? scans.filter((s) => s.qrId === code.id) : []),
    [scans, code],
  );

  if (loading && !code) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Skeleton className="h-96 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!code) {
    return (
      <Card className="p-8">
        <EmptyState
          className="border-0"
          icon={QrCode}
          title={t('codes.detail.notFound')}
          description={t('codes.detail.notFoundHint')}
          action={
            <Button asChild>
              <Link href="/dashboard/codes">{t('codes.title')}</Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const payload = effectivePayload(code);
  const dirtyDesign = design ? JSON.stringify(design) !== JSON.stringify(normalizeDesign(code.design)) : false;
  const isDynamic = code.mode === 'dynamic';
  const shortLink = code.shortCode ? shortLinkForCode(code.shortCode) : '';
  const folder = folders.find((f) => f.id === code.folderId) ?? null;
  const evaluation = evaluateDesign(design ? normalizeDesign(design) : code.design);
  const pdfLocked = !limits.pdfExport;
  const advancedLocked = !limits.advancedAnalytics;

  const mutate = async (key: string, patch: Partial<QrCodeRecord>, successTitle?: string): Promise<boolean> => {
    setBusy(key);
    try {
      await updateCode(code.id, patch);
      await refresh();
      if (successTitle) toast({ title: successTitle, variant: 'success' });
      return true;
    } catch (error) {
      const errorKey = error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message) ? error.message : 'error.generic';
      toast({ title: t(errorKey as MessageKey), variant: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveDesign = async () => {
    if (!design) return;
    await mutate('design', { design: applyPlanToDesign(design, limits) }, t('codes.detail.saved'));
  };

  const saveDestination = async () => {
    if (!isDynamic) return;
    const check = validateDynamicDestination(destination);
    if (!check.ok) {
      setDestError(check.error);
      return;
    }
    setDestError(null);
    if (startsAt && expiresAt) {
      const s = new Date(startsAt).getTime();
      const e = new Date(expiresAt).getTime();
      if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) {
        setScheduleError('validation.dateOrder');
        return;
      }
    }
    setScheduleError(null);
    await mutate(
      'destination',
      {
        payload: check.value,
        startsAt: fromLocalInput(startsAt),
        expiresAt: fromLocalInput(expiresAt),
      },
      t('codes.detail.saved'),
    );
  };

  const saveName = async () => {
    const next = name.trim();
    if (!next || next === code.name) return;
    const ok = await mutate('name', { name: next }, t('common.updated'));
    if (!ok) setName(code.name);
  };

  const togglePause = async () => {
    if (!isDynamic) return;
    await mutate(
      'status',
      { status: code.status === 'active' ? 'paused' : 'active' },
      t('common.updated'),
    );
  };

  const toggleFavorite = async () => {
    await mutate('favorite', { favorite: !code.favorite });
  };

  const confirmDelete = async () => {
    setBusy('delete');
    try {
      await deleteCodes([code.id]);
      await refresh();
      toast({ title: t('common.deleted'), variant: 'success' });
      router.replace('/dashboard/codes');
    } catch (error) {
      const errorKey = error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message) ? error.message : 'error.generic';
      toast({ title: t(errorKey as MessageKey), variant: 'error' });
    } finally {
      setBusy(null);
      setDeleteOpen(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: t('common.copied'), variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    }
  };

  const doExport = async (kind: 'png' | 'svg' | 'pdf') => {
    if (kind === 'pdf' && pdfLocked) {
      toast({ title: t('gen.export.planLocked'), description: t('billing.plan.proDesc'), variant: 'warning' });
      return;
    }
    setExporting(kind);
    try {
      const { renderQrSvg } = await import('@qrmaster/qr-engine');
      const base = sanitizeFilename(code.name || 'qr-code');
      const savedDesign = applyPlanToDesign(design ?? code.design, limits);
      const rendered = renderQrSvg(payload, savedDesign);
      if (kind === 'png') {
        const blob = await svgToPngBlob(rendered.svg, rendered.width, rendered.height);
        downloadBlob(blob, `${base}.png`);
      } else if (kind === 'svg') {
        downloadText(rendered.svg, `${base}.svg`, 'image/svg+xml;charset=utf-8');
      } else {
        const blob = await exportQrPdf(rendered, {
          title: code.name,
          caption: isDynamic ? code.payload : payload.slice(0, 90),
          locale,
        });
        downloadBlob(blob, `${base}.pdf`);
      }
      toast({ title: t('common.download'), description: `${base}.${kind}`, variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    } finally {
      setExporting(null);
    }
  };

  const doShare = async () => {
    setExporting('share');
    try {
      const { renderQrSvg } = await import('@qrmaster/qr-engine');
      const base = sanitizeFilename(code.name || 'qr-code');
      const savedDesign = applyPlanToDesign(design ?? code.design, limits);
      const rendered = renderQrSvg(payload, savedDesign);
      const outcome = await shareQrFromSvg(rendered.svg, rendered.width, rendered.height, {
        filename: `${base}.png`,
        title: code.name || t('app.name'),
        ...(isDynamic && shortLink ? { text: shortLink } : {}),
      });
      if (outcome === 'shared') {
        toast({ title: t('share.qr.shared'), variant: 'success' });
      } else if (outcome === 'downloaded') {
        toast({
          title: t('share.qr.fallbackTitle'),
          description: t('share.qr.fallbackHint'),
          variant: 'default',
        });
      }
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    } finally {
      setExporting(null);
    }
  };

  const now = new Date();
  const weekScans = codeScans.filter((s) => now.getTime() - new Date(s.scannedAt).getTime() <= 7 * 86400000).length;
  const series = buildScanSeries(codeScans, new Date(now.getTime() - 13 * 86400000), now);
  const maxPoint = Math.max(1, ...series.map((p) => p.count));
  const aggregate = aggregateScans(codeScans);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/dashboard/codes"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" /> {t('codes.title')}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-2xl font-extrabold tracking-tight">{code.name}</h2>
            <Badge variant={isDynamic ? 'default' : 'secondary'}>
              {t(isDynamic ? 'gen.mode.dynamic' : 'gen.mode.static')}
            </Badge>
            {code.archived ? (
              <Badge variant="secondary">{t('common.archived')}</Badge>
            ) : code.status === 'paused' ? (
              <Badge variant="warning">{t('codes.pausedBadge')}</Badge>
            ) : code.status === 'disabled' ? (
              <Badge variant="destructive">{t('scan.unsafe')}</Badge>
            ) : (
              <Badge variant="success">{t('common.active')}</Badge>
            )}
            {folder ? <Badge variant="outline">{folder.name}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(`type.${code.type}` as MessageKey)} · {t('codes.created')} {formatDateTime(code.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => void toggleFavorite()} aria-label={t(code.favorite ? 'common.unfavorite' : 'common.favorite')}>
            <Star className={cn('size-4', code.favorite && 'fill-amber-400 text-amber-500')} />
          </Button>
          {isDynamic ? (
            <Button variant="outline" onClick={() => void togglePause()} disabled={busy !== null}>
              {busy === 'status' ? <Loader2 className="size-4 animate-spin" /> : code.status === 'active' ? <Pause className="size-4" /> : <Play className="size-4" />}
              {t(code.status === 'active' ? 'codes.detail.pause' : 'codes.detail.resume')}
            </Button>
          ) : null}
          <Button variant="outline" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="size-4" /> {t('common.delete')}
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: live preview */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Eye className="size-4 text-primary" /> {t('common.preview')}
              </h3>
              <Badge variant="outline">{design?.size ?? code.design.size}px</Badge>
            </div>
            <div className="bg-[repeating-conic-gradient(hsl(var(--muted))_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] p-5">
              <QrPreview payload={payload} design={design ?? code.design} />
            </div>
            <div className="space-y-3 px-5 pb-5">
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wide text-muted-foreground">
                    {t('gen.preview.scannability')}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {t('gen.preview.contrast')}: {evaluation.contrast}:1
                  </span>
                </div>
                <Progress
                  value={Math.min(100, Math.round((evaluation.contrast / 21) * 100))}
                  className="mt-2 h-1.5"
                  indicatorClassName={evaluation.ok ? 'bg-emerald-500' : 'bg-destructive'}
                />
                {evaluation.issues.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {evaluation.issues.slice(0, 3).map((issue) => (
                      <li key={issue.code} className={cn('flex items-start gap-1.5 text-[11px]', issue.severity === 'error' ? 'text-destructive' : 'text-amber-600 dark:text-amber-400')}>
                        <AlertCircle className="mt-0.5 size-3 shrink-0" />
                        {t(issue.messageKey as MessageKey)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-400">{t('design.ok')}</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" size="sm" onClick={() => void doExport('png')} disabled={exporting !== null}>
                  {exporting === 'png' ? <Loader2 className="size-3.5 animate-spin" /> : <ImageIcon className="size-3.5" />} PNG
                </Button>
                <Button variant="outline" size="sm" onClick={() => void doExport('svg')} disabled={exporting !== null}>
                  {exporting === 'svg' ? <Loader2 className="size-3.5 animate-spin" /> : <FileType2 className="size-3.5" />} SVG
                </Button>
                <Button variant="outline" size="sm" onClick={() => void doExport('pdf')} disabled={exporting !== null}>
                  {exporting === 'pdf' ? <Loader2 className="size-3.5 animate-spin" /> : pdfLocked ? <Lock className="size-3.5 text-amber-500" /> : <FileText className="size-3.5" />} PDF
                </Button>
              </div>
              <Button variant="default" size="sm" className="w-full" onClick={() => void doShare()} disabled={exporting !== null}>
                {exporting === 'share' ? <Loader2 className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />} {t('gen.export.share')}
              </Button>
              {pdfLocked ? (
                <p className="text-[11px] text-muted-foreground">
                  {t('gen.export.planLocked')} ·{' '}
                  <Link href="/dashboard/billing" className="font-semibold text-primary hover:underline">
                    {t('common.upgrade')}
                  </Link>
                </p>
              ) : null}
            </div>
          </Card>

          {isDynamic ? (
            <Card className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  <Link2 className="size-4 text-primary" /> {t('gen.shortLink')}
                </h3>
                <Button size="sm" variant="ghost" onClick={() => void copy(shortLink)}>
                  <Copy className="size-3.5" /> {t('common.copy')}
                </Button>
              </div>
              <p dir="ltr" className="break-all rounded-lg bg-muted/50 p-2.5 font-mono text-[11px] text-muted-foreground">
                {shortLink}
              </p>
              <p className="text-[11px] text-muted-foreground">{t('codes.detail.statusHint')}</p>
            </Card>
          ) : null}
        </div>

        {/* Right: tabs */}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
            <TabsTrigger value="overview">{t('codes.detail.overview')}</TabsTrigger>
            {isDynamic ? <TabsTrigger value="destination">{t('codes.detail.destination')}</TabsTrigger> : null}
            <TabsTrigger value="design">{t('codes.detail.design')}</TabsTrigger>
            <TabsTrigger value="activity">{t('codes.detail.activity')}</TabsTrigger>
          </TabsList>

          {/* Overview */}
          <TabsContent value="overview" className="space-y-5">
            <Card className="p-5 sm:p-6">
              <h3 className="mb-4 text-sm font-bold">{t('codes.detail.overview')}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('gen.name')} htmlFor="detail-name">
                  <div className="flex gap-2">
                    <Input
                      id="detail-name"
                      value={name}
                      maxLength={80}
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void saveName();
                        }
                      }}
                    />
                    <Button
                      variant="outline"
                      onClick={() => void saveName()}
                      disabled={busy !== null || name.trim() === '' || name.trim() === code.name}
                    >
                      {busy === 'name' ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      {t('common.save')}
                    </Button>
                  </div>
                </Field>
                <Field label={t('gen.destination')} htmlFor="detail-dest-readonly">
                  <Input id="detail-dest-readonly" readOnly dir="ltr" value={isDynamic ? code.payload : payload} className="font-mono text-xs" />
                </Field>
              </div>

              <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-border/60 pt-5 text-sm sm:grid-cols-2">
                <Meta label={t('codes.detail.overview')} value={t(`type.${code.type}` as MessageKey)} />
                <Meta label={t('codes.created')} value={formatDateTime(code.createdAt)} />
                <Meta label={t('common.updated')} value={formatDateTime(code.updatedAt)} />
                {isDynamic ? <Meta label={t('gen.startsAt')} value={code.startsAt ? formatDateTime(code.startsAt) : t('common.never')} /> : null}
                {isDynamic ? <Meta label={t('gen.expiresAt')} value={code.expiresAt ? formatDateTime(code.expiresAt) : t('common.never')} /> : null}
                <Meta label={t('common.status')} value={t(code.status === 'active' ? 'common.active' : code.status === 'paused' ? 'common.paused' : 'codes.pausedBadge')} />
                <Meta label={t('codes.scans')} value={formatNumber(codeScans.length)} />
              </dl>

              {!isDynamic ? (
                <Alert variant="info" className="mt-5">
                  <AlertDescription>{t('gen.staticHint')}</AlertDescription>
                </Alert>
              ) : null}

              <div className="mt-5 flex flex-wrap gap-2 border-t border-border/60 pt-5">
                <Button variant="outline" onClick={() => void copy(shortLink || payload)}>
                  <Copy className="size-4" /> {t('common.copyLink')}
                </Button>
                <Button variant="outline" asChild>
                  <Link href={`/dashboard/generator`}>{t('dash.newCode')}</Link>
                </Button>
              </div>
            </Card>

            {isDynamic ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label={t('dash.totalScans')} value={formatNumber(codeScans.length)} icon={BarChart3} accent="sky" />
                <StatCard label={t('dash.scans7d')} value={formatNumber(weekScans)} icon={TrendingUp} accent="emerald" />
                <StatCard
                  label={t('common.status')}
                  value={
                    <span className="text-lg">
                      {code.status === 'active' ? t('common.active') : code.status === 'paused' ? t('common.paused') : t('scan.unsafe')}
                    </span>
                  }
                  icon={Activity}
                  accent="violet"
                />
              </div>
            ) : null}
          </TabsContent>

          {/* Destination (dynamic only) */}
          {isDynamic ? (
            <TabsContent value="destination" className="space-y-5">
              <Card className="p-5 sm:p-6">
                <h3 className="mb-1 text-base font-bold">{t('codes.detail.destination')}</h3>
                <p className="mb-5 text-sm text-muted-foreground">{t('gen.destinationHint')}</p>

                {destError ? (
                  <Alert variant="destructive" className="mb-4">
                    <AlertDescription>{t(destError as MessageKey)}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="space-y-5">
                  <Field
                    label={t('gen.destination')}
                    htmlFor="detail-destination"
                    hint={t('gen.unsafeDestinationHint')}
                    error={destError ? t(destError as MessageKey) : null}
                  >
                    <Input
                      id="detail-destination"
                      type="url"
                      dir="ltr"
                      inputMode="url"
                      placeholder="https://example.com/landing"
                      value={destination}
                      aria-invalid={Boolean(destError)}
                      onChange={(e) => setDestination(e.target.value)}
                    />
                  </Field>

                  <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                      <CalendarClock className="size-4 text-primary" /> {t('gen.schedule')}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t('gen.startsAt')} htmlFor="detail-starts" optional={t('common.optional')}>
                        <Input id="detail-starts" type="datetime-local" dir="ltr" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                      </Field>
                      <Field
                        label={t('gen.expiresAt')}
                        htmlFor="detail-expires"
                        optional={t('common.optional')}
                        error={scheduleError ? t(scheduleError as MessageKey) : null}
                      >
                        <Input
                          id="detail-expires"
                          type="datetime-local"
                          dir="ltr"
                          value={expiresAt}
                          min={startsAt || undefined}
                          onChange={(e) => setExpiresAt(e.target.value)}
                        />
                      </Field>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{t('gen.scheduleHint')}</p>
                  </div>

                  <Button
                    onClick={() => void saveDestination()}
                    disabled={busy !== null}
                    className="w-full sm:w-auto"
                  >
                    {busy === 'destination' ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    {t('common.save')}
                  </Button>
                </div>
              </Card>
            </TabsContent>
          ) : null}

          {/* Design */}
          <TabsContent value="design" className="space-y-5">
            {design ? (
              <>
                <DesignPanel design={design} planId={planId} planLimits={limits} onChange={(patch) => setDesign((prev) => (prev ? { ...prev, ...patch } : prev))} />
                <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-lg backdrop-blur">
                  <p className="text-xs text-muted-foreground">
                    {dirtyDesign ? t('gen.preview.updating') : t('common.saved')}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setDesign(normalizeDesign(code.design))}
                      disabled={!dirtyDesign || busy !== null}
                    >
                      {t('common.reset')}
                    </Button>
                    <Button onClick={() => void saveDesign()} disabled={!dirtyDesign || busy !== null}>
                      {busy === 'design' ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      {t('common.save')}
                    </Button>
                  </div>
                </div>
              </>
            ) : null}
          </TabsContent>

          {/* Activity */}
          <TabsContent value="activity" className="space-y-5">
            {!isDynamic ? (
              <Card className="p-5 sm:p-6">
                <EmptyState
                  className="border-0"
                  icon={Activity}
                  title={t('dash.noScans')}
                  description={t('gen.dynamicHint')}
                  action={
                    <Button asChild>
                      <Link href="/dashboard/generator">{t('gen.mode.dynamic')}</Link>
                    </Button>
                  }
                />
              </Card>
            ) : (
              <>
                <Card className="p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">{t('analytics.overTime')}</h3>
                    <Badge variant="secondary">{t('analytics.range.7d')} · 14d</Badge>
                  </div>
                  {codeScans.length === 0 ? (
                    <EmptyState className="border-0" icon={BarChart3} title={t('analytics.noData')} description={t('analytics.noDataHint')} />
                  ) : (
                    <div className="flex h-36 items-end gap-1.5">
                      {series.map((point) => (
                        <div key={point.date} className="flex flex-1 flex-col items-center justify-end" title={`${point.date}: ${point.count}`}>
                          <div
                            className={cn('w-full rounded-t-md transition-all', point.count > 0 ? 'bg-primary/80' : 'bg-muted')}
                            style={{ height: `${Math.max(6, (point.count / maxPoint) * 100)}%` }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {advancedLocked ? (
                  <Card className="flex flex-col items-start gap-3 border-dashed p-6 sm:flex-row sm:items-center">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Lock className="size-5" />
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold">{t('analytics.locked')}</p>
                      <p className="text-sm text-muted-foreground">{t('analytics.lockedHint')}</p>
                    </div>
                    <Button asChild>
                      <Link href="/dashboard/billing">{t('common.upgrade')}</Link>
                    </Button>
                  </Card>
                ) : (
                  <div className="grid gap-6 md:grid-cols-3">
                    <BreakdownCard title={t('analytics.byDevice')} data={aggregate.byDevice} total={aggregate.total} />
                    <BreakdownCard title={t('analytics.byBrowser')} data={aggregate.byBrowser} total={aggregate.total} />
                    <BreakdownCard title={t('analytics.byCountry')} data={aggregate.byCountry} total={aggregate.total} />
                  </div>
                )}

                <Card className="overflow-hidden">
                  <div className="border-b border-border/60 px-5 py-4">
                    <h3 className="text-sm font-bold">{t('dash.recentScans')}</h3>
                  </div>
                  {codeScans.length === 0 ? (
                    <p className="p-6 text-center text-sm text-muted-foreground">{t('dash.noScans')}</p>
                  ) : (
                    <ul className="divide-y divide-border/60">
                      {codeScans.slice(0, 25).map((scan) => (
                        <li key={scan.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                          <span className="min-w-[7rem] font-medium">{formatRelative(scan.scannedAt)}</span>
                          <span className="text-xs text-muted-foreground">
                            {[scan.device, scan.browser, scan.os, scan.country].filter((v) => v && v !== 'unknown').join(' · ') || t('common.unknown')}
                          </span>
                          <span className="ms-auto text-xs text-muted-foreground">{formatDateTime(scan.scannedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="border-t border-border/60 bg-muted/30 px-5 py-3 text-[11px] text-muted-foreground">
                    {t('analytics.privacyNote')}
                  </div>
                </Card>
              </>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('codes.deleteConfirm')}
        description={t('codes.deleteConfirmHint')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={busy === 'delete'}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function BreakdownCard({
  title,
  data,
  total,
}: {
  title: string;
  data: Record<string, number>;
  total: number;
}) {
  const { t } = useI18n();
  const entries = Object.entries(data)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  return (
    <Card className="p-5">
      <h3 className="mb-4 text-sm font-bold">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('analytics.noData')}</p>
      ) : (
        <ul className="space-y-3">
          {entries.map(([key, value]) => (
            <li key={key}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="capitalize text-muted-foreground">{key === 'unknown' ? t('common.unknown') : key}</span>
                <span className="font-semibold tabular-nums">{value}</span>
              </div>
              <Progress value={total > 0 ? (value / total) * 100 : 0} className="h-1.5" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
