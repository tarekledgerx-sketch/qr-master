'use client';

import * as React from 'react';
import type { Locale, UserRole } from '@qrmaster/types';
import { SITE_URL } from './config';
import {
  clearLocalUserData,
  dataMode,
  mapDbError,
} from './data';
import {
  createLocalAccount,
  findAccountByEmail,
  getSessionUserId,
  hashPassword,
  listAccounts,
  removeLocalAccount,
  setSessionUserId,
  updateLocalAccount,
  verifyLocalPassword,
  type StoredAccount,
} from './local-store';
import { getSupabase } from './supabase';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: 'active' | 'suspended';
  locale: Locale;
  emailVerified: boolean;
  createdAt: string;
}

export type ActionResult =
  | { ok: true; needsVerification?: boolean }
  | { ok: false; error: string };

export type OAuthProvider = 'google' | 'apple';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: 'cloud' | 'local';
  signIn: (email: string, password: string) => Promise<ActionResult>;
  signUp: (input: { fullName: string; email: string; password: string }) => Promise<ActionResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<ActionResult>;
  updatePassword: (password: string) => Promise<ActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  updateProfile: (patch: { fullName?: string; avatarUrl?: string | null; locale?: Locale }) => Promise<ActionResult>;
  resendVerification: (email: string) => Promise<ActionResult>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<ActionResult>;
  deleteAccount: () => Promise<ActionResult>;
  refresh: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

function accountToUser(account: StoredAccount): AuthUser {
  return {
    id: account.id,
    email: account.email,
    fullName: account.fullName,
    avatarUrl: account.avatarUrl,
    role: account.role,
    status: account.status,
    locale: account.locale,
    emailVerified: true,
    createdAt: account.createdAt,
  };
}

