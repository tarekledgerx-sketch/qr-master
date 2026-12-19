import type { ScanEvent } from '@qrmaster/types';

export interface DailyPoint {
  /** ISO date, YYYY-MM-DD (UTC) */
  date: string;
  count: number;
}

export type BreakdownKey =
  | 'mobile'
  | 'tablet'
  | 'desktop'
  | 'unknown'
  | string;

export interface ScanAggregate {
  total: number;
  byDevice: Record<string, number>;
  byOs: Record<string, number>;
  byBrowser: Record<string, number>;
  byCountry: Record<string, number>;
  topQrCodes: Array<{ qrId: string; count: number }>;
}

function dayKey(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return d.toISOString().slice(0, 10);
}

/** Inclusive list of UTC dates between two dates. */
export function dateRange(from: Date, to: Date): string[] {
  const days: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cursor <= end && days.length < 800) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** Zero-filled daily scan series, safe for charting. */
export function buildScanSeries(scans: ScanEvent[], from: Date, to: Date): DailyPoint[] {
  const counts = new Map<string, number>();
  for (const scan of scans) {
    const key = dayKey(scan.scannedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return dateRange(from, to).map((date) => ({ date, count: counts.get(date) ?? 0 }));
}

/** Buckets a daily series into weeks or months for longer ranges. */
export function bucketSeries(
  points: DailyPoint[],
  granularity: 'day' | 'week' | 'month',
): DailyPoint[] {
  if (granularity === 'day') return points;
  const buckets = new Map<string, number>();
  for (const point of points) {
    const d = new Date(`${point.date}T00:00:00.000Z`);
    let key: string;
    if (granularity === 'month') {
      key = point.date.slice(0, 7);
    } else {
      const day = d.getUTCDay();
      const diff = (day + 6) % 7; // Monday start
      d.setUTCDate(d.getUTCDate() - diff);
      key = d.toISOString().slice(0, 10);
    }
    buckets.set(key, (buckets.get(key) ?? 0) + point.count);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
}

function increment(map: Record<string, number>, key: string | null | undefined): void {
  const k = key && key.trim() ? key.trim() : 'unknown';
  map[k] = (map[k] ?? 0) + 1;
}

export function aggregateScans(scans: ScanEvent[]): ScanAggregate {
  const byDevice: Record<string, number> = {};
  const byOs: Record<string, number> = {};
  const byBrowser: Record<string, number> = {};
  const byCountry: Record<string, number> = {};
  const perCode = new Map<string, number>();

  for (const scan of scans) {
    increment(byDevice, scan.device);
    increment(byOs, scan.os);
    increment(byBrowser, scan.browser);
    increment(byCountry, scan.country);
    perCode.set(scan.qrId, (perCode.get(scan.qrId) ?? 0) + 1);
  }

  const topQrCodes = Array.from(perCode.entries())
    .map(([qrId, count]) => ({ qrId, count }))
    .sort((a, b) => b.count - a.count || a.qrId.localeCompare(b.qrId));

  return {
    total: scans.length,
    byDevice,
    byOs,
    byBrowser,
    byCountry,
    topQrCodes,
  };
}

export function filterByRange(scans: ScanEvent[], from: Date, to: Date): ScanEvent[] {
  const start = from.getTime();
  const end = to.getTime();
  return scans.filter((scan) => {
    const t = new Date(scan.scannedAt).getTime();
    return Number.isFinite(t) && t >= start && t <= end;
  });
}

/** Percentage change, guarding division by zero. */
export function trendPercent(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function rangeDays(days: number, now: Date = new Date()): { from: Date; to: Date } {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  from.setUTCHours(0, 0, 0, 0);
  return { from, to };
}

export function rangeMonths(months: number, now: Date = new Date()): { from: Date; to: Date } {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  return { from, to };
}

export function granularityFor(days: number): 'day' | 'week' | 'month' {
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}
