import { describePayload } from '@qrmaster/core';
import type { QrContentType } from '@qrmaster/types';

export type MobileHistoryKind = 'generated' | 'scanned';
export type HistoryFilter = 'all' | MobileHistoryKind;

export interface MobileHistoryItem {
  id: string;
  kind: MobileHistoryKind;
  contentType: QrContentType | null;
  payload: string;
  preview: string;
  createdAt: string;
}

export const HISTORY_LIMIT = 100;

function isKind(value: unknown): value is MobileHistoryKind {
  return value === 'generated' || value === 'scanned';
}

/** Unique-enough id without pulling in a uuid dependency. */
export function createHistoryId(now: Date = new Date()): string {
  return `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createHistoryItem(
  kind: MobileHistoryKind,
  payload: string,
  contentType: QrContentType | null,
  now: Date = new Date(),
): MobileHistoryItem {
  const trimmed = payload.trim();
  return {
    id: createHistoryId(now),
    kind,
    contentType,
    payload: trimmed,
    preview: describePayload(trimmed, 90),
    createdAt: now.toISOString(),
  };
}

/**
 * Newest-first list with de-duplication: scanning or generating the same payload
 * again moves the existing entry to the top instead of piling up copies.
 */
export function addHistoryItem(
  items: MobileHistoryItem[],
  item: MobileHistoryItem,
  limit: number = HISTORY_LIMIT,
): MobileHistoryItem[] {
  const withoutDuplicate = items.filter(
    (existing) => !(existing.kind === item.kind && existing.payload === item.payload),
  );
  return [item, ...withoutDuplicate].slice(0, Math.max(1, limit));
}

export function removeHistoryItem(items: MobileHistoryItem[], id: string): MobileHistoryItem[] {
  return items.filter((item) => item.id !== id);
}

export function filterHistory(items: MobileHistoryItem[], filter: HistoryFilter): MobileHistoryItem[] {
  return filter === 'all' ? items : items.filter((item) => item.kind === filter);
}

function isHistoryItem(value: unknown): value is MobileHistoryItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    isKind(item.kind) &&
    typeof item.payload === 'string' &&
    item.payload.length > 0 &&
    typeof item.preview === 'string' &&
    typeof item.createdAt === 'string' &&
    !Number.isNaN(Date.parse(item.createdAt)) &&
    (item.contentType === null || typeof item.contentType === 'string')
  );
}

/** Defensive parser for data restored from device storage. */
export function parseHistory(raw: string | null | undefined, limit: number = HISTORY_LIMIT): MobileHistoryItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isHistoryItem).slice(0, Math.max(1, limit));
  } catch {
    return [];
  }
}
