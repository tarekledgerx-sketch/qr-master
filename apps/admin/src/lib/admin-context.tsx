'use client';

import * as React from 'react';
import type { User } from '@supabase/supabase-js';
import type { AccountStatus, UserRole } from '@qrmaster/types';
import { isSupabaseConfigured } from './config';
import { getSupabase } from './supabase';

export type AdminGateStatus =
  | 'unconfigured'
  | 'loading'
  | 'signedOut'
  | 'forbidden'
  | 'suspended'
  | 'error'
  | 'ready';

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  locale: 'en' | 'ar';
  createdAt: string;
  lastActiveAt: string | null;
}

function mapProfile(row: Record<string, unknown>): AdminProfile {
  const role = row.role === 'super_admin' || row.role === 'admin' ? row.role : 'user';
  return {
    id: String(row.id ?? ''),
    email: String(row.email ?? ''),
    fullName: String(row.full_name ?? ''),
    role,
    status: row.status === 'suspended' ? 'suspended' : 'active',
    locale: row.locale === 'ar' ? 'ar' : 'en',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    lastActiveAt: typeof row.last_active_at === 'string' ? row.last_active_at : null,
  };
}

interface AdminContextValue {
  status: AdminGateStatus;
  user: User | null;
  profile: AdminProfile | null;
  isSuperAdmin: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AdminContext = React.createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<AdminGateStatus>(isSupabaseConfigured ? 'loading' : 'unconfigured');
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<AdminProfile | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const sync = React.useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setStatus('unconfigured');
      return;
    }
    try {
      const { data } = await supabase.auth.getSession();
      const sessionUser = data.session?.user ?? null;
      if (!sessionUser) {
        setUser(null);
        setProfile(null);
        setStatus('signedOut');
        return;
      }
      setUser(sessionUser);
      // Role and account status are read from the database on every session
      // check. Client-side claims are never trusted; RLS enforces the same rule
      // server-side for every query and mutation.
      const { data: row, error: profileError } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, status, locale, created_at, last_active_at')
        .eq('id', sessionUser.id)
        .maybeSingle();
      if (profileError) {
        setProfile(null);
        setError(profileError.message);
        setStatus('error');
        return;
      }
      if (!row) {
        setProfile(null);
        setStatus('forbidden');
        return;
      }
      const mapped = mapProfile(row as Record<string, unknown>);
      setProfile(mapped);
      setError(null);
      if (mapped.status === 'suspended') {
        setStatus('suspended');
        return;
      }
      if (mapped.role !== 'admin' && mapped.role !== 'super_admin') {
        setStatus('forbidden');
        return;
      }
      setStatus('ready');
    } catch {
      setError('network');
      setStatus('error');
    }
  }, []);

  React.useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    void sync().finally(() => {
      if (!active) return;
    });
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
        setStatus('signedOut');
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void sync();
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [sync]);

  const signIn = React.useCallback<AdminContextValue['signIn']>(
    async (email, password) => {
      const supabase = getSupabase();
      if (!supabase) return { ok: false, error: 'common.configRequired' };
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) {
        if (/invalid login credentials/i.test(signInError.message)) {
          return { ok: false, error: 'auth.invalidCredentials' };
        }
        if (/email not confirmed/i.test(signInError.message)) {
          return { ok: false, error: 'settings.emailUnverified' };
        }
        if (/rate limit|too many/i.test(signInError.message)) {
          return { ok: false, error: 'error.rateLimited' };
        }
        return { ok: false, error: 'error.generic' };
      }
      await sync();
      return { ok: true };
    },
    [sync],
  );

  const signOut = React.useCallback(async () => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setStatus(isSupabaseConfigured ? 'signedOut' : 'unconfigured');
  }, []);

  const refresh = React.useCallback(async () => {
    await sync();
  }, [sync]);

  const value = React.useMemo<AdminContextValue>(
    () => ({
      status,
      user,
      profile,
      isSuperAdmin: profile?.role === 'super_admin',
      error,
      signIn,
      signOut,
      refresh,
    }),
    [status, user, profile, error, signIn, signOut, refresh],
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminContextValue {
  const ctx = React.useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside <AdminProvider>');
  return ctx;
}
