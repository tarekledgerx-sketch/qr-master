/**
 * Browser-only raster export helpers. Imported lazily by the UI so server and
 * test environments never touch DOM APIs.
 */

export function sanitizeFilename(name: string, fallback = 'qr-master'): string {
  const cleaned = (name || '')
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
  return cleaned || fallback;
}

function loadSvgImage(svg: string): Promise<{ image: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve({ image, revoke: () => URL.revokeObjectURL(url) });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not rasterise the QR image'));
    };
    image.src = url;
  });
}

/** Rasterises the rendered SVG to a PNG blob at `width` x `height` CSS pixels * scale. */
export async function svgToPngBlob(
  svg: string,
  width: number,
  height: number,
  scale = 1,
): Promise<Blob> {
  const { image, revoke } = await loadSvgImage(svg);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed');
    return blob;
  } finally {
    revoke();
  }
}

export async function svgToPngDataUrl(
  svg: string,
  width: number,
  height: number,
  scale = 1,
): Promise<string> {
  const blob = await svgToPngBlob(svg, width, height, scale);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read PNG data'));
    reader.readAsDataURL(blob);
  });
}

/** Triggers a browser download for a Blob or string. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

/** Reads a user-selected image file as a data URL after validating type and size. */
export function readImageFile(
  file: File,
  options: { maxBytes?: number; allowed?: string[] } = {},
): Promise<string> {
  const maxBytes = options.maxBytes ?? 1024 * 1024;
  const allowed = options.allowed ?? ['image/png', 'image/jpeg', 'image/webp'];
  return new Promise((resolve, reject) => {
    if (!allowed.includes(file.type)) {
      reject(new Error('validation.fileType'));
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error('validation.fileSize'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('error.generic'));
    reader.readAsDataURL(file);
  });
}
