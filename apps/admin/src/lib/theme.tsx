'use client';

import * as React from 'react';
import {
  DEFAULT_BRANDING,
  applyBranding,
  normalizeBranding,
  subscribeBranding,
  type BrandingColors,
} from '@qrmaster/core';
import type { ThemePreference } from '@qrmaster/types';
import { getSupabase } from './supabase';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);
// Shared with the web app so theme preference is consistent on the same origin.
const STORAGE_KEY = 'qrm.theme';

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTheme(theme: ThemePreference): 'light' | 'dark' {
  const dark = theme === 'dark' || (theme === 'system' && systemPrefersDark());
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  return dark ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemePreference>('system');
  const [resolvedTheme, setResolvedTheme] = React.useState<'light' | 'dark'>('light');
  const [branding, setBranding] = React.useState<BrandingColors>(DEFAULT_BRANDING);

  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const initial: ThemePreference = stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
    setThemeState(initial);
    setResolvedTheme(applyTheme(initial));
  }, []);

  // Load platform brand colors once; the RPC is public and returns only colors.
  // Admin settings broadcast live updates on save so the console reflects them
  // without a reload.
  React.useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    supabase.rpc('get_public_branding').then(
      ({ data }) => {
        if (!active || !data) return;
        const row = Array.isArray(data) ? data[0] : data;
        if (row) setBranding(normalizeBranding(row));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => subscribeBranding(setBranding), []);

  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    applyBranding(document.documentElement, branding, resolvedTheme === 'dark');
  }, [branding, resolvedTheme]);

  React.useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (theme === 'system') setResolvedTheme(applyTheme('system'));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  const setTheme = React.useCallback((next: ThemePreference) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    setResolvedTheme(applyTheme(next));
  }, []);

  const value = React.useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
