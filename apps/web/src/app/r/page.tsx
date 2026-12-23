'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileQuestion,
  Flag,
  Loader2,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { isValidLinkSlug, isValidShortCode, validateRedirectTarget } from '@qrmaster/core';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  useToast,
} from '@qrmaster/ui';
import { BrandLink } from '@/components/brand-link';
import { LocaleToggle, ThemeToggle } from '@/components/toggles';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { useQueryParams } from '@/lib/use-query';

type ResolveStatus = 'loading' | 'ok' | 'paused' | 'expired' | 'disabled' | 'blocked' | 'not_found' | 'error' | 'invalid' | 'no_backend';

interface ResolveResponse {
  status?: string;
  destination?: string;
}

const REPORT_REASONS = ['phishing', 'malware', 'spam', 'illegal', 'copyright', 'other'] as const;

export default function ShortLinkResolverPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const params = useQueryParams();
  const rawCode = (params?.get('c') ?? '').trim();
  const qrCode = isValidShortCode(rawCode) ? rawCode : '';
  const linkSlug = isValidLinkSlug(rawCode.toLowerCase()) ? rawCode.toLowerCase() : '';
  const code = qrCode || linkSlug;

  const [status, setStatus] = React.useState<ResolveStatus>('loading');
  const [destination, setDestination] = React.useState<string | null>(null);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reason, setReason] = React.useState<(typeof REPORT_REASONS)[number]>('phishing');
  const [details, setDetails] = React.useState('');
  const [reporting, setReporting] = React.useState(false);

  React.useEffect(() => {
    if (params === null) return;
    let active = true;
    if (!code) {
      setStatus('invalid');
      return;
    }
    if (!isSupabaseConfigured) {
      setStatus('no_backend');
      return;
    }
    setStatus('loading');
    void (async () => {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/r/${encodeURIComponent(code)}?format=json`, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Accept: 'application/json',
          },
          redirect: 'follow',
        });
        const data = (await response.json().catch(() => ({}))) as ResolveResponse;
        if (!active) return;
        const next = (data.status ?? 'error') as ResolveStatus;
        if (next === 'ok' && typeof data.destination === 'string') {
          const checked = validateRedirectTarget(data.destination);
          if (!checked.ok || !checked.url) {
            setStatus('blocked');
            return;
          }
          setDestination(checked.url.toString());
          setStatus('ok');
          return;
        }
        setStatus(['paused', 'expired', 'disabled', 'blocked', 'not_found'].includes(next) ? next : 'error');
      } catch {
        if (active) setStatus('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [params, code]);

  const submitReport = async () => {
    setReporting(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/report-abuse`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ shortCode: code, reason, details }),
      });
      if (!response.ok) throw new Error('report failed');
      setReportOpen(false);
      setDetails('');
      toast({ title: t('redirect.reported'), variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    } finally {
      setReporting(false);
    }
  };

  let host = '';
  try {
    host = destination ? new URL(destination).host : '';
  } catch {
    host = '';
  }

  const content = (() => {
    switch (status) {
      case 'loading':
        return (
          <div className="space-y-3 py-6 text-center">
            <Loader2 className="mx-auto size-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t('redirect.checking')}</p>
          </div>
        );
      case 'ok':
        return (
          <div className="space-y-5">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="size-7" />
            </div>
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('redirect.redirecting')}
              </p>
              <p className="mt-1 text-lg font-bold" dir="ltr">
                {host}
              </p>
            </div>
            {destination ? (
              <div dir="ltr" className="break-all rounded-xl border border-border/70 bg-muted/40 p-3 text-center font-mono text-xs text-muted-foreground">
                {destination}
              </div>
            ) : null}
            <Button size="lg" className="w-full" asChild>
              <a href={destination ?? '#'} target="_blank" rel="noopener noreferrer">
                {t('redirect.continue')} <ArrowRight className="size-4 rtl:rotate-180" />
              </a>
            </Button>
            <Button variant="ghost" size="sm" className="mx-auto flex text-muted-foreground" onClick={() => setReportOpen(true)}>
              <Flag className="size-3.5" /> {t('redirect.report')}
            </Button>
          </div>
        );
      case 'paused':
        return <Notice icon={PauseCircle} tone="amber" title={t('redirect.paused')} hint={t('redirect.pausedHint')} />;
      case 'expired':
        return <Notice icon={Clock} tone="amber" title={t('redirect.expired')} hint={t('redirect.notFoundHint')} />;
      case 'disabled':
      case 'blocked':
        return <Notice icon={ShieldAlert} tone="red" title={t('redirect.blocked')} hint={t('redirect.blockedHint')} />;
      case 'no_backend':
        return (
          <div className="space-y-4">
            <Notice icon={FileQuestion} tone="slate" title={t('redirect.notFound')} hint={t('common.configRequiredHint')} />
          </div>
        );
      case 'invalid':
      case 'not_found':
        return <Notice icon={FileQuestion} tone="slate" title={t('redirect.notFound')} hint={t('redirect.notFoundHint')} />;
      default:
        return (
          <div className="space-y-4">
            <Notice icon={AlertTriangle} tone="red" title={t('error.generic')} hint={t('error.network')} />
            <Button variant="outline" className="w-full" onClick={() => window.location.reload()}>
              {t('common.retry')}
            </Button>
          </div>
        );
    }
  })();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="bg-grid absolute inset-0" />
        <div className="absolute -top-24 start-1/2 size-[24rem] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      </div>
      <div className="absolute end-4 top-4 flex items-center gap-1">
        <LocaleToggle />
        <ThemeToggle />
      </div>
      <div className="mb-6">
        <BrandLink />
      </div>
      <Card className="w-full max-w-md p-6 shadow-xl sm:p-8">
        {content}
        {code ? (
          <div className="mt-6 border-t border-border/60 pt-4 text-center">
            <Badge variant="outline" dir="ltr" className="font-mono">
              /r/{code}
            </Badge>
          </div>
        ) : null}
      </Card>
      <div className="mt-6 flex items-center gap-4 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          {t('app.name')}
        </Link>
        <span>·</span>
        <Link href="/privacy" className="hover:text-foreground">
          {t('landing.footer.privacy')}
        </Link>
        <span>·</span>
        <Link href="/scanner" className="hover:text-foreground">
          {t('nav.scanner')}
        </Link>
      </div>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('redirect.report')}</DialogTitle>
            <DialogDescription>{t('redirect.reported')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label={t('admin.reports.reason')} htmlFor="report-reason">
              <Select value={reason} onValueChange={(value) => setReason(value as (typeof REPORT_REASONS)[number])}>
                <SelectTrigger id="report-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_REASONS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('gen.content.event.description')} htmlFor="report-details" optional={t('common.optional')}>
              <Textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </Field>
            <Alert variant="info">
              <AlertDescription>{t('analytics.privacyNote')}</AlertDescription>
            </Alert>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)} disabled={reporting}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void submitReport()} disabled={reporting}>
              {reporting ? <Loader2 className="size-4 animate-spin" /> : <Flag className="size-4" />}
              {t('redirect.report')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Notice({
  icon: Icon,
  title,
  hint,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  tone: 'amber' | 'red' | 'slate';
}) {
  const { t } = useI18n();
  const tones = {
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    red: 'bg-red-500/10 text-red-600 dark:text-red-400',
    slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  } as const;
  return (
    <div className="space-y-3 py-4 text-center">
      <div className={`mx-auto grid size-14 place-items-center rounded-2xl ${tones[tone]}`}>
        <Icon className="size-7" />
      </div>
      <h1 className="text-xl font-bold">{title}</h1>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      <div className="pt-2">
        <Button variant="outline" asChild>
          <Link href="/">{t('app.name')}</Link>
        </Button>
      </div>
    </div>
  );
}
