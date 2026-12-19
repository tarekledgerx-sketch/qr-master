export * from './matrix';
export * from './svg';
export type { PdfExportOptions } from './pdf';

/**
 * Heavy / browser-only helpers are exported explicitly so tree-shaking keeps
 * jsPDF out of the initial bundle:
 *   import { exportQrPdf } from '@qrmaster/qr-engine/pdf';
 *   import { svgToPngBlob } from '@qrmaster/qr-engine/raster';
 */
