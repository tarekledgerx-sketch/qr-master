'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Globe2,
  Languages,
  Palette,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { DEFAULT_DESIGN } from '@qrmaster/core';
import { renderQrSvg } from '@qrmaster/qr-engine';
import { Badge, Button, Card, cn } from '@qrmaster/ui';
import { PlanCards } from '@/components/plan-cards';
import { PublicShell } from '@/components/public-shell';
import { PAYMENTS_ENABLED, SITE_URL } from '@/lib/config';
import { useI18n } from '@/lib/i18n';

const PREVIEW_URL = `${SITE_URL}/`;

export default function LandingPage() {
  const { t } = useI18n();

  const previewSvg = React.useMemo(() => {
    try {
      return renderQrSvg(PREVIEW_URL, {
        ...DEFAULT_DESIGN,
        fgColor: '#4f46e5',
        gradientColor: '#a855f7',
        useGradient: true,
        dotStyle: 'rounded',
        eyeStyle: 'rounded',
        frame: 'bottom-label',
        label: 'Scan · QR Master',
        size: 640,
        margin: 3,
      }).svg;
    } catch {
      return '';
    }
  }, []);

  const features = [
    { icon: QrCode, title: t('landing.feature.generator.title'), desc: t('landing.feature.generator.desc'), tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300' },
    { icon: Palette, title: t('landing.feature.design.title'), desc: t('landing.feature.design.desc'), tone: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300' },
    { icon: RefreshCw, title: t('landing.feature.dynamic.title'), desc: t('landing.feature.dynamic.desc'), tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' },
    { icon: BarChart3, title: t('landing.feature.analytics.title'), desc: t('landing.feature.analytics.desc'), tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-300' },
    { icon: ScanLine, title: t('landing.feature.scanner.title'), desc: t('landing.feature.scanner.desc'), tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-300' },
    { icon: Languages, title: t('landing.feature.bilingual.title'), desc: t('landing.feature.bilingual.desc'), tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-300' },
  ];

  const steps = [
    { n: '01', icon: MousePointerSpark, title: t('landing.how.step1.title'), desc: t('landing.how.step1.desc') },
    { n: '02', icon: Palette, title: t('landing.how.step2.title'), desc: t('landing.how.step2.desc') },
    { n: '03', icon: TrendingUp, title: t('landing.how.step3.title'), desc: t('landing.how.step3.desc') },
  ];

  const faqs = [
    { q: t('pricing.faq.q1'), a: t('pricing.faq.a1') },
    { q: t('pricing.faq.q2'), a: t('pricing.faq.a2') },
    { q: t('pricing.faq.q3'), a: t('pricing.faq.a3') },
  ];

  return (
    <PublicShell>
      {/* ---------------------------------- Hero --------------------------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="bg-grid absolute inset-0" />
          <div className="absolute -top-32 start-1/4 size-[28rem] rounded-full bg-brand-500/20 blur-3xl" />
          <div className="absolute -top-20 end-0 size-[24rem] rounded-full bg-fuchsia-500/15 blur-3xl" />
        </div>

        <div className="container-page grid items-center gap-14 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div className="animate-fade-up space-y-7">
            <Badge className="gap-1.5 px-3 py-1 text-xs">
              <Sparkles className="size-3.5" /> {t('landing.hero.badge')}
            </Badge>
            <h1 className="text-balance text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              {t('landing.hero.title').split(' ').slice(0, -2).join(' ')}{' '}
              <span className="gradient-text">{t('landing.hero.title').split(' ').slice(-2).join(' ')}</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
              {t('landing.hero.subtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" asChild>
                <Link href="/generator">
                  {t('landing.hero.cta')} <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/scanner">
                  <ScanLine className="size-4" /> {t('landing.hero.secondary')}
                </Link>
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-500" /> {t('landing.cta.subtitle')}
              </span>
              <span className="inline-flex items-center gap-2">
                <Zap className="size-4 text-amber-500" /> PNG · SVG · PDF
              </span>
              <span className="inline-flex items-center gap-2">
                <Globe2 className="size-4 text-sky-500" /> العربية · English
              </span>
            </div>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto w-full max-w-md animate-fade-up animate-delay-200">
            <div className="absolute inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-[var(--brand-from)] via-[var(--brand-mid)] to-[var(--brand-to)] opacity-40 blur-2xl" />
            <Card className="relative overflow-hidden rounded-[2rem] p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-rose-400" />
                  <span className="size-2.5 rounded-full bg-amber-400" />
                  <span className="size-2.5 rounded-full bg-emerald-400" />
                </div>
                <span className="text-xs font-medium text-muted-foreground">QR Master · Preview</span>
              </div>
              {previewSvg ? (
                <div className="qr-preview overflow-hidden rounded-2xl" dangerouslySetInnerHTML={{ __html: previewSvg }} />
              ) : null}
            </Card>

            <div className="absolute -start-4 top-16 hidden animate-float rounded-2xl border border-border/70 bg-card/95 p-3 shadow-xl backdrop-blur sm:flex sm:items-center sm:gap-3">
              <div className="grid size-9 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="size-4" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('dash.scans7d')}</p>
                <p className="text-sm font-bold tabular-nums">+128</p>
              </div>
            </div>

            <div className="absolute -bottom-5 -end-3 hidden animate-float rounded-2xl border border-border/70 bg-card/95 p-3 shadow-xl backdrop-blur [animation-delay:1.5s] sm:flex sm:items-center sm:gap-3">
              <div className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <RefreshCw className="size-4" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('gen.mode.dynamic')}</p>
                <p className="text-sm font-bold">qr.master/r/••••</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------- Stats --------------------------------- */}
      <section className="border-y border-border/60 bg-muted/30">
        <div className="container-page grid grid-cols-2 gap-6 py-10 lg:grid-cols-4">
          {[
            { value: '14', label: t('landing.stats.types') },
            { value: '3', label: 'PNG · SVG · PDF' },
            { value: '2', label: t('landing.stats.languages') },
            { value: '30+', label: t('gen.design.templates') },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <p className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{stat.value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------- Features ------------------------------- */}
      <section id="features" className="container-page scroll-mt-20 py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <Badge variant="secondary" className="mb-4">Features</Badge>
          <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{t('landing.features.title')}</h2>
          <p className="mt-3 text-muted-foreground">{t('landing.features.subtitle')}</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <Card key={feature.title} className="group p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lg">
              <div className={cn('mb-4 grid size-11 place-items-center rounded-xl', feature.tone)}>
                <feature.icon className="size-5" />
              </div>
              <h3 className="mb-2 text-lg font-bold">{feature.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{feature.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* ------------------------------ How it works ----------------------------- */}
      <section id="how" className="border-y border-border/60 bg-muted/30 py-20">
        <div className="container-page">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <Badge variant="secondary" className="mb-4">Workflow</Badge>
            <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{t('landing.how.title')}</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <Card key={step.n} className="relative overflow-hidden p-7">
                <span className="pointer-events-none absolute -top-3 end-4 text-7xl font-black text-primary/10">{step.n}</span>
                <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
                  <step.icon className="size-5" />
                </div>
                <h3 className="mb-2 text-lg font-bold">{step.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{step.desc}</p>
              </Card>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Button size="lg" asChild>
              <Link href="/generator">
                <Sparkles className="size-4" /> {t('common.tryFree')}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* -------------------------------- Pricing -------------------------------- */}
      <section id="pricing" className="container-page scroll-mt-20 py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <Badge variant="secondary" className="mb-4">Pricing</Badge>
          <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{t('pricing.title')}</h2>
          <p className="mt-3 text-muted-foreground">{t('pricing.subtitle')}</p>
        </div>
        <PlanCards compact paymentsEnabled={PAYMENTS_ENABLED} />
      </section>

      {/* ---------------------------------- FAQ ---------------------------------- */}
      <section id="faq" className="container-page scroll-mt-20 pb-20">
        <h2 className="mb-8 text-center text-2xl font-extrabold tracking-tight sm:text-3xl">{t('pricing.faq.title')}</h2>
        <div className="mx-auto grid max-w-3xl gap-4">
          {faqs.map((faq) => (
            <Card key={faq.q} className="p-5">
              <h3 className="mb-1.5 font-semibold">{faq.q}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* ---------------------------------- CTA ---------------------------------- */}
      <section className="container-page pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-indigo-600 to-violet-600 px-6 py-14 text-center text-white shadow-2xl sm:px-12">
          <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" />
          <div className="relative mx-auto max-w-2xl space-y-4">
            <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{t('landing.cta.title')}</h2>
            <p className="text-white/80">{t('landing.cta.subtitle')}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button size="lg" className="bg-white text-brand-700 hover:bg-white/90" asChild>
                <Link href="/generator">
                  {t('common.getStarted')} <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" asChild>
                <Link href="/scanner">
                  <ScanLine className="size-4" /> {t('nav.scanner')}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

function MousePointerSpark({ className }: { className?: string }) {
  return <QrCode className={className} />;
}
