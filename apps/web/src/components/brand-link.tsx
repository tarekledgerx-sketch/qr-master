'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { QrMark } from './brand';
import { cn } from '@qrmaster/ui';

export function BrandLink({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <Link href="/" className={cn('group inline-flex items-center gap-2.5', className)} aria-label={t('app.name')}>
      <QrMark className="size-9 transition-transform duration-300 group-hover:rotate-3 group-hover:scale-105" />
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight">
          QR <span className="gradient-text">Master</span>
        </span>
      )}
    </Link>
  );
}
