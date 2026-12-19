import { describe, expect, it } from 'vitest';
import {
  addHistoryItem,
  createHistoryItem,
  filterHistory,
  parseHistory,
  removeHistoryItem,
  type MobileHistoryItem,
} from '../history-core';

const at = new Date('2026-12-18T10:00:00.000Z');

function item(payload: string, kind: 'generated' | 'scanned' = 'generated'): MobileHistoryItem {
  return createHistoryItem(kind, payload, 'url', at);
}

describe('mobile history', () => {
  it('creates a trimmed item with a preview', () => {
    const created = item('  https://example.com/very/long/path  ');
    expect(created.payload).toBe('https://example.com/very/long/path');
    expect(created.kind).toBe('generated');
    expect(created.preview).toContain('example.com');
    expect(created.createdAt).toBe(at.toISOString());
  });

  it('prepends new items and de-duplicates identical payloads of the same kind', () => {
    const first = item('https://a.example');
    const second = item('https://b.example');
    const again = item('https://a.example');
    const list = addHistoryItem(addHistoryItem([first], second), again);
    expect(list).toHaveLength(2);
    expect(list[0]?.payload).toBe('https://a.example');
    expect(list[1]?.payload).toBe('https://b.example');
  });

  it('keeps generated and scanned copies of the same payload separate', () => {
    const generated = item('https://example.com', 'generated');
    const scanned = item('https://example.com', 'scanned');
    expect(addHistoryItem([generated], scanned)).toHaveLength(2);
  });

  it('respects the limit', () => {
    let list: MobileHistoryItem[] = [];
    for (let index = 0; index < 5; index += 1) {
      list = addHistoryItem(list, item(`https://example.com/${index}`), 3);
    }
    expect(list).toHaveLength(3);
    expect(list[0]?.payload).toBe('https://example.com/4');
  });

  it('removes by id and filters by kind', () => {
    const generated = item('https://example.com/a', 'generated');
    const scanned = item('https://example.com/b', 'scanned');
    const list = [generated, scanned];
    expect(removeHistoryItem(list, generated.id)).toEqual([scanned]);
    expect(filterHistory(list, 'scanned')).toEqual([scanned]);
    expect(filterHistory(list, 'all')).toHaveLength(2);
  });

  it('parses stored JSON defensively', () => {
    const valid = item('https://example.com');
    expect(parseHistory(JSON.stringify([valid]))).toHaveLength(1);
    expect(parseHistory('not json')).toEqual([]);
    expect(parseHistory(JSON.stringify({ payload: 'x' }))).toEqual([]);
    expect(parseHistory(JSON.stringify([{ id: 1 }]))).toEqual([]);
    expect(parseHistory(null)).toEqual([]);
  });
});
