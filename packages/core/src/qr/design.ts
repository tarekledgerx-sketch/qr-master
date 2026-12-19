import type { QrDesign } from '@qrmaster/types';

export const DEFAULT_DESIGN: QrDesign = {
  fgColor: '#0f172a',
  bgColor: '#ffffff',
  transparentBg: false,
  useGradient: false,
  gradientColor: '#6366f1',
  gradientType: 'linear',
  dotStyle: 'rounded',
  cornerStyle: 'rounded',
  eyeStyle: 'rounded',
  logoDataUrl: null,
  logoSize: 0.2,
  frame: 'none',
  label: '',
  ctaText: '',
  size: 1024,
  margin: 4,
  errorCorrectionLevel: 'M',
};

export interface QrTemplate {
  id: string;
  nameKey: string;
  design: Partial<QrDesign>;
}

/** Curated starting points — all tuned to keep contrast scannable. */
export const QR_TEMPLATES: QrTemplate[] = [
  {
    id: 'classic',
    nameKey: 'gen.design.template.classic',
    design: {
      fgColor: '#0f172a',
      bgColor: '#ffffff',
      useGradient: false,
      dotStyle: 'square',
      cornerStyle: 'square',
      eyeStyle: 'square',
      frame: 'none',
    },
  },
  {
    id: 'minimal',
    nameKey: 'gen.design.template.minimal',
    design: {
      fgColor: '#111827',
      bgColor: '#fafafa',
      useGradient: false,
      dotStyle: 'rounded',
      cornerStyle: 'rounded',
      eyeStyle: 'rounded',
      frame: 'simple',
    },
  },
  {
    id: 'midnight',
    nameKey: 'gen.design.template.midnight',
    design: {
      fgColor: '#1e1b4b',
      bgColor: '#eef2ff',
      useGradient: true,
      gradientColor: '#4f46e5',
      gradientType: 'linear',
      dotStyle: 'rounded',
      cornerStyle: 'rounded',
      eyeStyle: 'rounded',
      frame: 'rounded',
    },
  },
  {
    id: 'ocean',
    nameKey: 'gen.design.template.ocean',
    design: {
      fgColor: '#0e7490',
      bgColor: '#ffffff',
      useGradient: true,
      gradientColor: '#1d4ed8',
      gradientType: 'linear',
      dotStyle: 'classy',
      cornerStyle: 'extra-rounded',
      eyeStyle: 'circle',
      frame: 'none',
    },
  },
  {
    id: 'sunset',
    nameKey: 'gen.design.template.sunset',
    design: {
      fgColor: '#c2410c',
      bgColor: '#fffbf5',
      useGradient: true,
      gradientColor: '#be185d',
      gradientType: 'radial',
      dotStyle: 'dots',
      cornerStyle: 'dot',
      eyeStyle: 'leaf',
      frame: 'none',
    },
  },
  {
    id: 'forest',
    nameKey: 'gen.design.template.forest',
    design: {
      fgColor: '#166534',
      bgColor: '#f0fdf4',
      useGradient: true,
      gradientColor: '#15803d',
      gradientType: 'linear',
      dotStyle: 'diamond',
      cornerStyle: 'rounded',
      eyeStyle: 'leaf',
      frame: 'none',
    },
  },
];

export const QR_SIZE_PRESETS = [
  { id: 'web', label: 'Web / social', size: 512 },
  { id: 'print-sm', label: 'Print — 5 cm', size: 1024 },
  { id: 'print-lg', label: 'Print — 20 cm', size: 2048 },
  { id: 'billboard', label: 'Large format', size: 4096 },
] as const;

