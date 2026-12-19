import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRANDING,
  brandingCssVariables,
  hexToHsl,
  hslTriplet,
  normalizeBranding,
  isBrandingColor,
} from '../branding';

describe('branding', () => {
  it('validates hex colors', () => {
    expect(isBrandingColor('#6366f1')).toBe(true);
    expect(isBrandingColor('#ABCDEF')).toBe(true);
    expect(isBrandingColor('#abc')).toBe(false);
    expect(isBrandingColor('red')).toBe(false);
  });

  it('converts hex to hsl', () => {
    expect(hexToHsl('#6366f1')).toEqual({ h: 239, s: 84, l: 67 });
    expect(hexToHsl('#ffffff')).toEqual({ h: 0, s: 0, l: 100 });
    expect(hexToHsl('#000000')).toEqual({ h: 0, s: 0, l: 0 });
    expect(hexToHsl('nope')).toBeNull();
  });

  it('normalizes partial or snake_case rows with safe fallbacks', () => {
    expect(normalizeBranding(null)).toEqual(DEFAULT_BRANDING);
    expect(
      normalizeBranding({
        brand_primary: '#10b981',
        brand_accent: 'invalid',
        brand_gradient_from: '#059669',
        brand_gradient_to: '#22d3ee',
      }),
    ).toEqual({
      primary: '#10b981',
      accent: DEFAULT_BRANDING.accent,
      gradientFrom: '#059669',
      gradientTo: '#22d3ee',
    });
  });

  it('exposes css variables for light and dark modes', () => {
    const branding = { primary: '#10b981', accent: '#14b8a6', gradientFrom: '#059669', gradientTo: '#22d3ee' };
    const light = brandingCssVariables(branding, false);
    const dark = brandingCssVariables(branding, true);
    expect(light['--primary']).toBe(hslTriplet(160, 84, 39));
    expect(light['--ring']).toBe(light['--primary']);
    expect(light['--brand-from']).toBe('#059669');
    expect(light['--brand-to']).toBe('#22d3ee');
    expect(dark['--primary']).not.toBe(light['--primary']);
    expect(dark['--primary-foreground']).toContain('9%');
  });
});
