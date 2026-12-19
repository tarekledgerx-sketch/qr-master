'use client';

import * as React from 'react';
import { PLAN_LIMITS } from '@qrmaster/core';
import type { Folder, PlanId, PlanLimits, QrCodeRecord, ScanEvent } from '@qrmaster/types';
import type { AuthUser } from './auth';
import {
  FREE_SUBSCRIPTION,
  fetchCodes,
  fetchFolders,
  fetchScans,
  fetchSubscription,
  type SubscriptionInfo,
} from './data';

interface DashboardContextValue {
  user: AuthUser;
  codes: QrCodeRecord[];
  folders: Folder[];
  scans: ScanEvent[];
  subscription: SubscriptionInfo;
  planId: PlanId;
  limits: PlanLimits;
  loading: boolean;
  scansLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const DashboardContext = React.createContext<DashboardContextValue | null>(null);

export function DashboardProvider({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const [codes, setCodes] = React.useState<QrCodeRecord[]>([]);
  const [folders, setFolders] = React.useState<Folder[]>([]);
  const [scans, setScans] = React.useState<ScanEvent[]>([]);
  const [subscription, setSubscription] = React.useState<SubscriptionInfo>(FREE_SUBSCRIPTION);
  const [loading, setLoading] = React.useState(true);
  const [scansLoading, setScansLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadScans = React.useCallback(async (list: QrCodeRecord[]) => {
    const dynamicIds = list.filter((c) => c.mode === 'dynamic').map((c) => c.id);
    if (dynamicIds.length === 0) {
      if (mountedRef.current) setScans([]);
      return;
    }
    setScansLoading(true);
    try {
      const events = await fetchScans(dynamicIds);
      if (mountedRef.current) setScans(events);
    } catch {
      if (mountedRef.current) setScans([]);
    } finally {
      if (mountedRef.current) setScansLoading(false);
    }
  }, []);

  const refresh = React.useCallback(async () => {
    try {
      const [nextCodes, nextFolders, sub] = await Promise.all([
        fetchCodes(user.id),
        fetchFolders(user.id),
        fetchSubscription(user.id),
      ]);
      if (!mountedRef.current) return;
      setCodes(nextCodes);
      setFolders(nextFolders);
      setSubscription(sub);
      setError(null);
      void loadScans(nextCodes);
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'error.generic');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [user.id, loadScans]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const planId = subscription.planId;
  const value = React.useMemo<DashboardContextValue>(
    () => ({
      user,
      codes,
      folders,
      scans,
      subscription,
      planId,
      limits: PLAN_LIMITS[planId] ?? PLAN_LIMITS.free,
      loading,
      scansLoading,
      error,
      refresh,
    }),
    [user, codes, folders, scans, subscription, planId, loading, scansLoading, error, refresh],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): DashboardContextValue {
  const ctx = React.useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used inside <DashboardProvider>');
  return ctx;
}