/* ------------------------------- Color utils ------------------------------- */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parses #rgb, #rrggbb (with or without #). Returns null for invalid input. */
export function parseHexColor(input: string): Rgb | null {
  if (typeof input !== 'string') return null;
  let hex = input.trim().replace(/^#/, '');
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

export function isHexColor(input: string): boolean {
  return parseHexColor(input) !== null;
}

function channelToLinear(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** WCAG 2.1 relative luminance. */
export function relativeLuminance(color: string | Rgb): number {
  const rgb = typeof color === 'string' ? parseHexColor(color) : color;
  if (!rgb) return 0;
  return (
    0.2126 * channelToLinear(rgb.r) + 0.7152 * channelToLinear(rgb.g) + 0.0722 * channelToLinear(rgb.b)
  );
}

/** WCAG contrast ratio between two hex colors (1 – 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/* --------------------------- Scannability checks --------------------------- */

export type DesignIssueSeverity = 'error' | 'warning' | 'info';

export interface DesignIssue {
  code:
    | 'low_contrast'
    | 'inverted_colors'
    | 'logo_too_large'
    | 'logo_low_ecc'
    | 'small_size'
    | 'tiny_margin'
    | 'sparse_dots'
    | 'transparent_on_light'
    | 'gradient_low_contrast';
  severity: DesignIssueSeverity;
  /** i18n message key, resolved by the UI. */
  messageKey: string;
}

export interface DesignEvaluation {
  ok: boolean;
  contrast: number;
  issues: DesignIssue[];
}

/**
 * Heuristic scannability review. Not a substitute for printing a test copy,
 * but it catches the mistakes that break QR codes in practice.
 */
export function evaluateDesign(design: QrDesign): DesignEvaluation {
  const issues: DesignIssue[] = [];
  const bg = design.transparentBg ? '#ffffff' : design.bgColor;
  const contrast = contrastRatio(design.fgColor, bg);

  if (contrast < 3) {
    issues.push({ code: 'low_contrast', severity: 'error', messageKey: 'design.issue.lowContrast' });
  } else if (contrast < 4.5) {
    issues.push({
      code: 'low_contrast',
      severity: 'warning',
      messageKey: 'design.issue.mediumContrast',
    });
  }

  if (relativeLuminance(design.fgColor) > relativeLuminance(bg)) {
    issues.push({
      code: 'inverted_colors',
      severity: 'warning',
      messageKey: 'design.issue.inverted',
    });
  }

  if (design.useGradient) {
    const gradientContrast = Math.min(contrastRatio(design.fgColor, bg), contrastRatio(design.gradientColor, bg));
    if (gradientContrast < 3) {
      issues.push({
        code: 'gradient_low_contrast',
        severity: 'warning',
        messageKey: 'design.issue.gradientContrast',
      });
    }
  }

  if (design.logoDataUrl && design.logoSize > 0.25 && design.errorCorrectionLevel !== 'H') {
    issues.push({
      code: 'logo_low_ecc',
      severity: 'warning',
      messageKey: 'design.issue.logoEcc',
    });
  }

  if (design.logoDataUrl && design.logoSize > 0.3) {
    issues.push({
      code: 'logo_too_large',
      severity: 'error',
      messageKey: 'design.issue.logoTooLarge',
    });
  }

  if (design.size < 256) {
    issues.push({ code: 'small_size', severity: 'warning', messageKey: 'design.issue.smallSize' });
  }

  if (design.margin < 2) {
    issues.push({ code: 'tiny_margin', severity: 'warning', messageKey: 'design.issue.tinyMargin' });
  }

  if (design.dotStyle === 'dots' && design.size < 512) {
    issues.push({ code: 'sparse_dots', severity: 'info', messageKey: 'design.issue.sparseDots' });
  }

  if (design.transparentBg && relativeLuminance(design.fgColor) < 0.5) {
    issues.push({
      code: 'transparent_on_light',
      severity: 'info',
      messageKey: 'design.issue.transparentBg',
    });
  }

  return {
    ok: !issues.some((i) => i.severity === 'error'),
    contrast: Math.round(contrast * 100) / 100,
    issues,
  };
}

/** Clamps a design to values the renderer can safely handle. */
export function normalizeDesign(design: Partial<QrDesign> | null | undefined): QrDesign {
  const merged = { ...DEFAULT_DESIGN, ...(design ?? {}) };
  return {
    ...merged,
    fgColor: isHexColor(merged.fgColor) ? merged.fgColor : DEFAULT_DESIGN.fgColor,
    bgColor: isHexColor(merged.bgColor) ? merged.bgColor : DEFAULT_DESIGN.bgColor,
    gradientColor: isHexColor(merged.gradientColor) ? merged.gradientColor : DEFAULT_DESIGN.gradientColor,
    size: Math.min(4096, Math.max(128, Math.round(merged.size))),
    margin: Math.min(10, Math.max(0, Math.round(merged.margin))),
    logoSize: Math.min(0.3, Math.max(0.1, merged.logoSize)),
    label: typeof merged.label === 'string' ? merged.label.slice(0, 60) : '',
    ctaText: typeof merged.ctaText === 'string' ? merged.ctaText.slice(0, 40) : '',
  };
}
