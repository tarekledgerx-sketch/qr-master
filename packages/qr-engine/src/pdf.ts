import type { RenderedQr } from './svg';
import { svgToPngDataUrl } from './raster';

export interface PdfExportOptions {
  title?: string;
  /** Short link or destination printed under the code */
  caption?: string;
  locale?: 'en' | 'ar';
}

const PX_PER_MM = 8;
const FONT_STACK = '"Segoe UI", "Noto Sans Arabic", "Tahoma", "Arial", sans-serif';

/** True when the string contains right-to-left script characters (e.g. Arabic). */
export function isRtlText(text: string): boolean {
  return /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/**
 * Word-wraps text to `maxWidth` using the supplied measure function, caps it at
 * `maxLines`, and ellipsizes the overflow. Kept pure so it can be unit-tested.
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (value: string) => number,
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const ellipsize = (value: string): string => {
    if (measure(value) <= maxWidth) return value;
    let trimmed = value;
    while (trimmed.length > 1 && measure(trimmed + '…') > maxWidth) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    return `${trimmed}…`;
  };

  if (lines.length <= maxLines) return lines.map(ellipsize);

  const kept = lines.slice(0, maxLines);
  const consumedWords = kept.slice(0, Math.max(maxLines - 1, 0)).reduce((count, line) => {
    return count + line.split(' ').length;
  }, 0);
  const rest = words.slice(consumedWords).join(' ');
  kept[maxLines - 1] = ellipsize(rest);
  return kept;
}

interface TextLabelOptions {
  fontSizePt: number;
  fontWeight: number;
  color: string;
  maxWidthMm: number;
  maxLines: number;
  lineHeight: number;
}

interface RenderedLabel {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

/**
 * Rasterises a text label through the browser canvas so Arabic and other
 * complex scripts are shaped and ordered correctly (jsPDF's built-in
 * Helvetica font only covers WinAnsi/Latin characters and garbles Arabic).
 */
function renderTextLabel(text: string, options: TextLabelOptions): RenderedLabel | null {
  if (typeof document === 'undefined') return null;
  const value = text.trim();
  if (!value) return null;

  const fontSizePx = options.fontSizePt * 0.352778 * PX_PER_MM;
  const lineHeightPx = Math.ceil(fontSizePx * options.lineHeight);
  const maxWidthPx = options.maxWidthMm * PX_PER_MM;
  const font = `${options.fontWeight} ${fontSizePx}px ${FONT_STACK}`;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) return null;
  measureCtx.font = font;
  const lines = wrapTextLines(value, maxWidthPx, options.maxLines, (line) =>
    measureCtx.measureText(line).width,
  );
  if (lines.length === 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(maxWidthPx);
  canvas.height = Math.ceil(lines.length * lineHeightPx);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.font = font;
  ctx.fillStyle = options.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = isRtlText(value) ? 'rtl' : 'ltr';
  lines.forEach((line, index) => {
    ctx.fillText(line, canvas.width / 2, lineHeightPx * (index + 0.5));
  });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthMm: options.maxWidthMm,
    heightMm: canvas.height / PX_PER_MM,
  };
}

/**
 * Builds an A4 print sheet (mm) with the QR centred, a title, a caption and
 * crop marks. Uses jsPDF loaded on demand to keep the main bundle lean.
 */
export async function exportQrPdf(rendered: RenderedQr, options: PdfExportOptions = {}): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = 210;
  const pageH = 297;

  // Rasterise at 2x for crisp print output.
  const png = await svgToPngDataUrl(rendered.svg, rendered.width, rendered.height, 2);

  const boxW = 130;
  const boxH = (rendered.height / rendered.width) * boxW;
  const x = (pageW - boxW) / 2;
  const y = Math.max(40, (pageH - boxH) / 2 - 10);

  if (options.title) {
    const title = renderTextLabel(options.title.slice(0, 120), {
      fontSizePt: 18,
      fontWeight: 700,
      color: '#0f172a',
      maxWidthMm: 180,
      maxLines: 2,
      lineHeight: 1.25,
    });
    if (title) {
      doc.addImage(title.dataUrl, 'PNG', (pageW - title.widthMm) / 2, 12, title.widthMm, title.heightMm);
    }
  }

  doc.addImage(png, 'PNG', x, y, boxW, boxH);

  if (options.caption) {
    const caption = renderTextLabel(options.caption.slice(0, 200), {
      fontSizePt: 10,
      fontWeight: 500,
      color: '#64748b',
      maxWidthMm: 170,
      maxLines: 2,
      lineHeight: 1.3,
    });
    if (caption) {
      doc.addImage(
        caption.dataUrl,
        'PNG',
        (pageW - caption.widthMm) / 2,
        y + boxH + 6,
        caption.widthMm,
        caption.heightMm,
      );
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Generated with QR Master', pageW / 2, pageH - 12, { align: 'center' });

  // Crop marks in the corners of the QR area
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  const mark = 5;
  const gap = 2;
  const corners: Array<[number, number, number, number]> = [
    [x - gap, y - gap, -1, -1],
    [x + boxW + gap, y - gap, 1, -1],
    [x - gap, y + boxH + gap, -1, 1],
    [x + boxW + gap, y + boxH + gap, 1, 1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    doc.line(cx, cy, cx + dx * mark, cy);
    doc.line(cx, cy, cx, cy + dy * mark);
  }

  return doc.output('blob');
}
