import { normalizeDesign } from '@qrmaster/core';
import type { QrDesign } from '@qrmaster/types';
import { createQrMatrix } from './matrix';

export interface RenderedQr {
  svg: string;
  width: number;
  height: number;
  /** Modules per side including quiet zone */
  moduleCount: number;
  version: number;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const SAFE_LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

function isFinderModule(r: number, c: number, size: number): boolean {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= size - 7;
  const inBottomLeft = r >= size - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function cornerRadius(corner: QrDesign['cornerStyle'], cell: number): number {
  switch (corner) {
    case 'square':
      return cell * 0.04;
    case 'rounded':
      return cell * 0.28;
    case 'extra-rounded':
      return cell * 0.48;
    case 'dot':
      return cell * 0.5;
    default:
      return cell * 0.28;
  }
}

function roundedRect(x: number, y: number, w: number, h: number, rx: number): string {
  const r = Math.min(rx, w / 2, h / 2);
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(r)}" ry="${fmt(r)}"/>`;
}

/** Leaf shape with two rounded corners (top-right and bottom-left). */
function leafPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h / 2);
  return (
    `M${fmt(x)} ${fmt(y)}H${fmt(x + w - rr)}A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x + w)} ${fmt(y + rr)}` +
    `V${fmt(y + h)}H${fmt(x + rr)}A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x)} ${fmt(y + h - rr)}Z`
  );
}

function moduleShape(
  style: QrDesign['dotStyle'],
  corner: QrDesign['cornerStyle'],
  x: number,
  y: number,
  cell: number,
): string {
  switch (style) {
    case 'dots': {
      const r = cell * 0.46;
      return `<circle cx="${fmt(x + cell / 2)}" cy="${fmt(y + cell / 2)}" r="${fmt(r)}"/>`;
    }
    case 'diamond': {
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      const a = cell * 0.5;
      const b = cell * 0.04;
      return `<path d="M${fmt(cx)} ${fmt(y + b)}L${fmt(x + cell - b)} ${fmt(cy)}L${fmt(cx)} ${fmt(y + cell - b)}L${fmt(x + b)} ${fmt(cy)}Z"/>`;
    }
    case 'classy':
      return `<path d="${leafPath(x, y, cell, cell, cell * 0.5)}"/>`;
    case 'rounded': {
      const rr = corner === 'dot' ? cell * 0.5 : cornerRadius(corner, cell);
      const inset = cell * 0.03;
      return roundedRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2, rr);
    }
    case 'square':
    default:
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cell)}" height="${fmt(cell)}"/>`;
  }
}

function eyeShape(
  style: QrDesign['eyeStyle'],
  x: number,
  y: number,
  size: number,
  cutColor: string,
): string {
  const u = size / 7;
  const parts: string[] = [];
  const cut = cutColor;
  switch (style) {
    case 'circle': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      parts.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(size / 2)}"/>`);
      parts.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(size * 5 / 14)}" fill="${cut}"/>`);
      parts.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(size * 3 / 14)}"/>`);
      break;
    }
    case 'rounded': {
      parts.push(roundedRect(x, y, size, size, size * 0.22));
      parts.push(
        roundedRect(x + u, y + u, size - u * 2, size - u * 2, size * 0.16).replace(
          '/>',
          ` fill="${cut}"/>`,
        ),
      );
      parts.push(roundedRect(x + u * 2, y + u * 2, u * 3, u * 3, size * 0.1));
      break;
    }
    case 'leaf': {
      parts.push(`<path d="${leafPath(x, y, size, size, size * 0.5)}"/>`);
      parts.push(
        `<path d="${leafPath(x + u, y + u, size - u * 2, size - u * 2, (size - u * 2) * 0.5)}" fill="${cut}"/>`,
      );
      parts.push(`<path d="${leafPath(x + u * 2, y + u * 2, u * 3, u * 3, u * 1.5)}"/>`);
      break;
    }
    case 'square':
    default: {
      parts.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(size)}" height="${fmt(size)}"/>`);
      parts.push(
        `<rect x="${fmt(x + u)}" y="${fmt(y + u)}" width="${fmt(size - u * 2)}" height="${fmt(size - u * 2)}" fill="${cut}"/>`,
      );
      parts.push(
        `<rect x="${fmt(x + u * 2)}" y="${fmt(y + u * 2)}" width="${fmt(u * 3)}" height="${fmt(u * 3)}"/>`,
      );
      break;
    }
  }
  return `<g>${parts.join('')}</g>`;
}

