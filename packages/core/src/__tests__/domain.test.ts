import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DESIGN,
  contrastRatio,
  evaluateDesign,
  normalizeDesign,
  parseHexColor,
} from '../qr/design';
import { PLAN_LIMITS, checkQrQuota, getPlan, planAllows } from '../plans';
import {
  aggregateScans,
  bucketSeries,
  buildScanSeries,
  granularityFor,
  rangeDays,
  trendPercent,
} from '../analytics';
import { ar, en, getDirection, interpolate, translate } from '../i18n';
import type { PlanId, ScanEvent } from '@qrmaster/types';

describe('design colours and contrast', () => {
  it('parses #rgb and #rrggbb', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHexColor('#0f172a')).toEqual({ r: 15, g: 23, b: 42 });
    expect(parseHexColor('nope')).toBeNull();
  });

  it('computes WCAG contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('flags low contrast as an error', () => {
    const result = evaluateDesign({ ...DEFAULT_DESIGN, fgColor: '#cccccc', bgColor: '#ffffff' });
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.code === 'low_contrast' && i.severity === 'error')).toBe(true);
  });

  it('passes the default design', () => {
    const result = evaluateDesign(DEFAULT_DESIGN);
    expect(result.ok).toBe(true);
    expect(result.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('warns for oversized logo and suggests H correction', () => {
    const result = evaluateDesign({
      ...DEFAULT_DESIGN,
      logoDataUrl: 'data:image/png;base64,AAAA',
      logoSize: 0.28,
      errorCorrectionLevel: 'M',
    });
    expect(result.issues.some((i) => i.code === 'logo_low_ecc')).toBe(true);
    const tooBig = evaluateDesign({ ...DEFAULT_DESIGN, logoDataUrl: 'data:image/png;base64,AAAA', logoSize: 0.4 });
    expect(tooBig.ok).toBe(false);
  });

  it('normalizes unsafe design values into range', () => {
    const normalized = normalizeDesign({ size: 99999, margin: 99, fgColor: 'red', logoSize: 5 });
    expect(normalized.size).toBe(4096);
    expect(normalized.margin).toBe(10);
    expect(normalized.fgColor).toBe(DEFAULT_DESIGN.fgColor);
    expect(normalized.logoSize).toBe(0.3);
  });
});

describe('plans and quotas', () => {
  it('exposes the three plans in order of limits', () => {
    expect(PLAN_LIMITS.free.maxDynamicQr).toBeLessThan(PLAN_LIMITS.pro.maxDynamicQr);
    expect(PLAN_LIMITS.pro.maxDynamicQr).toBeLessThan(PLAN_LIMITS.business.maxDynamicQr);
    expect(getPlan('pro').priceMonthlyUsd).toBe(9);
  });

  it('falls back to free for unknown plans', () => {
    expect(getPlan('enterprise').id).toBe('free');
    expect(getPlan(null).id).toBe('free');
  });

  it('enforces static and dynamic quotas', () => {
    expect(checkQrQuota({ planId: 'free', mode: 'static', staticCount: 9, dynamicCount: 0 }).allowed).toBe(true);
    const blocked = checkQrQuota({ planId: 'free', mode: 'static', staticCount: 10, dynamicCount: 0 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('static_limit');
    const dyn = checkQrQuota({ planId: 'free', mode: 'dynamic', staticCount: 0, dynamicCount: 3 });
    expect(dyn.allowed).toBe(false);
    expect(dyn.reason).toBe('dynamic_limit');
  });

  it('gates boolean features per plan', () => {
    expect(planAllows('free', 'pdfExport')).toBe(false);
    expect(planAllows('pro', 'pdfExport')).toBe(true);
    expect(planAllows('business', 'teamMembers')).toBe(true);
  });
});

function scan(overrides: Partial<ScanEvent> & { scannedAt: string }): ScanEvent {
  return {
    id: Math.random().toString(36),
    qrId: 'qr-1',
    device: 'mobile',
    browser: 'Chrome',
    os: 'Android',
    country: 'EG',
    region: null,
    referrer: null,
    ...overrides,
  };
}

describe('analytics', () => {
  const scans: ScanEvent[] = [
    scan({ scannedAt: '2026-01-01T10:00:00Z', qrId: 'a' }),
    scan({ scannedAt: '2026-01-01T11:00:00Z', qrId: 'a', device: 'desktop', browser: 'Safari', os: 'macOS', country: 'US' }),
    scan({ scannedAt: '2026-01-03T09:00:00Z', qrId: 'b', device: 'unknown', os: null as unknown as string, country: null }),
  ];

  it('builds a zero-filled daily series', () => {
    const series = buildScanSeries(scans, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-04T00:00:00Z'));
    expect(series).toEqual([
      { date: '2026-01-01', count: 2 },
      { date: '2026-01-02', count: 0 },
      { date: '2026-01-03', count: 1 },
      { date: '2026-01-04', count: 0 },
    ]);
  });

  it('buckets daily series by week and month', () => {
    const series = buildScanSeries(scans, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-31T00:00:00Z'));
    const weeks = bucketSeries(series, 'week');
    expect(weeks.reduce((sum, p) => sum + p.count, 0)).toBe(3);
    const months = bucketSeries(series, 'month');
    expect(months).toEqual([{ date: '2026-01', count: 3 }]);
    expect(granularityFor(7)).toBe('day');
    expect(granularityFor(90)).toBe('week');
    expect(granularityFor(365)).toBe('month');
  });

  it('aggregates breakdowns and ranks top codes', () => {
    const agg = aggregateScans(scans);
    expect(agg.total).toBe(3);
    expect(agg.byDevice.mobile).toBe(1);
    expect(agg.byDevice.desktop).toBe(1);
    expect(agg.byDevice.unknown).toBe(1);
    expect(agg.byOs.unknown).toBe(1);
    expect(agg.byCountry.EG).toBe(1);
    expect(agg.topQrCodes[0]).toEqual({ qrId: 'a', count: 2 });
  });

  it('computes trends safely', () => {
    expect(trendPercent(150, 100)).toBe(50);
    expect(trendPercent(50, 100)).toBe(-50);
    expect(trendPercent(0, 0)).toBe(0);
    expect(trendPercent(5, 0)).toBeNull();
  });

  it('builds inclusive UTC day ranges', () => {
    const { from, to } = rangeDays(7, new Date('2026-01-10T12:00:00Z'));
    expect(to.toISOString().slice(0, 10)).toBe('2026-01-10');
    expect(from.toISOString().slice(0, 10)).toBe('2026-01-04');
  });
});

describe('i18n', () => {
  it('provides every English key in Arabic', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it('has no empty translations', () => {
    for (const dict of [en, ar]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim().length, key).toBeGreaterThan(0);
      }
    }
  });

  it('switches text direction for Arabic', () => {
    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
  });

  it('interpolates parameters and falls back to the key', () => {
    expect(interpolate('Renews on {date}', { date: 'Jan 1' })).toBe('Renews on Jan 1');
    expect(interpolate('Hello {missing}', {})).toBe('Hello {missing}');
    expect(translate('ar', 'common.save')).toBe('حفظ');
    expect(translate('ar', 'codes.selected', { count: 3 })).toBe('تم تحديد 3');
    // @ts-expect-error unknown key falls back to key string at runtime
    expect(translate('en', 'does.not.exist')).toBe('does.not.exist');
  });

  it('keeps plan ids typed', () => {
    const ids: PlanId[] = ['free', 'pro', 'business'];
    expect(ids).toHaveLength(3);
  });
});