function profileRowToUser(sessionUser: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at?: string;
  user_metadata?: Record<string, unknown>;
}, profile: Record<string, unknown> | null): AuthUser {
  const meta = sessionUser.user_metadata ?? {};
  const role = profile?.role === 'admin' || profile?.role === 'super_admin' ? profile.role : 'user';
  return {
    id: sessionUser.id,
    email: typeof profile?.email === 'string' ? profile.email : (sessionUser.email ?? ''),
    fullName:
      typeof profile?.full_name === 'string'
        ? profile.full_name
        : typeof meta.full_name === 'string'
          ? meta.full_name
          : '',
    avatarUrl: typeof profile?.avatar_url === 'string' ? profile.avatar_url : null,
    role: role as UserRole,
    status: profile?.status === 'suspended' ? 'suspended' : 'active',
    locale: profile?.locale === 'ar' ? 'ar' : 'en',
    emailVerified: Boolean(sessionUser.email_confirmed_at),
    createdAt: typeof sessionUser.created_at === 'string' ? sessionUser.created_at : new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadCloudUser = React.useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data: sessionData } = await supabase.auth.getSession();
    const sessionUser = sessionData.session?.user;
    if (!sessionUser) {
      setUser(null);
      return;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', sessionUser.id)
      .maybeSingle();
    const mapped = profileRowToUser(sessionUser, profile as Record<string, unknown> | null);
    if (mapped.status === 'suspended') {
      await supabase.auth.signOut();
      setUser(null);
      return;
    }
    setUser(mapped);
    void supabase
      .from('profiles')
      .update({ last_active_at: new Date().toISOString() })
      .eq('id', sessionUser.id)
      .then(() => undefined);
  }, []);

  React.useEffect(() => {
    let active = true;
    const supabase = getSupabase();
    if (!supabase) {
      const sessionId = getSessionUserId();
      const account = sessionId ? listAccounts().find((a) => a.id === sessionId) : undefined;
      if (active) {
        setUser(account ? accountToUser(account) : null);
        setLoading(false);
      }
      return () => {
        active = false;
      };
    }
    void loadCloudUser().finally(() => {
      if (active) setLoading(false);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || event === 'PASSWORD_RECOVERY') {
        void loadCloudUser();
      }
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadCloudUser]);

  const refresh = React.useCallback(async () => {
    if (getSupabase()) {
      await loadCloudUser();
      return;
    }
    const sessionId = getSessionUserId();
    const account = sessionId ? listAccounts().find((a) => a.id === sessionId) : undefined;
    setUser(account ? accountToUser(account) : null);
  }, [loadCloudUser]);

  /* ------------------------------- actions ------------------------------- */

  const signIn = React.useCallback<AuthContextValue['signIn']>(async (email, password) => {
    const supabase = getSupabase();
    if (!supabase) {
      const account = findAccountByEmail(email);
      if (!account) return { ok: false, error: 'auth.invalidCredentials' };
      if (account.status === 'suspended') return { ok: false, error: 'auth.suspended' };
      const valid = await verifyLocalPassword(account, password);
      if (!valid) return { ok: false, error: 'auth.invalidCredentials' };
      const updated = updateLocalAccount(account.id, { lastActiveAt: new Date().toISOString() }) ?? account;
      setSessionUserId(account.id);
      setUser(accountToUser(updated));
      return { ok: true };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      return { ok: false, error: /invalid/i.test(error?.message ?? '') ? 'auth.invalidCredentials' : 'error.generic' };
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();
    const mapped = profileRowToUser(data.user, profile as Record<string, unknown> | null);
    if (mapped.status === 'suspended') {
      await supabase.auth.signOut();
      return { ok: false, error: 'auth.suspended' };
    }
    setUser(mapped);
    return { ok: true };
  }, []);

  const signUp = React.useCallback<AuthContextValue['signUp']>(async ({ fullName, email, password }) => {
    const supabase = getSupabase();
    if (!supabase) {
      if (findAccountByEmail(email)) return { ok: false, error: 'auth.emailTaken' };
      const locale = (() => {
        try {
          return document.documentElement.lang === 'ar' ? 'ar' : 'en';
        } catch {
          return 'en';
        }
      })();
      const account = await createLocalAccount({ email, password, fullName, locale: locale as Locale });
      setSessionUserId(account.id);
      setUser(accountToUser(account));
      return { ok: true };
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${SITE_URL}/dashboard/`,
      },
    });
    if (error) {
      if (/already registered|already been registered|exists/i.test(error.message)) {
        return { ok: false, error: 'auth.emailTaken' };
      }
      if (/password/i.test(error.message)) return { ok: false, error: 'auth.weakPassword' };
      return { ok: false, error: mapDbError(error) };
    }
    if (!data.session) return { ok: true, needsVerification: true };
    await loadCloudUser();
    return { ok: true };
  }, [loadCloudUser]);

  const signOut = React.useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setSessionUserId(null);
      setUser(null);
      return;
    }
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  const resetPassword = React.useCallback<AuthContextValue['resetPassword']>(async (email) => {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, error: 'error.backendNotConfigured' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${SITE_URL}/reset-password/`,
    });
    if (error) return { ok: false, error: mapDbError(error) };
    return { ok: true };
  }, []);

  const updatePassword = React.useCallback<AuthContextValue['updatePassword']>(async (password) => {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, error: 'error.backendNotConfigured' };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: mapDbError(error) };
    return { ok: true };
  }, []);

  const changePassword = React.useCallback<AuthContextValue['changePassword']>(
    async (currentPassword, newPassword) => {
      const supabase = getSupabase();
      if (!supabase) {
        const sessionId = getSessionUserId();
        const account = listAccounts().find((a) => a.id === sessionId);
        if (!account) return { ok: false, error: 'error.unauthorized' };
        const valid = await verifyLocalPassword(account, currentPassword);
        if (!valid) return { ok: false, error: 'auth.invalidCredentials' };
        const hash = await hashPassword(newPassword, account.salt);
        updateLocalAccount(account.id, { passwordHash: hash });
        return { ok: true };
      }
      if (!user?.email) return { ok: false, error: 'error.unauthorized' };
      // Re-authenticate before changing the password.
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verifyError) return { ok: false, error: 'auth.invalidCredentials' };
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, error: mapDbError(error) };
      return { ok: true };
    },
    [user?.email],
  );

  const updateProfile = React.useCallback<AuthContextValue['updateProfile']>(
    async (patch) => {
      const supabase = getSupabase();
      if (!user) return { ok: false, error: 'error.unauthorized' };
      if (!supabase) {
        const updated = updateLocalAccount(user.id, {
          fullName: patch.fullName ?? user.fullName,
          avatarUrl: patch.avatarUrl === undefined ? user.avatarUrl : patch.avatarUrl,
          locale: patch.locale ?? user.locale,
        });
        if (!updated) return { ok: false, error: 'error.generic' };
        setUser(accountToUser(updated));
        return { ok: true };
      }
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.fullName !== undefined) row.full_name = patch.fullName;
      if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl;
      if (patch.locale !== undefined) row.locale = patch.locale;
      const { error } = await supabase.from('profiles').update(row).eq('id', user.id);
      if (error) return { ok: false, error: mapDbError(error) };
      setUser((prev) =>
        prev
          ? {
              ...prev,
              fullName: patch.fullName ?? prev.fullName,
              avatarUrl: patch.avatarUrl === undefined ? prev.avatarUrl : patch.avatarUrl,
              locale: patch.locale ?? prev.locale,
            }
          : prev,
      );
      return { ok: true };
    },
    [user],
  );

  const resendVerification = React.useCallback<AuthContextValue['resendVerification']>(async (email) => {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, error: 'error.backendNotConfigured' };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${SITE_URL}/dashboard/` },
    });
    if (error) return { ok: false, error: mapDbError(error) };
    return { ok: true };
  }, []);

  const signInWithOAuth = React.useCallback<AuthContextValue['signInWithOAuth']>(async (provider) => {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, error: 'error.backendNotConfigured' };
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${SITE_URL}/dashboard/` },
    });
    if (error) return { ok: false, error: 'auth.providerNotConfigured' };
    return { ok: true };
  }, []);

  const deleteAccount = React.useCallback<AuthContextValue['deleteAccount']>(async () => {
    if (!user) return { ok: false, error: 'error.unauthorized' };
    const supabase = getSupabase();
    if (!supabase) {
      clearLocalUserData(user.id);
      removeLocalAccount(user.id);
      setUser(null);
      return { ok: true };
    }
    const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error || (data && (data as { error?: string }).error)) {
      return { ok: false, error: 'error.generic' };
    }
    await supabase.auth.signOut();
    setUser(null);
    return { ok: true };
  }, [user]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mode: dataMode(),
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      changePassword,
      updateProfile,
      resendVerification,
      signInWithOAuth,
      deleteAccount,
      refresh,
    }),
    [
      user,
      loading,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      changePassword,
      updateProfile,
      resendVerification,
      signInWithOAuth,
      deleteAccount,
      refresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
