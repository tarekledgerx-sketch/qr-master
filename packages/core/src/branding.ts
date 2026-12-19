/**
 * Platform branding tokens. Colors are stored as `#rrggbb` strings in
 * `platform_settings` and applied to the CSS custom properties used by the
 * shared UI (primary buttons, focus rings, accent tints and brand gradients).
 */

export interface BrandingColors {
  primary: string;
  accent: string;
  gradientFrom: string;
  gradientTo: string;
}

export const DEFAULT_BRANDING: BrandingColors = {
  primary: '#6366f1',
  accent: '#8b5cf6',
  gradientFrom: '#6366f1',
  gradientTo: '#d946ef',
};

export const BRANDING_PRESETS: Array<{ id: string; colors: BrandingColors }> = [
  { id: 'indigo', colors: { primary: '#6366f1', accent: '#8b5cf6', gradientFrom: '#6366f1', gradientTo: '#d946ef' } },
  { id: 'emerald', colors: { primary: '#10b981', accent: '#14b8a6', gradientFrom: '#059669', gradientTo: '#22d3ee' } },
  { id: 'rose', colors: { primary: '#f43f5e', accent: '#ec4899', gradientFrom: '#e11d48', gradientTo: '#f472b6' } },
  { id: 'amber', colors: { primary: '#f59e0b', accent: '#fb923c', gradientFrom: '#d97706', gradientTo: '#f97316' } },
  { id: 'ocean', colors: { primary: '#0ea5e9', accent: '#6366f1', gradientFrom: '#0284c7', gradientTo: '#7c3aed' } },
  { id: 'slate', colors: { primary: '#475569', accent: '#64748b', gradientFrom: '#334155', gradientTo: '#64748b' } },
];

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function isBrandingColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value.trim());
}

function cleanColor(value: unknown, fallback: string): string {
  return isBrandingColor(value) ? value.trim().toLowerCase() : fallback;
}

/**
 * Coerces a database row (snake_case or camelCase) or partial object into a
 * complete, validated branding palette.
 */
export function normalizeBranding(input: unknown): BrandingColors {
  const row = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    primary: cleanColor(row.primary ?? row.brand_primary, DEFAULT_BRANDING.primary),
    accent: cleanColor(row.accent ?? row.brand_accent, DEFAULT_BRANDING.accent),
    gradientFrom: cleanColor(
      row.gradientFrom ?? row.brand_gradient_from,
      DEFAULT_BRANDING.gradientFrom,
    ),
    gradientTo: cleanColor(row.gradientTo ?? row.brand_gradient_to, DEFAULT_BRANDING.gradientTo),
  };
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

/** Converts `#rrggbb` to HSL degrees/percentages, or null when malformed. */
export function hexToHsl(hex: string): HslColor | null {
  if (!isBrandingColor(hex)) return null;
  const int = Number.parseInt(hex.slice(1), 16);
  const r = ((int >> 16) & 255) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;

  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslTriplet(h: number, s: number, l: number): string {
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  return `${Math.round(h)} ${Math.round(clamp(s, 0, 100))}% ${Math.round(clamp(l, 0, 100))}%`;
}

/**
 * Maps the palette to the CSS custom properties consumed by the shared UI
 * package. Dark mode lifts the primary lightness and uses a dark foreground so
 * contrast stays readable.
 */
export function brandingCssVariables(branding: BrandingColors, dark: boolean): Record<string, string> {
  const primary = hexToHsl(branding.primary) ?? hexToHsl(DEFAULT_BRANDING.primary)!;
  const accent = hexToHsl(branding.accent) ?? primary;
  const from = hexToHsl(branding.gradientFrom) ?? primary;
  const to = hexToHsl(branding.gradientTo) ?? accent;

  const primaryS = dark ? Math.max(primary.s - 6, 0) : primary.s;
  const primaryL = dark ? Math.min(primary.l + 12, 78) : primary.l;
  const primaryForeground = dark ? '230 40% 9%' : primary.l > 62 ? '230 40% 9%' : '0 0% 100%';

  return {
    '--primary': hslTriplet(primary.h, primaryS, primaryL),
    '--primary-foreground': primaryForeground,
    '--ring': hslTriplet(primary.h, primaryS, primaryL),
    '--accent': dark
      ? hslTriplet(primary.h, Math.min(Math.max(primary.s * 0.35, 10), 50), 18)
      : hslTriplet(primary.h, Math.min(Math.max(primary.s, 20), 85), 95),
    '--accent-foreground': dark
      ? hslTriplet(primary.h, 80, 86)
      : hslTriplet(primary.h, Math.max(primary.s - 10, 30), 42),
    '--brand-primary': hslTriplet(primary.h, primary.s, primary.l),
    '--brand-accent': hslTriplet(accent.h, accent.s, accent.l),
    '--brand-gradient-from': hslTriplet(from.h, from.s, from.l),
    '--brand-gradient-to': hslTriplet(to.h, to.s, to.l),
    '--brand-from': cleanColor(branding.gradientFrom, DEFAULT_BRANDING.gradientFrom),
    '--brand-mid': cleanColor(branding.accent, DEFAULT_BRANDING.accent),
    '--brand-to': cleanColor(branding.gradientTo, DEFAULT_BRANDING.gradientTo),
  };
}

/** Writes the palette CSS variables onto an element (the document root). */
export function applyBranding(root: HTMLElement, branding: BrandingColors, dark: boolean): void {
  const vars = brandingCssVariables(branding, dark);
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
}

const BRANDING_EVENT = 'qrm:branding';

/** Notifies mounted theme providers that branding changed (e.g. after save). */
export function broadcastBranding(branding: BrandingColors): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BRANDING_EVENT, { detail: branding }));
}

/** Subscribes to live branding updates; returns an unsubscribe function. */
export function subscribeBranding(listener: (branding: BrandingColors) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    listener(normalizeBranding(detail));
  };
  window.addEventListener(BRANDING_EVENT, handler);
  return () => window.removeEventListener(BRANDING_EVENT, handler);
}
