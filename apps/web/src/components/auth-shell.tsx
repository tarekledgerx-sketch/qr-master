'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Check } from 'lucide-react';
import { BrandLink } from '@/components/brand-link';
import { LocaleToggle, ThemeToggle } from '@/components/toggles';
import { useI18n } from '@/lib/i18n';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useI18n();
  const highlights = [
    t('landing.feature.generator.title'),
    t('landing.feature.design.title'),
    t('landing.feature.dynamic.title'),
    t('landing.feature.bilingual.title'),
  ];
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-indigo-700 to-violet-800 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" />
        <div className="pointer-events-none absolute -end-24 -top-24 size-96 rounded-full bg-fuchsia-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -start-24 size-96 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-white/15 text-xl font-black backdrop-blur">Q</span>
            QR <span className="text-white/70">Master</span>
          </Link>
        </div>
        <div className="relative max-w-md space-y-6">
          <h2 className="text-balance text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">
            {t('app.tagline')}
          </h2>
          <p className="text-white/75">{t('app.description')}</p>
          <ul className="space-y-3">
            {highlights.map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm">
                <span className="grid size-5 place-items-center rounded-full bg-white/15">
                  <Check className="size-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">© {new Date().getFullYear()} QR Master</p>
      </aside>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" /> {t('common.back')}
          </Link>
          <div className="flex items-center gap-1">
            <LocaleToggle />
            <ThemeToggle />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 pb-12 sm:px-6">
          <div className="w-full max-w-md animate-fade-up">
            <div className="mb-8 lg:hidden">
              <BrandLink />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
            {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
            <div className="mt-7">{children}</div>
            {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
