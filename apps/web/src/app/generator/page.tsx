'use client';

import * as React from 'react';
import Link from 'next/link';
import { QrCode, ScanLine } from 'lucide-react';
import { QR_CONTENT_TYPES } from '@qrmaster/types';
import type { QrContentType, QrMode } from '@qrmaster/types';
import { Badge, Skeleton } from '@qrmaster/ui';
import { Generator } from '@/components/generator';
import { PublicShell } from '@/components/public-shell';
import { useI18n } from '@/lib/i18n';
import { useQueryParams } from '@/lib/use-query';

export default function GeneratorPage() {
  const { t } = useI18n();
  const params = useQueryParams();

  const typeParam = params?.get('type') ?? null;
  const initialType =
    typeParam && (QR_CONTENT_TYPES as readonly string[]).includes(typeParam)
      ? (typeParam as QrContentType)
      : undefined;
  const initialMode: QrMode | undefined = params?.get('mode') === 'dynamic' ? 'dynamic' : undefined;

  return (
    <PublicShell>
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="bg-grid absolute inset-0" />
          <div className="absolute -top-32 start-1/3 size-[26rem] rounded-full bg-brand-500/15 blur-3xl" />
        </div>
        <div className="container-page py-10 sm:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              <QrCode className="size-3.5" /> {t('nav.generator')}
            </Badge>
            <Badge variant="outline">
              <ScanLine className="size-3.5" /> 14 {t('landing.stats.types')}
            </Badge>
          </div>
          <h1 className="mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t('gen.title')}
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">{t('gen.subtitle')}</p>
        </div>
      </section>

      <section className="container-page py-8 sm:py-10">
        {params === null ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-5">
              <Skeleton className="h-40 w-full rounded-2xl" />
              <Skeleton className="h-96 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-[540px] w-full rounded-2xl" />
          </div>
        ) : (
          <Generator
            key={`${initialType ?? 'url'}-${initialMode ?? 'static'}`}
            initialType={initialType}
            initialMode={initialMode}
          />
        )}

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link href="/scanner" className="font-medium text-primary hover:underline">
            {t('scan.title')}
          </Link>
          <Link href="/pricing" className="font-medium text-primary hover:underline">
            {t('nav.pricing')}
          </Link>
          <Link href="/dashboard" className="font-medium text-primary hover:underline">
            {t('common.dashboard')}
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
