import type { RenderedQr } from './svg';
import { svgToPngDataUrl } from './raster';

export interface PdfExportOptions {
  title?: string;
  /** Short link or destination printed under the code */
  caption?: string;
  locale?: 'en' | 'ar';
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
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(options.title.slice(0, 80), pageW / 2, 24, { align: 'center' });
  }

  doc.addImage(png, 'PNG', x, y, boxW, boxH);

  if (options.caption) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(options.caption.slice(0, 120), pageW / 2, y + boxH + 10, { align: 'center' });
  }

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
