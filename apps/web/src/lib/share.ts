import { downloadBlob, svgToPngBlob } from '@qrmaster/qr-engine/raster';

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded';

export interface ShareQrOptions {
  filename: string;
  title: string;
  /** Optional extra text, e.g. the dynamic short link or destination. */
  text?: string;
}

/**
 * Shares a PNG through the native Web Share sheet when the browser supports
 * file sharing (Android, iOS, some desktop browsers). Returns `'download'` when
 * file sharing is unavailable or fails so callers can fall back to a download.
 */
export async function shareQrImage(
  blob: Blob,
  options: ShareQrOptions,
): Promise<'shared' | 'cancelled' | 'download'> {
  if (typeof navigator === 'undefined' || typeof File === 'undefined') return 'download';
  const file = new File([blob], options.filename, { type: blob.type || 'image/png' });

  if (typeof navigator.share === 'function') {
    let canShareFile = false;
    try {
      canShareFile =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }
    if (canShareFile) {
      try {
        await navigator.share({
          files: [file],
          title: options.title,
          ...(options.text ? { text: options.text } : {}),
        });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
        return 'download';
      }
    }
  }
  return 'download';
}

/** Rasterises the rendered QR SVG and shares it (or downloads it as a fallback). */
export async function shareQrFromSvg(
  svg: string,
  width: number,
  height: number,
  options: ShareQrOptions,
  scale = 1,
): Promise<ShareOutcome> {
  const blob = await svgToPngBlob(svg, width, height, scale);
  const outcome = await shareQrImage(blob, options);
  if (outcome === 'download') {
    downloadBlob(blob, options.filename);
    return 'downloaded';
  }
  return outcome;
}
