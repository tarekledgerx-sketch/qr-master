'use client';

import * as React from 'react';
import { QrCode } from 'lucide-react';
import { renderQrSvg } from '@qrmaster/qr-engine';
import type { QrCodeRecord } from '@qrmaster/types';
import { shortLinkFor as shortLinkForCode } from '@/lib/config';

/** Payload actually encoded by a code (dynamic codes encode their short link). */
export function effectivePayload(code: QrCodeRecord): string {
  if (code.mode === 'dynamic') {
    return code.shortCode ? shortLinkForCode(code.shortCode) : code.payload;
  }
  return code.payload;
}

/** Tiny, logo-free QR thumbnail used in tables and lists. */
export function QrThumb({ code, size = 44 }: { code: QrCodeRecord; size?: number }) {
  const svg = React.useMemo(() => {
    try {
      return renderQrSvg(effectivePayload(code), {
        ...code.design,
        logoDataUrl: null,
        frame: 'none',
        transparentBg: false,
        bgColor: '#ffffff',
        size: 256,
        margin: 2,
        errorCorrectionLevel: 'L',
        useGradient: false,
        fgColor: '#0f172a',
        dotStyle: 'square',
        cornerStyle: 'square',
        eyeStyle: 'square',
      }).svg;
    } catch {
      return '';
    }
  }, [code]);

  if (!svg) {
    return (
      <span className="grid place-items-center rounded-lg bg-muted text-muted-foreground" style={{ width: size, height: size }}>
        <QrCode className="size-4" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="block shrink-0 overflow-hidden rounded-lg border border-border/60 bg-white [&_svg]:block [&_svg]:size-full"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
