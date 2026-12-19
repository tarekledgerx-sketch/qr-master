'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { normalizeDesign } from '@qrmaster/core';
import { renderQrSvg, type RenderedQr } from '@qrmaster/qr-engine';
import type { QrDesign } from '@qrmaster/types';
import { cn } from '@qrmaster/ui';
import { useI18n } from '@/lib/i18n';

export interface QrRenderState {
  rendered: RenderedQr | null;
  error: string | null;
}

/** Renders a QR payload with the given design into a memoised SVG state. */
export function useQrRender(payload: string, design: Partial<QrDesign> | null | undefined): QrRenderState {
  const designKey = JSON.stringify(design ?? {});
  return React.useMemo<QrRenderState>(() => {
    if (!payload) return { rendered: null, error: null };
    try {
      return { rendered: renderQrSvg(payload, JSON.parse(designKey) as QrDesign), error: null };
    } catch (error) {
      return { rendered: null, error: error instanceof Error ? error.message : 'render failed' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, designKey]);
}

export function QrPreview({
  payload,
  design,
  className,
  rounded = true,
  onRender,
}: {
  payload: string;
  design: Partial<QrDesign> | null | undefined;
  className?: string;
  rounded?: boolean;
  onRender?: (state: QrRenderState) => void;
}) {
  const { t } = useI18n();
  const state = useQrRender(payload, design);

  React.useEffect(() => {
    onRender?.(state);
  }, [state, onRender]);

  if (state.error) {
    return (
      <div
        className={cn(
          'flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-destructive/40 bg-destructive/5 p-6 text-center text-sm text-destructive',
          className,
        )}
      >
        <AlertCircle className="size-5" />
        <span className="font-medium">{t('gen.preview.error')}</span>
        <span className="text-xs opacity-80">{state.error}</span>
      </div>
    );
  }

  if (!state.rendered) {
    return (
      <div
        className={cn(
          'flex aspect-square w-full items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground',
          className,
        )}
      >
        {t('gen.preview')}
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={t('gen.preview')}
      className={cn('qr-preview w-full [&_svg]:h-auto [&_svg]:w-full', rounded && '[&_svg]:rounded-xl', className)}
      dangerouslySetInnerHTML={{ __html: state.rendered.svg }}
    />
  );
}

/** Normalises a design for storage/export. */
export function safeDesign(design: Partial<QrDesign>): QrDesign {
  return normalizeDesign(design);
}
