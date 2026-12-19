'use client';

import * as React from 'react';
import { ToastProvider, TooltipProvider } from '@qrmaster/ui';
import { AdminProvider } from '@/lib/admin-context';
import { I18nProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AdminProvider>
            <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
          </AdminProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