/**
 * Renders a complete QR as a standalone SVG string, including optional
 * gradient, custom eyes, centre logo, frame, label and call-to-action.
 */
export function renderQrSvg(text: string, designInput: Partial<QrDesign> | null | undefined): RenderedQr {
  const design = normalizeDesign(designInput);
  const matrix = createQrMatrix(text, design.errorCorrectionLevel);

  const W = design.size;
  const frame = design.frame;
  const hasBar = frame === 'bottom-label' || frame === 'top-label';
  const barH = hasBar ? Math.round(W * 0.2) : 0;
  const width = W;
  const height = W + barH;

  const pad = frame === 'none' ? 0 : Math.round(W * 0.05);
  const qrSide = W - pad * 2;
  const moduleCount = matrix.size + design.margin * 2;
  const cell = qrSide / moduleCount;
  const offsetX = pad;
  const offsetY = pad + (frame === 'top-label' ? barH : 0);

  const bg = design.transparentBg ? null : design.bgColor;
  const paint = design.useGradient ? 'url(#qrm-grad)' : design.fgColor;

  /* ------------------------------- defs -------------------------------- */
  const defs: string[] = [];
  if (design.useGradient) {
    const stops = `<stop offset="0%" stop-color="${design.fgColor}"/><stop offset="100%" stop-color="${design.gradientColor}"/>`;
    defs.push(
      design.gradientType === 'radial'
        ? `<radialGradient id="qrm-grad" cx="50%" cy="50%" r="65%">${stops}</radialGradient>`
        : `<linearGradient id="qrm-grad" x1="0%" y1="0%" x2="100%" y2="100%">${stops}</linearGradient>`,
    );
  }
  if (design.logoDataUrl && SAFE_LOGO.test(design.logoDataUrl)) {
    const plate = qrSide * design.logoSize * 1.2;
    defs.push(
      `<clipPath id="qrm-logo-clip"><rect x="${fmt(offsetX + qrSide / 2 - plate / 2)}" y="${fmt(offsetY + qrSide / 2 - plate / 2)}" width="${fmt(plate)}" height="${fmt(plate)}" rx="${fmt(plate * 0.14)}"/></clipPath>`,
    );
  }

  /* ----------------------------- background ----------------------------- */
  const background = bg
    ? `<rect width="${fmt(width)}" height="${fmt(height)}" fill="${bg}"/>`
    : frame !== 'none'
      ? `<rect width="${fmt(width)}" height="${fmt(height)}" fill="${design.bgColor}"/>`
      : '';

  /* ------------------------------ modules ------------------------------- */
  const modules: string[] = [];
  for (let r = 0; r < matrix.size; r += 1) {
    for (let c = 0; c < matrix.size; c += 1) {
      if (!matrix.modules[r]![c]) continue;
      if (isFinderModule(r, c, matrix.size)) continue;
      const x = offsetX + (c + design.margin) * cell;
      const y = offsetY + (r + design.margin) * cell;
      modules.push(moduleShape(design.dotStyle, design.cornerStyle, x, y, cell));
    }
  }

  /* -------------------------------- eyes -------------------------------- */
  const eyes: string[] = [];
  const eyePositions: Array<[number, number]> = [
    [0, 0],
    [0, matrix.size - 7],
    [matrix.size - 7, 0],
  ];
  for (const [er, ec] of eyePositions) {
    const ex = offsetX + (ec + design.margin) * cell;
    const ey = offsetY + (er + design.margin) * cell;
    eyes.push(eyeShape(design.eyeStyle, ex, ey, cell * 7, design.bgColor));
  }

  /* -------------------------------- logo -------------------------------- */
  let logo = '';
  if (design.logoDataUrl && SAFE_LOGO.test(design.logoDataUrl)) {
    const plate = qrSide * design.logoSize * 1.2;
    const inner = qrSide * design.logoSize;
    const px = offsetX + qrSide / 2 - plate / 2;
    const py = offsetY + qrSide / 2 - plate / 2;
    const ix = offsetX + qrSide / 2 - inner / 2;
    const iy = offsetY + qrSide / 2 - inner / 2;
    logo =
      `<rect x="${fmt(px)}" y="${fmt(py)}" width="${fmt(plate)}" height="${fmt(plate)}" rx="${fmt(plate * 0.14)}" fill="${design.bgColor}"/>` +
      `<image href="${design.logoDataUrl}" x="${fmt(ix)}" y="${fmt(iy)}" width="${fmt(inner)}" height="${fmt(inner)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qrm-logo-clip)"/>`;
  }

  /* ------------------------------- frames ------------------------------- */
  let frameMarkup = '';
  const frameInset = Math.max(1, W * 0.012);
  const stroke = Math.max(1, W * 0.007);
  if (frame === 'simple') {
    frameMarkup = `<rect x="${fmt(frameInset)}" y="${fmt(frameInset)}" width="${fmt(W - frameInset * 2)}" height="${fmt(W - frameInset * 2)}" fill="none" stroke="${design.fgColor}" stroke-width="${fmt(stroke)}"/>`;
  } else if (frame === 'rounded') {
    frameMarkup = `<rect x="${fmt(frameInset)}" y="${fmt(frameInset)}" width="${fmt(W - frameInset * 2)}" height="${fmt(W - frameInset * 2)}" rx="${fmt(W * 0.06)}" fill="none" stroke="${design.fgColor}" stroke-width="${fmt(stroke)}"/>`;
  }

  const labelText = (design.label || design.ctaText || '').trim();
  let textMarkup = '';
  if (hasBar && labelText) {
    const barY = frame === 'top-label' ? 0 : W;
    const fontSize = barH * 0.42;
    textMarkup =
      `<rect x="0" y="${fmt(barY)}" width="${fmt(W)}" height="${fmt(barH)}" fill="${design.fgColor}"/>` +
      `<text x="${fmt(W / 2)}" y="${fmt(barY + barH / 2)}" fill="${design.bgColor}" font-family="Inter, 'Segoe UI', 'Noto Sans Arabic', 'Tahoma', sans-serif" font-size="${fmt(fontSize)}" font-weight="700" text-anchor="middle" dominant-baseline="central">${escapeXml(labelText)}</text>`;
  } else if (frame === 'badge' && labelText) {
    const badgeW = W * 0.82;
    const badgeH = W * 0.15;
    const bx = (W - badgeW) / 2;
    const by = W - badgeH * 1.18;
    textMarkup =
      `<rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(badgeW)}" height="${fmt(badgeH)}" rx="${fmt(badgeH / 2)}" fill="${design.fgColor}"/>` +
      `<text x="${fmt(W / 2)}" y="${fmt(by + badgeH / 2)}" fill="${design.bgColor}" font-family="Inter, 'Segoe UI', 'Noto Sans Arabic', 'Tahoma', sans-serif" font-size="${fmt(badgeH * 0.44)}" font-weight="700" text-anchor="middle" dominant-baseline="central">${escapeXml(labelText)}</text>`;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR code">` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    background +
    `<g fill="${paint}">${modules.join('')}</g>` +
    `<g fill="${paint}">${eyes.join('')}</g>` +
    logo +
    frameMarkup +
    textMarkup +
    `</svg>`;

  return { svg, width, height, moduleCount, version: matrix.version };
}
