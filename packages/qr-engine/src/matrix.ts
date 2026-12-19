import QRCode from 'qrcode';
import type { ErrorCorrectionLevel } from '@qrmaster/types';

export interface QrMatrix {
  /** Number of modules per side (without quiet zone) */
  size: number;
  /** Row-major boolean matrix, true = dark module */
  modules: boolean[][];
  version: number;
}

/**
 * Builds the QR module matrix. Throws a descriptive error when the payload
 * cannot fit into a QR symbol at the requested error correction level.
 */
export function createQrMatrix(text: string, ecc: ErrorCorrectionLevel = 'M'): QrMatrix {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('QR content is empty');
  }
  let symbol: QRCode.QRCode;
  try {
    symbol = QRCode.create(text, { errorCorrectionLevel: ecc });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to encode QR content: ${detail}`);
  }
  const size = symbol.modules.size;
  const modules: boolean[][] = [];
  for (let r = 0; r < size; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      row.push(Boolean(symbol.modules.get(r, c)));
    }
    modules.push(row);
  }
  return { size, modules, version: symbol.version };
}
