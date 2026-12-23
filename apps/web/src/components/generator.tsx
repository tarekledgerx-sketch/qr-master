'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Contact,
  CreditCard,
  FileText,
  FileType2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Save,
  Share2,
  ShoppingBag,
  Sparkles,
  Type as TypeIcon,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_DESIGN,
  PLAN_LIMITS,
  buildQrPayload,
  checkQrQuota,
  evaluateDesign,
  generateShortCode,
  normalizeDesign,
} from '@qrmaster/core';
import {
  flattenIssues,
  validateDynamicDestination,
  validateQrContent,
} from '@qrmaster/validation';
import { downloadBlob, downloadText, sanitizeFilename, svgToPngBlob } from '@qrmaster/qr-engine/raster';
import { exportQrPdf } from '@qrmaster/qr-engine/pdf';
import { shareQrFromSvg } from '@/lib/share';
import type { MessageKey } from '@qrmaster/core';
import { QR_CONTENT_TYPES } from '@qrmaster/types';
import type { PlanId, PlanLimits, QrCodeRecord, QrContentType, QrDesign, QrMode } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Progress,
  Switch,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured, shortLinkFor as shortLinkForCode } from '@/lib/config';
import { fetchCodes, fetchSubscription, insertCode } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { ContentForm, buildContentCandidate, defaultContentValues, type ContentValues } from './content-form';
import { DesignPanel } from './design-panel';
import { QrPreview, useQrRender } from './qr-preview';

const TYPE_ICONS: Record<QrContentType, React.ComponentType<{ className?: string }>> = {
  url: Link2,
  text: TypeIcon,
  wifi: Wifi,
  vcard: Contact,
  phone: Phone,
  email: Mail,
  sms: MessageSquareText,
  whatsapp: MessageCircle,
  location: MapPin,
  social: Share2,
  event: CalendarDays,
  file: FileText,
  product: ShoppingBag,
  payment: CreditCard,
};

