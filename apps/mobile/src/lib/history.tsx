import AsyncStorage from '@react-native-async-storage/async-storage';
import * as React from 'react';
import type { QrContentType } from '@qrmaster/types';
import {
  addHistoryItem,
  createHistoryItem,
  HISTORY_LIMIT,
  parseHistory,
  removeHistoryItem,
  type MobileHistoryItem,
  type MobileHistoryKind,
} from './history-core';

const STORAGE_KEY = 'qrm.mobile.history';

interface HistoryValue {
  items: MobileHistoryItem[];
  ready: boolean;
  add: (kind: MobileHistoryKind, payload: string, contentType: QrContentType | null) => MobileHistoryItem;
  remove: (id: string) => void;
  clear: () => void;
}

const HistoryContext = React.createContext<HistoryValue | null>(null);

export function HistoryProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<MobileHistoryItem[]>([]);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (active) setItems(parseHistory(raw));
      })
      .catch(() => {
        /* storage unavailable — start empty */
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist after the initial read so the first render cannot wipe stored data.
  React.useEffect(() => {
    if (!ready) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch(() => {
      /* ignore persistence failures */
    });
  }, [items, ready]);

  const add = React.useCallback(
    (kind: MobileHistoryKind, payload: string, contentType: QrContentType | null) => {
      const item = createHistoryItem(kind, payload, contentType);
      setItems((current) => addHistoryItem(current, item, HISTORY_LIMIT));
      return item;
    },
    [],
  );

  const remove = React.useCallback((id: string) => {
    setItems((current) => removeHistoryItem(current, id));
  }, []);

  const clear = React.useCallback(() => {
    setItems([]);
  }, []);

  const value = React.useMemo<HistoryValue>(() => ({ items, ready, add, remove, clear }), [items, ready, add, remove, clear]);

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

export function useHistory(): HistoryValue {
  const value = React.useContext(HistoryContext);
  if (!value) throw new Error('useHistory must be used inside HistoryProvider');
  return value;
}
