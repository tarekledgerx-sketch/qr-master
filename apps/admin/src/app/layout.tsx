import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AdminGate } from '@/components/admin-gate';
import { Providers } from '@/components/providers';
import { SITE_URL } from '@/lib/config';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'QR Master Admin Console',
    template: '%s · QR Master Admin',
  },
  description: 'Operations console for QR Master: users, QR moderation, plans, payments, abuse reports and audit logs.',
  applicationName: 'QR Master Admin',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d16' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Applies persisted theme + locale before first paint to avoid flashes. Uses the
// same storage keys as the web app so preferences stay consistent on one origin.
const bootstrapScript = `(function(){try{var t=localStorage.getItem('qrm.theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);var l=localStorage.getItem('qrm.locale');if(l==='ar'){document.documentElement.lang='ar';document.documentElement.dir='rtl';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrapScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen font-sans">
        <Providers>
          <AdminGate>{children}</AdminGate>
        </Providers>
      </body>
    </html>
  );
}