function toIsoOrNull(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Strips paid-only styling when the plan does not include it. */
function applyPlanToDesign(design: QrDesign, limits: PlanLimits): QrDesign {
  return normalizeDesign({
    ...design,
    logoDataUrl: limits.customLogo ? design.logoDataUrl : null,
    frame: limits.customFrames ? design.frame : 'none',
  });
}

export interface GeneratorProps {
  initialType?: QrContentType;
  initialMode?: QrMode;
  /** Called after a code is saved so dashboards can refresh their data. */
  onSaved?: (record: QrCodeRecord) => void;
  /** Existing plan when rendered inside the dashboard. */
  planId?: PlanId;
  /** Live plan limits loaded from the database (falls back to bundled defaults). */
  limits?: PlanLimits;
}

export function Generator({ initialType, initialMode, onSaved, planId: planIdProp, limits: limitsProp }: GeneratorProps) {
  const { t, locale } = useI18n();
  const { user, mode: backendMode } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const startType: QrContentType =
    initialType && QR_CONTENT_TYPES.includes(initialType) ? initialType : 'url';

  const [type, setType] = React.useState<QrContentType>(startType);
  const [formMode, setFormMode] = React.useState<QrMode>(initialMode === 'dynamic' ? 'dynamic' : 'static');
  const [values, setValues] = React.useState<ContentValues>(() => defaultContentValues(startType));
  const [touched, setTouched] = React.useState(false);
  const [name, setName] = React.useState('');
  const [destination, setDestination] = React.useState('');
  const [startsAt, setStartsAt] = React.useState('');
  const [expiresAt, setExpiresAt] = React.useState('');
  const [design, setDesign] = React.useState<QrDesign>({
    ...DEFAULT_DESIGN,
    dotStyle: 'rounded',
    cornerStyle: 'rounded',
    eyeStyle: 'rounded',
  });
  const [shortCode, setShortCode] = React.useState('PREVIEW');
  const [planId, setPlanId] = React.useState<PlanId>(planIdProp ?? 'free');
  const [saving, setSaving] = React.useState(false);
  const [exporting, setExporting] = React.useState<'png' | 'svg' | 'pdf' | 'share' | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [lastSaved, setLastSaved] = React.useState<QrCodeRecord | null>(null);

  React.useEffect(() => {
    if (planIdProp) setPlanId(planIdProp);
  }, [planIdProp]);

  // Generate an unpredictable per-session short code for dynamic previews.
  React.useEffect(() => {
    try {
      setShortCode(generateShortCode(8));
    } catch {
      setShortCode(`Q${Date.now().toString(36).toUpperCase()}`);
    }
  }, []);

  // Resolve the effective plan for anonymous / public usage.
  React.useEffect(() => {
    if (planIdProp || !user) return;
    let active = true;
    void fetchSubscription(user.id)
      .then((sub) => {
        if (active) setPlanId(sub.planId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, planIdProp]);

  const dynamicShortLink = React.useMemo(() => shortLinkForCode(shortCode), [shortCode]);

  /* ------------------------------ validation ------------------------------ */

  const candidate = React.useMemo(() => buildContentCandidate(type, values), [type, values]);
  const validation = React.useMemo(() => validateQrContent(candidate), [candidate]);
  const fieldErrors = React.useMemo<Record<string, string>>(() => {
    if (validation.success) return {};
    return flattenIssues(validation.error);
  }, [validation]);

  const staticPayload = React.useMemo(() => {
    if (!validation.success) return null;
    try {
      return buildQrPayload(validation.data);
    } catch {
      return null;
    }
  }, [validation]);

  const destinationCheck = React.useMemo(() => validateDynamicDestination(destination), [destination]);
  const scheduleError = React.useMemo(() => {
    if (!startsAt || !expiresAt) return null;
    const s = new Date(startsAt).getTime();
    const e = new Date(expiresAt).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e)) return 'validation.required';
    return e > s ? null : 'validation.dateOrder';
  }, [startsAt, expiresAt]);

  const isDynamic = formMode === 'dynamic';
  const dynamicUnsupported = isDynamic && (!isSupabaseConfigured || backendMode === 'local');

  const previewPayload = isDynamic
    ? (destinationCheck.ok ? dynamicShortLink : '')
    : (staticPayload ?? '');

  const renderedState = useQrRender(previewPayload, design);
  const rendered = renderedState.rendered;

  const evaluation = React.useMemo(() => evaluateDesign(normalizeDesign(design)), [design]);
  const limits = limitsProp ?? PLAN_LIMITS[planId] ?? PLAN_LIMITS.free;
  const pdfLocked = !limits.pdfExport;

  /* -------------------------------- actions ------------------------------- */

  const onValuesChange = (patch: ContentValues) => setValues((prev) => ({ ...prev, ...patch }));

  const onDesignChange = (patch: Partial<QrDesign>) => setDesign((prev) => ({ ...prev, ...patch }));

  const selectType = (next: QrContentType) => {
    if (next === type) return;
    setType(next);
    setValues(defaultContentValues(next));
    setTouched(false);
  };

  const ensureValid = (): boolean => {
    setTouched(true);
    if (!validation.success) {
      toast({ title: t('gen.preview.error'), description: t('common.requiredField'), variant: 'error' });
      return false;
    }
    if (isDynamic) {
      if (!destinationCheck.ok) {
        toast({ title: t('gen.unsafeDestination'), description: t('gen.unsafeDestinationHint'), variant: 'error' });
        return false;
      }
      if (scheduleError) {
        toast({ title: t(scheduleError as MessageKey), variant: 'error' });
        return false;
      }
    }
    return true;
  };

  const doExport = async (kind: 'png' | 'svg' | 'pdf') => {
    if (!ensureValid() || !rendered) return;
    if (kind === 'pdf' && pdfLocked) {
      toast({
        title: t('gen.export.planLocked'),
        description: t('billing.plan.proDesc'),
        variant: 'warning',
      });
      return;
    }
    setExporting(kind);
    try {
      const base = sanitizeFilename(name || (isDynamic ? 'dynamic-qr' : `${type}-qr`));
      if (kind === 'png') {
        const blob = await svgToPngBlob(rendered.svg, rendered.width, rendered.height);
        downloadBlob(blob, `${base}.png`);
      } else if (kind === 'svg') {
        downloadText(rendered.svg, `${base}.svg`, 'image/svg+xml;charset=utf-8');
      } else {
        const blob = await exportQrPdf(rendered, {
          title: name || t('app.name'),
          caption: isDynamic ? destination : (staticPayload ?? '').slice(0, 90),
          locale,
        });
        downloadBlob(blob, `${base}.pdf`);
      }
      toast({ title: t('common.download'), description: `${base}.${kind}`, variant: 'success' });
    } catch (error) {
      const key = error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message) ? error.message : 'error.generic';
      toast({ title: t(key as MessageKey), variant: 'error' });
    } finally {
      setExporting(null);
    }
  };

  const doShare = async () => {
    if (!ensureValid() || !rendered) return;
    setExporting('share');
    try {
      const base = sanitizeFilename(name || (isDynamic ? 'dynamic-qr' : `${type}-qr`));
      const outcome = await shareQrFromSvg(rendered.svg, rendered.width, rendered.height, {
        filename: `${base}.png`,
        title: name.trim() || t('app.name'),
        ...(isDynamic && dynamicShortLink ? { text: dynamicShortLink } : {}),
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

  const onSave = async () => {
    setSaveError(null);
    if (!user) {
      toast({ title: t('auth.protected'), variant: 'warning' });
      router.push(`/login?next=${encodeURIComponent('/dashboard/generator')}`);
      return;
    }
    if (!ensureValid()) return;
    if (isDynamic) {
      if (!isSupabaseConfigured) {
        setSaveError('error.backendNotConfigured');
        return;
      }
      if (!destinationCheck.ok) return;
    }

    const codeName = name.trim() || t(`type.${type}` as MessageKey);

    setSaving(true);
    try {
      // Enforce plan quotas client-side for clear feedback (server triggers re-check).
      const [existingCodes, subscription] = await Promise.all([
        fetchCodes(user.id),
        fetchSubscription(user.id),
      ]);
      const active = existingCodes.filter((c) => !c.archived);
      const quota = checkQrQuota({
        planId: subscription.planId,
        mode: formMode,
        staticCount: active.filter((c) => c.mode === 'static').length,
        dynamicCount: active.filter((c) => c.mode === 'dynamic').length,
        limits,
      });
      if (!quota.allowed) {
        setSaveError('gen.quotaReached');
        toast({ title: t('gen.quotaReached'), description: t('gen.quotaHint'), variant: 'error' });
        return;
      }

      const now = new Date().toISOString();
      const savedDesign = applyPlanToDesign(design, limits);

      if (isDynamic) {
        // Generate a fresh unpredictable code at save time.
        let code = shortCode;
        if (code === 'PREVIEW' || existingCodes.some((c) => c.shortCode === code)) {
          code = generateShortCode(8);
        }
        const record: QrCodeRecord = {
          id: '',
          userId: user.id,
          name: codeName,
          type,
          mode: 'dynamic',
          payload: destinationCheck.ok ? destinationCheck.value : destination.trim(),
          content: validation.success ? (validation.data as unknown as Record<string, unknown>) : { destination },
          design: savedDesign,
          status: 'active',
          shortCode: code,
          folderId: null,
          favorite: false,
          archived: false,
          startsAt: toIsoOrNull(startsAt),
          expiresAt: toIsoOrNull(expiresAt),
          createdAt: now,
          updatedAt: now,
        };
        const stored = await insertCode(record);
        setLastSaved(stored);
        setShortCode(generateShortCode(8));
        toast({ title: t('gen.dynamicSaved'), variant: 'success' });
        onSaved?.(stored);
      } else {
        if (!staticPayload) return;
        const record: QrCodeRecord = {
          id: '',
          userId: user.id,
          name: codeName,
          type,
          mode: 'static',
          payload: staticPayload,
          content: validation.success ? (validation.data as unknown as Record<string, unknown>) : values,
          design: savedDesign,
          status: 'active',
          shortCode: null,
          folderId: null,
          favorite: false,
          archived: false,
          startsAt: null,
          expiresAt: null,
          createdAt: now,
          updatedAt: now,
        };
        const stored = await insertCode(record);
        setLastSaved(stored);
        toast({ title: t('gen.staticSaved'), variant: 'success' });
        onSaved?.(stored);
      }
    } catch (error) {
      const key = error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message) ? error.message : 'error.generic';
      setSaveError(key);
    } finally {
      setSaving(false);
    }
  };

  /* --------------------------------- render ------------------------------- */

  const dynamicLinkForSaved = lastSaved?.shortCode
    ? shortLinkForCode(lastSaved.shortCode)
    : '';

  const copySavedLink = async () => {
    if (!dynamicLinkForSaved) return;
    try {
      await navigator.clipboard.writeText(dynamicLinkForSaved);
      toast({ title: t('common.copied'), variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    }
  };

  const canSave = Boolean(user) && !saving && !dynamicUnsupported;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* ------------------------------ Editor ------------------------------ */}
      <div
        className="space-y-5"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTouched(true);
        }}
      >
        {/* Step 1: type */}
        <Card className="p-5 sm:p-6">
          <StepHeading step={1} title={t('gen.step.type')} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" role="radiogroup" aria-label={t('gen.step.type')}>
            {QR_CONTENT_TYPES.map((item) => {
              const Icon = TYPE_ICONS[item];
              const active = item === type;
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => selectType(item)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-start text-sm font-medium transition',
                    active
                      ? 'border-primary bg-primary/10 text-primary shadow-sm'
                      : 'border-border/70 bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{t(`type.${item}` as MessageKey)}</span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Step 2: content */}
        <Card className="p-5 sm:p-6">
          <StepHeading step={2} title={t('gen.step.type')} hint={t(`type.${type}.desc` as MessageKey)} />

          <div className="mb-5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('gen.mode')}>
            {(['static', 'dynamic'] as const).map((mode) => {
              const active = formMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setFormMode(mode);
                    setLastSaved(null);
                    setSaveError(null);
                  }}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 text-start transition',
                    active
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-border/70 hover:border-primary/40',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg',
                      active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {mode === 'static' ? <ImageIcon className="size-3.5" /> : <Zap className="size-3.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{t(`gen.mode.${mode}` as MessageKey)}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {t(mode === 'static' ? 'gen.staticHint' : 'gen.dynamicHint')}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {isDynamic ? (
            <div className="space-y-4">
              {dynamicUnsupported ? (
                <Alert variant="info">
                  <AlertDescription>{t('gen.dynamicNeedsBackend')}</AlertDescription>
                </Alert>
              ) : null}
              <Field
                label={t('gen.destination')}
                htmlFor="gen-destination"
                hint={t('gen.destinationHint')}
                error={
                  touched && destination !== '' && !destinationCheck.ok
                    ? t('gen.unsafeDestinationHint')
                    : touched && destination === ''
                      ? t('validation.required')
                      : null
                }
              >
                <Input
                  id="gen-destination"
                  type="url"
                  dir="ltr"
                  inputMode="url"
                  placeholder="https://example.com/landing"
                  value={destination}
                  aria-invalid={touched && !destinationCheck.ok}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </Field>

              <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <CalendarClock className="size-4 text-primary" /> {t('gen.schedule')}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('gen.startsAt')} htmlFor="gen-starts" optional={t('common.optional')}>
                    <Input
                      id="gen-starts"
                      type="datetime-local"
                      dir="ltr"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                    />
                  </Field>
                  <Field
                    label={t('gen.expiresAt')}
                    htmlFor="gen-expires"
                    optional={t('common.optional')}
                    error={touched && scheduleError ? t(scheduleError as MessageKey) : null}
                  >
                    <Input
                      id="gen-expires"
                      type="datetime-local"
                      dir="ltr"
                      value={expiresAt}
                      min={startsAt || undefined}
                      aria-invalid={Boolean(touched && scheduleError)}
                      onChange={(e) => setExpiresAt(e.target.value)}
                    />
                  </Field>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{t('gen.scheduleHint')}</p>
              </div>

              <p className="text-xs text-muted-foreground">{t(`type.${type}.desc` as MessageKey)}</p>
            </div>
          ) : (
            <ContentForm type={type} values={values} errors={touched ? fieldErrors : {}} onChange={onValuesChange} />
          )}

          <div className="mt-5 border-t border-border/60 pt-5">
            <Field label={t('gen.name')} htmlFor="gen-name" optional={t('common.optional')}>
              <Input
                id="gen-name"
                value={name}
                maxLength={80}
                placeholder={t('gen.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
        </Card>

        {/* Step 3: design */}
        <Card className="p-5 sm:p-6">
          <StepHeading step={3} title={t('gen.step.design')} />
          <DesignPanel design={design} planId={planId} planLimits={limits} onChange={onDesignChange} />
        </Card>
      </div>

      {/* ------------------------------ Preview ----------------------------- */}
      <div className="space-y-4 lg:sticky lg:top-20">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="size-4 text-primary" /> {t('gen.preview')}
            </h2>
            <Badge variant={isDynamic ? 'default' : 'secondary'}>
              {t(isDynamic ? 'gen.mode.dynamic' : 'gen.mode.static')}
            </Badge>
          </div>

          <div className="relative bg-[repeating-conic-gradient(hsl(var(--muted))_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] p-5">
            {previewPayload ? (
              <QrPreview payload={previewPayload} design={design} className="shadow-lg" />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center">
                <div className="space-y-2">
                  <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                    <TypeIcon className="size-5" />
                  </div>
                  <p className="text-sm font-medium">{t('gen.preview')}</p>
                  <p className="text-xs text-muted-foreground">{t(`type.${type}.desc` as MessageKey)}</p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 px-5 pb-5">
            {/* Scannability */}
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t('gen.preview.scannability')}
                </span>
                <span className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      evaluation.ok ? 'bg-emerald-500' : 'bg-destructive',
                    )}
                  />
                  {t('gen.preview.contrast')}: {evaluation.contrast}:1
                </span>
              </div>
              <Progress
                value={Math.min(100, Math.round((evaluation.contrast / 21) * 100))}
                className="mt-2.5 h-1.5"
                indicatorClassName={evaluation.ok ? 'bg-emerald-500' : 'bg-destructive'}
              />
              {evaluation.issues.length === 0 ? (
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" /> {t('design.ok')}
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {evaluation.issues.map((issue) => (
                    <li
                      key={issue.code}
                      className={cn(
                        'flex items-start gap-1.5 text-xs leading-snug',
                        issue.severity === 'error'
                          ? 'text-destructive'
                          : issue.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-muted-foreground',
                      )}
                    >
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      {t(issue.messageKey as MessageKey)}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isDynamic && destinationCheck.ok ? (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs">
                <p className="mb-1 font-semibold text-primary">{t('gen.shortLink')}</p>
                <p dir="ltr" className="break-all font-mono text-[11px] text-muted-foreground">
                  {dynamicShortLink}
                </p>
              </div>
            ) : null}

            {/* Export */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('gen.export')}
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <ExportButton
                  icon={exporting === 'png' ? Loader2 : ImageIcon}
                  label={t('gen.export.png')}
                  onClick={() => void doExport('png')}
                  disabled={!rendered || exporting !== null}
                  spinning={exporting === 'png'}
                />
                <ExportButton
                  icon={exporting === 'svg' ? Loader2 : FileType2}
                  label={t('gen.export.svg')}
                  onClick={() => void doExport('svg')}
                  disabled={!rendered || exporting !== null}
                  spinning={exporting === 'svg'}
                />
                <ExportButton
                  icon={exporting === 'pdf' ? Loader2 : pdfLocked ? Lock : FileText}
                  label={t('gen.export.pdf')}
                  onClick={() => void doExport('pdf')}
                  disabled={!rendered || exporting !== null}
                  spinning={exporting === 'pdf'}
                  locked={pdfLocked}
                />
                <ExportButton
                  icon={exporting === 'share' ? Loader2 : Share2}
                  label={t('gen.export.share')}
                  onClick={() => void doShare()}
                  disabled={!rendered || exporting !== null}
                  spinning={exporting === 'share'}
                />
              </div>
              {pdfLocked ? (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {t('gen.export.planLocked')} ·{' '}
                  <Link href="/pricing" className="font-semibold text-primary hover:underline">
                    {t('common.upgrade')}
                  </Link>
                </p>
              ) : null}
            </div>

            {/* Save */}
            {saveError ? (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center gap-2">
                  {t(saveError as MessageKey)}
                  {saveError === 'gen.quotaReached' ? (
                    <Link href="/pricing" className="font-semibold underline">
                      {t('common.upgrade')}
                    </Link>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            {user ? (
              <Button className="w-full" size="lg" onClick={() => void onSave()} disabled={!canSave}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                {saving ? t('common.saving') : t('gen.save')}
              </Button>
            ) : (
              <>
                <Button className="w-full" size="lg" asChild>
                  <Link href={`/login?next=${encodeURIComponent('/dashboard/generator')}`}>
                    {t('common.signIn')} · {t('gen.save')}
                  </Link>
                </Button>
                <p className="text-center text-xs text-muted-foreground">{t('landing.cta.subtitle')}</p>
              </>
            )}
          </div>

          {lastSaved ? (
            <div className="animate-fade-in border-t border-emerald-500/30 bg-emerald-500/5 p-5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-sm font-semibold">
                    {t(lastSaved.mode === 'dynamic' ? 'gen.dynamicSaved' : 'gen.staticSaved')}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{lastSaved.name}</p>
                  {lastSaved.mode === 'dynamic' && dynamicLinkForSaved ? (
                    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background p-1.5 ps-3">
                      <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-[11px]">
                        {dynamicLinkForSaved}
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => void copySavedLink()}>
                        {t('common.copyLink')}
                      </Button>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/dashboard/codes/view/?id=${encodeURIComponent(lastSaved.id)}`}>
                        {t('common.open')}
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" asChild>
                      <Link href="/dashboard/codes">{t('nav.myQr')}</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-muted-foreground">{t('dash.quota')}</span>
            <Badge variant="outline">{t(`plan.${planId}` as MessageKey)}</Badge>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t('gen.quotaHint')}{' '}
            <Link href="/pricing" className="font-semibold text-primary hover:underline">
              {t('common.upgrade')}
            </Link>
          </p>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {limits.maxStaticQr.toLocaleString()} {t('gen.mode.static')} · {limits.maxDynamicQr.toLocaleString()}{' '}
            {t('gen.mode.dynamic')} · {limits.maxScansPerMonth.toLocaleString()} {t('dash.totalScans')}
          </p>
        </Card>
      </div>
    </div>
  );
}

function StepHeading({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-bold leading-7">{title}</h2>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

function ExportButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  spinning,
  locked,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  spinning?: boolean;
  locked?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-xl border border-border/70 bg-background px-2 py-3 text-xs font-semibold transition hover:border-primary/50 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50',
      )}
    >
      <Icon className={cn('size-4 text-primary', spinning && 'animate-spin')} />
      <span className="flex items-center gap-1">
        {locked ? <Lock className="size-3 text-amber-500" /> : null}
        {label}
      </span>
    </button>
  );
}
