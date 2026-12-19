import AsyncStorage from '@react-native-async-storage/async-storage';
import * as React from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorScheme = 'light' | 'dark';

export interface AppColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  warning: string;
  input: string;
  cameraOverlay: string;
}

const LIGHT: AppColors = {
  background: '#f8fafc',
  surface: '#ffffff',
  surfaceMuted: '#f1f5f9',
  border: '#e2e8f0',
  text: '#0f172a',
  textMuted: '#64748b',
  primary: '#7c3aed',
  primaryText: '#ffffff',
  primarySoft: '#ede9fe',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',
  success: '#059669',
  warning: '#d97706',
  input: '#ffffff',
  cameraOverlay: 'rgba(15, 23, 42, 0.55)',
};

const DARK: AppColors = {
  background: '#0b0d16',
  surface: '#12151f',
  surfaceMuted: '#1a1e2b',
  border: '#252a3a',
  text: '#f1f5f9',
  textMuted: '#94a3b8',
  primary: '#a78bfa',
  primaryText: '#160b2e',
  primarySoft: 'rgba(167, 139, 250, 0.16)',
  danger: '#f87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  success: '#34d399',
  warning: '#fbbf24',
  input: '#161a26',
  cameraOverlay: 'rgba(0, 0, 0, 0.6)',
};

const STORAGE_KEY = 'qrm.mobile.theme';

interface ThemeValue {
  mode: ThemeMode;
  scheme: ColorScheme;
  colors: AppColors;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = React.createContext<ThemeValue | null>(null);

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = React.useState<ThemeMode>('system');

  React.useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (active && isThemeMode(stored)) setModeState(stored);
      })
      .catch(() => {
        /* storage unavailable — keep the system default */
      });
    return () => {
      active = false;
    };
  }, []);

  const setMode = React.useCallback((next: ThemeMode) => {
    setModeState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      /* ignore persistence failures */
    });
  }, []);

  const scheme: ColorScheme = mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  const value = React.useMemo<ThemeValue>(
    () => ({ mode, scheme, colors: scheme === 'dark' ? DARK : LIGHT, setMode }),
    [mode, scheme, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeValue {
  const value = React.useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme must be used inside ThemeProvider');
  return value;
}
