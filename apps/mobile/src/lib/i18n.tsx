import AsyncStorage from '@react-native-async-storage/async-storage';
import * as React from 'react';
import { isLocale, translate, type MessageKey } from '@qrmaster/core';
import type { Locale } from '@qrmaster/types';

const STORAGE_KEY = 'qrm.mobile.locale';

interface I18nValue {
  locale: Locale;
  isRtl: boolean;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
}

const I18nContext = React.createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = React.useState<Locale>('en');

  React.useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (active && isLocale(stored)) setLocaleState(stored);
      })
      .catch(() => {
        /* storage unavailable — keep English */
      });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = React.useCallback((next: Locale) => {
    setLocaleState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      /* ignore persistence failures */
    });
  }, []);

  const value = React.useMemo<I18nValue>(
    () => ({
      locale,
      isRtl: locale === 'ar',
      setLocale,
      toggleLocale: () => setLocale(locale === 'ar' ? 'en' : 'ar'),
      t: (key, params) => translate(locale, key, params),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = React.useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
