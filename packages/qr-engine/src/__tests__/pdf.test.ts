import { describe, expect, it } from 'vitest';
import { isRtlText, wrapTextLines } from '../pdf';

describe('pdf text helpers', () => {
  it('detects right-to-left script text', () => {
    expect(isRtlText('فاتورة المتجر')).toBe(true);
    expect(isRtlText('Invoice 2026')).toBe(false);
    expect(isRtlText('Cafe #1')).toBe(false);
  });

  it('wraps words to the available width without splitting them', () => {
    const measure = (value: string) => value.length * 10;
    expect(wrapTextLines('alpha beta gamma delta', 100, 3, measure)).toEqual([
      'alpha beta',
      'gamma',
      'delta',
    ]);
  });

  it('caps lines and appends an ellipsis when overflow remains', () => {
    const measure = (value: string) => value.length * 10;
    const lines = wrapTextLines('one two three four five six', 80, 2, measure);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
    expect(measure(lines[1]!)).toBeLessThanOrEqual(80);
  });

  it('returns no lines for blank text and keeps single long words', () => {
    const measure = (value: string) => value.length * 10;
    expect(wrapTextLines('   ', 100, 2, measure)).toEqual([]);
    expect(wrapTextLines('abcdefghij', 30, 1, measure)[0]).toContain('…');
  });
});
