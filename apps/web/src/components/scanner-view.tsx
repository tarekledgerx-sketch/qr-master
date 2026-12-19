'use client';

import * as React from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flashlight,
  FlashlightOff,
  Globe,
  History,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  QrCode,
  RefreshCw,
  ScanLine,
  Share2,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useI18n } from '@/lib/i18n';
import {
  readScanHistory,
  writeScanHistory,
  type LocalScanEntry,
} from '@/lib/local-store';
import {
  classifyScan,
  decodeImageFile,
  type ClassifiedScan,
  type ScanKind,
} from '@/lib/scan-utils';

const KIND_META: Record<ScanKind, { labelKey: MessageKey; icon: React.ComponentType<{ className?: string }> }> = {
  url: { labelKey: 'scan.type.url', icon: Globe },
  wifi: { labelKey: 'scan.type.wifi', icon: Wifi },
  vcard: { labelKey: 'scan.type.vcard', icon: QrCode },
  email: { labelKey: 'scan.type.email', icon: Mail },
  phone: { labelKey: 'scan.type.phone', icon: Phone },
  sms: { labelKey: 'scan.type.sms', icon: MessageSquareText },
  geo: { labelKey: 'scan.type.geo', icon: MapPin },
  text: { labelKey: 'scan.type.text', icon: QrCode },
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

async function shareText(text: string, title: string): Promise<'shared' | 'copied' | 'unsupported'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
    }
  }
  return (await copyText(text)) ? 'copied' : 'unsupported';
}

