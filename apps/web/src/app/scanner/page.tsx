'use client';

import * as React from 'react';
import Link from 'next/link';
import { ScanLine, ShieldCheck } from 'lucide-react';
import { Badge } from '@qrmaster/ui';
import { PublicShell } from '@/components/public-shell';
import { ScannerView } from '@/components/scanner-view';
import { useI18n } from '@/lib/i18n';

export default function ScannerPage() {
  const { t } = useI18n();
  return (
    <PublicShell>
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="bg-grid absolute inset-0" />
          <div className="absolute -top-32 end-1/4 size-[24rem] rounded-full bg-emerald-500/15 blur-3xl" />
        </div>
        <div className="container-page py-10 sm:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              <ScanLine className="size-3.5" /> {t('nav.scanner')}
            </Badge>
            <Badge variant="outline">
              <ShieldCheck className="size-3.5" /> {t('scan.openWarning')}
            </Badge>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('scan.title')}</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">{t('scan.subtitle')}</p>
        </div>
      </section>

      <section className="container-page py-8 sm:py-10">
        <ScannerView />
        <p className="mt-8 text-center text-sm text-muted-foreground">
          <Link href="/generator" className="font-medium text-primary hover:underline">
            {t('gen.title')}
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
