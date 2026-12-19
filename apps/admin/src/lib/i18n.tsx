'use client';

import * as React from 'react';
import {
  DEFAULT_LOCALE,
  createTranslator,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  getDirection,
  isLocale,
  type Translator,
} from '@qrmaster/core';
import type { Locale } from '@qrmaster/types';

interface I18nContextValue {
  locale: Locale;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  t: Translator;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  formatNumber: (n: number) => string;
  formatDate: (value: string | Date) => string;
  formatDateTime: (value: string | Date) => string;
  formatRelative: (value: string | Date) => string;
  formatCurrency: (amount: number, currency?: string) => string;
}

const I18nContext = React.createContext<I18nContextValue | null>(null);
// Shared with the web app so language preference is consistent on the same origin.
const STORAGE_KEY = 'qrm.locale';

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = React.useState<Locale>(DEFAULT_LOCALE);

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isLocale(stored)) setLocaleState(stored);
    } catch {
      /* storage blocked */
    }
  }, []);

  React.useEffect(() => {
    const dir = getDirection(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    document.documentElement.style.setProperty('--qrm-dir', dir);
  }, [locale]);

  const setLocale = React.useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = React.useMemo<I18nContextValue>(() => {
    const t = createTranslator(locale);
    return {
      locale,
      dir: getDirection(locale),
      isRtl: locale === 'ar',
      t,
      setLocale,
      toggleLocale: () => setLocale(locale === 'ar' ? 'en' : 'ar'),
      formatNumber: (n) => formatNumber(n, locale),
      formatDate: (v) => formatDate(v, locale),
      formatDateTime: (v) => formatDateTime(v, locale),
      formatRelative: (v) => formatRelative(v, locale),
      formatCurrency: (amount, currency = 'USD') => formatCurrency(amount, locale, currency),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = React.useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