export function ScannerView() {
  const { t, formatRelative } = useI18n();
  const { toast } = useToast();

  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const scanningRef = React.useRef(false);
  const busyRef = React.useRef(false);
  const lastTickRef = React.useRef(0);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [status, setStatus] = React.useState<'idle' | 'starting' | 'scanning' | 'paused'>('idle');
  const [cameraError, setCameraError] = React.useState<MessageKey | null>(null);
  const [facing, setFacing] = React.useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = React.useState(false);
  const [torchOn, setTorchOn] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<MessageKey | null>(null);
  const [result, setResult] = React.useState<ClassifiedScan | null>(null);
  const [resultSource, setResultSource] = React.useState<'camera' | 'upload' | 'history'>('camera');
  const [history, setHistory] = React.useState<LocalScanEntry[]>([]);
  const [clearOpen, setClearOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    setHistory(readScanHistory());
  }, []);

  const stopLoop = React.useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopCamera = React.useCallback(() => {
    stopLoop();
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorchSupported(false);
    setTorchOn(false);
    setStatus('idle');
  }, [stopLoop]);

  React.useEffect(() => () => stopCamera(), [stopCamera]);

  const recordScan = React.useCallback((scan: ClassifiedScan, source: 'camera' | 'upload' | 'history') => {
    setResult(scan);
    setResultSource(source);
    setShowPassword(false);
    setConfirmOpen(false);
    if (source === 'history') return;
    setHistory((prev) => {
      const now = Date.now();
      const newest = prev[0];
      if (
        newest &&
        newest.payload === scan.raw &&
        now - new Date(newest.scannedAt).getTime() < 3000
      ) {
        return prev;
      }
      const entry: LocalScanEntry = {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        payload: scan.raw.slice(0, 4000),
        kind: scan.kind,
        scannedAt: new Date(now).toISOString(),
      };
      const next = [entry, ...prev].slice(0, 100);
      writeScanHistory(next);
      return next;
    });
  }, []);

  const handleDetected = React.useCallback(
    (raw: string, source: 'camera' | 'upload' | 'history') => {
      const scan = classifyScan(raw);
      recordScan(scan, source);
      if (source === 'camera') {
        stopLoop();
        setStatus('paused');
        try {
          navigator.vibrate?.(60);
        } catch {
          /* unsupported */
        }
      }
    },
    [recordScan, stopLoop],
  );

  const startLoop = React.useCallback(() => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    const tick = () => {
      if (!scanningRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const now = performance.now();
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && !busyRef.current && now - lastTickRef.current > 110) {
        lastTickRef.current = now;
        busyRef.current = true;
        try {
          const width = 480;
          const height = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * width));
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const frame = ctx.getImageData(0, 0, width, height);
            const code = jsQR(frame.data, width, height, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              handleDetected(code.data, 'camera');
              return;
            }
          }
        } catch {
          /* transient frame error — keep scanning */
        } finally {
          busyRef.current = false;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [handleDetected]);

  const startCamera = React.useCallback(
    async (nextFacing: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      setUploadError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('scan.cameraUnavailable');
        return;
      }
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError('scan.insecureContext');
        return;
      }
      setStatus('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: nextFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        const track = stream.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorchSupported(Boolean(capabilities?.torch));
        setStatus('scanning');
        setResult(null);
        startLoop();
      } catch (error) {
        stopCamera();
        const name = error instanceof DOMException ? error.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') setCameraError('scan.permissionDenied');
        else if (name === 'NotFoundError' || name === 'OverconstrainedError') setCameraError('scan.cameraUnavailable');
        else if (!window.isSecureContext) setCameraError('scan.insecureContext');
        else setCameraError('scan.cameraUnavailable');
      }
    },
    [startLoop, stopCamera],
  );

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      toast({ title: t('scan.flashUnsupported'), variant: 'warning' });
      setTorchSupported(false);
    }
  };

  const switchCamera = () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    void startCamera(next);
  };

  const onUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const decoded = await decodeImageFile(file, jsQR);
      if (!decoded.data) {
        setUploadError(decoded.error ?? 'scan.invalid');
        return;
      }
      handleDetected(decoded.data, 'upload');
    } finally {
      setUploading(false);
    }
  };

  const rescan = () => {
    setResult(null);
    setConfirmOpen(false);
    if (streamRef.current) {
      setStatus('scanning');
      startLoop();
    }
  };

  const copyResult = async (text: string) => {
    if (await copyText(text)) toast({ title: t('common.copied'), variant: 'success' });
    else toast({ title: t('error.generic'), variant: 'error' });
  };

  const shareResult = async (text: string) => {
    const outcome = await shareText(text, t('scan.result'));
    if (outcome === 'copied') toast({ title: t('common.copied'), variant: 'success' });
    else if (outcome === 'unsupported') toast({ title: t('error.generic'), variant: 'error' });
  };

  const confirmOpenLink = () => {
    setConfirmOpen(false);
    const url = result?.safeUrl;
    if (!url) return;
    // Open only validated public http(s) URLs, never in the opener context.
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) opened.opener = null;
  };

  const clearHistory = () => {
    writeScanHistory([]);
    setHistory([]);
    setClearOpen(false);
    toast({ title: t('common.deleted'), variant: 'success' });
  };

  const cameraActive = status === 'scanning' || status === 'starting' || status === 'paused';

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* ------------------------------ Camera card ----------------------------- */}
      <div className="space-y-4">
        <Card className="overflow-hidden">
          <div className="relative aspect-square w-full bg-slate-950 sm:aspect-[4/3]">
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label={t('scan.scanning')}
              className={cn(
                'absolute inset-0 size-full object-cover transition-opacity',
                cameraActive && status !== 'starting' ? 'opacity-100' : 'opacity-0',
              )}
            />
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

            {/* Idle / error overlay */}
            {!cameraActive ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 p-6 text-center text-white">
                <div className="grid size-16 place-items-center rounded-3xl bg-white/10 backdrop-blur">
                  <ScanLine className="size-8" />
                </div>
                <div className="max-w-xs space-y-1.5">
                  <p className="text-base font-bold">{t('scan.title')}</p>
                  <p className="text-sm text-white/65">{t('scan.subtitle')}</p>
                </div>
                {cameraError ? (
                  <div className="max-w-sm rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-start text-xs text-amber-100">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="size-3.5" /> {t(cameraError)}
                    </p>
                    {cameraError === 'scan.permissionDenied' || cameraError === 'scan.insecureContext' ? (
                      <p className="text-amber-100/80">{t('scan.permissionHelp')}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {status === 'starting' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/80 text-white">
                <Loader2 className="size-8 animate-spin" />
                <p className="text-sm text-white/80">{t('common.loading')}</p>
              </div>
            ) : null}

            {/* Scanning frame */}
            {status === 'scanning' ? (
              <>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative size-[62%] max-w-xs">
                    <span className="absolute start-0 top-0 size-10 rounded-ss-2xl border-s-4 border-t-4 border-white/90" />
                    <span className="absolute end-0 top-0 size-10 rounded-se-2xl border-e-4 border-t-4 border-white/90" />
                    <span className="absolute bottom-0 start-0 size-10 rounded-es-2xl border-b-4 border-s-4 border-white/90" />
                    <span className="absolute bottom-0 end-0 size-10 rounded-ee-2xl border-b-4 border-e-4 border-white/90" />
                    <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_16px_2px_rgba(52,211,153,0.8)]" />
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-4 flex justify-center">
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-950/70 px-4 py-2 text-xs font-medium text-white backdrop-blur">
                    <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                    {t('scan.scanning')}
                  </span>
                </div>
              </>
            ) : null}

            {status === 'paused' && result ? (
              <div className="absolute inset-x-0 bottom-4 flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur">
                  <CheckCircle2 className="size-3.5" /> {t('scan.detected')}
                </span>
              </div>
            ) : null}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2 p-4">
            {cameraActive ? (
              <>
                <Button variant="destructive" onClick={stopCamera} className="flex-1 sm:flex-none">
                  <CameraOff className="size-4" /> {t('scan.stop')}
                </Button>
                <Button variant="outline" onClick={switchCamera} disabled={status === 'starting'}>
                  <RefreshCw className="size-4" /> {t('scan.switchCamera')}
                </Button>
                <Button
                  variant={torchOn ? 'default' : 'outline'}
                  onClick={() => void toggleTorch()}
                  disabled={!torchSupported}
                  title={torchSupported ? t('scan.flash') : t('scan.flashUnsupported')}
                  aria-pressed={torchOn}
                >
                  {torchOn ? <Flashlight className="size-4" /> : <FlashlightOff className="size-4" />}
                  <span className="hidden sm:inline">{t('scan.flash')}</span>
                </Button>
              </>
            ) : (
              <Button onClick={() => void startCamera(facing)} className="flex-1 sm:flex-none">
                <Camera className="size-4" /> {t('scan.start')}
              </Button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
              className="hidden"
              onChange={(e) => void onUpload(e)}
            />
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              {t('scan.upload')}
            </Button>
          </div>
        </Card>

        {uploadError ? (
          <Alert variant="warning">
            <AlertDescription>
              <p className="font-semibold">{t(uploadError)}</p>
              {uploadError === 'scan.invalid' ? <p className="mt-0.5">{t('scan.invalidHint')}</p> : null}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* ----------------------------- Result card ---------------------------- */}
        {result ? (
          <Card className="animate-fade-up overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <CheckCircle2 className="size-4 text-emerald-500" /> {t('scan.result')}
              </h2>
              <div className="flex items-center gap-1.5">
                <Badge variant="secondary">
                  {React.createElement(KIND_META[result.kind].icon, { className: 'size-3' })}
                  <span className="ms-1">{t(KIND_META[result.kind].labelKey)}</span>
                </Badge>
                <Badge variant="outline">{t(resultSource === 'upload' ? 'scan.upload' : 'scan.detected')}</Badge>
              </div>
            </div>

            <div className="space-y-4 p-5">
              {result.kind === 'url' ? (
                result.safeUrl ? (
                  <>
                    <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5">
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('scan.openWarning')}
                      </p>
                      <p dir="ltr" className="break-all font-mono text-xs leading-relaxed text-foreground">
                        <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          {result.urlHost}
                        </span>
                        {result.safeUrl.slice(result.safeUrl.indexOf(result.urlHost ?? ''))}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setConfirmOpen(true)}>
                        <ExternalLink className="size-4" /> {t('scan.open')}
                      </Button>
                      <Button variant="outline" onClick={() => void copyResult(result.safeUrl ?? result.raw)}>
                        <Copy className="size-4" /> {t('scan.copy')}
                      </Button>
                      <Button variant="outline" onClick={() => void shareResult(result.safeUrl ?? result.raw)}>
                        <Share2 className="size-4" /> {t('scan.share')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Alert variant="destructive">
                      <AlertDescription>
                        <p className="font-semibold">{t('scan.unsafe')}</p>
                        <p className="mt-0.5">{t('scan.unsafeHint')}</p>
                      </AlertDescription>
                    </Alert>
                    <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5">
                      <p dir="ltr" className="break-all font-mono text-xs text-muted-foreground">
                        {result.raw.slice(0, 300)}
                      </p>
                    </div>
                  </>
                )
              ) : null}

              {result.kind === 'wifi' && result.wifi ? (
                <div className="space-y-3">
                  <DetailRow label={t('gen.content.wifi.ssid')} value={result.wifi.ssid} icon={<Wifi className="size-4" />} />
                  <DetailRow
                    label={t('gen.content.wifi.encryption')}
                    value={result.wifi.security === 'nopass' ? t('common.none') : result.wifi.security}
                  />
                  {result.wifi.password ? (
                    <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('gen.content.wifi.password')}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code dir="ltr" className="break-all text-sm font-semibold">
                          {showPassword ? result.wifi.password : '•'.repeat(Math.min(16, result.wifi.password.length))}
                        </code>
                        <div className="flex shrink-0 gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setShowPassword((v) => !v)}>
                            {t('common.view')}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void copyResult(result.wifi!.password)}>
                            <Copy className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                  {result.wifi.hidden ? (
                    <Badge variant="outline">{t('gen.content.wifi.hidden')}</Badge>
                  ) : null}
                  <p className="text-xs text-muted-foreground">{t('scan.joinWifi')}: “{result.wifi.ssid}”</p>
                </div>
              ) : null}

              {result.kind === 'vcard' && result.vcard ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-lg font-bold">{result.vcard.name || t('scan.type.vcard')}</p>
                    <p className="text-sm text-muted-foreground">
                      {[result.vcard.title, result.vcard.org].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="grid gap-2 text-sm">
                    {result.vcard.phone ? (
                      <DetailRow label={t('gen.content.vcard.phone')} value={result.vcard.phone} mono />
                    ) : null}
                    {result.vcard.email ? (
                      <DetailRow label={t('gen.content.vcard.email')} value={result.vcard.email} mono />
                    ) : null}
                    {result.vcard.website ? (
                      <DetailRow label={t('gen.content.vcard.website')} value={result.vcard.website} mono />
                    ) : null}
                    {result.vcard.address ? (
                      <DetailRow label={t('gen.content.vcard.address')} value={result.vcard.address} />
                    ) : null}
                    {result.vcard.note ? (
                      <DetailRow label={t('gen.content.vcard.note')} value={result.vcard.note} />
                    ) : null}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const blob = new Blob([result.raw], { type: 'text/vcard;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${(result.vcard!.name || 'contact').replace(/[^\w\u0600-\u06FF -]/g, '').trim() || 'contact'}.vcf`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 1500);
                    }}
                  >
                    <Download className="size-4" /> {t('scan.saveContact')}
                  </Button>
                </div>
              ) : null}

              {result.kind === 'email' && result.email ? (
                <div className="space-y-3">
                  <DetailRow label={t('gen.content.email.address')} value={result.email.to} mono />
                  {result.email.subject ? <DetailRow label={t('gen.content.email.subject')} value={result.email.subject} /> : null}
                  {result.email.body ? <DetailRow label={t('gen.content.email.body')} value={result.email.body} /> : null}
                  {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email.to) ? (
                    <Button variant="outline" asChild>
                      <a href={`mailto:${encodeURIComponent(result.email.to)}`}>
                        <Mail className="size-4" /> {t('scan.type.email')}
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {result.kind === 'phone' && result.phone ? (
                <div className="space-y-3">
                  <DetailRow label={t('gen.content.phone.number')} value={result.phone} mono />
                  {/^[+\d\s().-]{3,24}$/.test(result.phone) ? (
                    <Button variant="outline" asChild>
                      <a href={`tel:${result.phone.replace(/[^\d+]/g, '')}`}>
                        <Phone className="size-4" /> {t('scan.type.phone')}
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {result.kind === 'sms' && result.sms ? (
                <div className="space-y-3">
                  <DetailRow label={t('gen.content.sms.number')} value={result.sms.phone} mono />
                  {result.sms.message ? <DetailRow label={t('gen.content.sms.message')} value={result.sms.message} /> : null}
                  {/^[+\d\s().-]{3,24}$/.test(result.sms.phone) ? (
                    <Button variant="outline" asChild>
                      <a href={`sms:${result.sms.phone.replace(/[^\d+]/g, '')}`}>
                        <MessageSquareText className="size-4" /> {t('scan.type.sms')}
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {result.kind === 'geo' && result.geo ? (
                <div className="space-y-3">
                  <DetailRow
                    label={t('gen.content.location.latitude')}
                    value={String(result.geo.latitude)}
                    mono
                  />
                  <DetailRow
                    label={t('gen.content.location.longitude')}
                    value={String(result.geo.longitude)}
                    mono
                  />
                  <Button variant="outline" asChild>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(result.geo.latitude)}&mlon=${encodeURIComponent(result.geo.longitude)}#map=16/${encodeURIComponent(result.geo.latitude)}/${encodeURIComponent(result.geo.longitude)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MapPin className="size-4" /> {t('scan.open')}
                    </a>
                  </Button>
                </div>
              ) : null}

              {result.kind === 'text' ? (
                <div className="max-h-56 overflow-auto rounded-xl border border-border/70 bg-muted/40 p-3.5">
                  <p className="whitespace-pre-wrap break-words text-sm">{result.raw}</p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                {result.kind !== 'url' ? (
                  <>
                    <Button variant="outline" onClick={() => void copyResult(result.raw)}>
                      <Copy className="size-4" /> {t('scan.copy')}
                    </Button>
                    <Button variant="outline" onClick={() => void shareResult(result.raw)}>
                      <Share2 className="size-4" /> {t('scan.share')}
                    </Button>
                  </>
                ) : null}
                {streamRef.current ? (
                  <Button variant="ghost" onClick={rescan}>
                    <ScanLine className="size-4" /> {t('scan.scanning')}
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={() => setResult(null)}>
                  <X className="size-4" /> {t('common.close')}
                </Button>
              </div>
            </div>
          </Card>
        ) : null}
      </div>

      {/* ------------------------------- History ------------------------------- */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <History className="size-4 text-primary" /> {t('scan.history')}
            {history.length > 0 ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {history.length}
              </span>
            ) : null}
          </h2>
          {history.length > 0 ? (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setClearOpen(true)}>
              <Trash2 className="size-3.5" /> {t('scan.history.clear')}
            </Button>
          ) : null}
        </div>

        {history.length === 0 ? (
          <EmptyState
            className="m-5 border-0"
            icon={History}
            title={t('scan.history.empty')}
            description={t('scan.history.emptyHint')}
          />
        ) : (
          <ul className="max-h-[640px] divide-y divide-border/60 overflow-y-auto scrollbar-thin">
            {history.map((entry) => {
              const kind = (['url', 'wifi', 'vcard', 'email', 'phone', 'sms', 'geo', 'text'].includes(entry.kind)
                ? entry.kind
                : 'text') as ScanKind;
              const Icon = KIND_META[kind].icon;
              const active = result?.raw === entry.payload;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleDetected(entry.payload, 'history')}
                    className={cn(
                      'flex w-full items-start gap-3 px-5 py-3.5 text-start transition hover:bg-muted/50',
                      active && 'bg-primary/5',
                    )}
                  >
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{t(KIND_META[kind].labelKey)}</span>
                        <span className="text-[11px] text-muted-foreground">{formatRelative(entry.scannedAt)}</span>
                      </span>
                      <span dir="auto" className="mt-0.5 block truncate text-sm text-muted-foreground">
                        {entry.payload}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-border/60 bg-muted/30 px-5 py-3 text-[11px] leading-relaxed text-muted-foreground">
          {t('analytics.privacyNote')}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('scan.openConfirm')}
        description={
          result?.safeUrl
            ? `${t('scan.openWarning')} ${result.urlHost ?? ''}`
            : t('scan.openWarning')
        }
        confirmLabel={t('scan.openConfirm')}
        cancelLabel={t('common.cancel')}
        destructive={false}
        onConfirm={confirmOpenLink}
      />
      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title={t('scan.history.clear')}
        description={t('scan.history.clearConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={clearHistory}
      />
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono,
  icon,
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </p>
      <p dir="auto" className={cn('mt-1 break-words text-sm', mono && 'font-mono')}>
        {value}
      </p>
    </div>
  );
}
