import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { BASE_PATH, SITE_URL } from '@/lib/config';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'QR Master — Beautiful, trackable QR codes for web, print and mobile',
    template: '%s · QR Master',
  },
  description:
    'Create custom static and dynamic QR codes for links, Wi-Fi, contacts, events and payments. Track scans, scan with your camera, and manage everything in Arabic or English.',
  applicationName: 'QR Master',
  icons: { icon: `${BASE_PATH}/favicon.svg`, shortcut: `${BASE_PATH}/favicon.svg` },
  openGraph: {
    type: 'website',
    siteName: 'QR Master',
    title: 'QR Master — Beautiful, trackable QR codes',
    description:
      'Design branded QR codes, change destinations after printing, and measure scans with privacy-first analytics.',
    url: `${SITE_URL}/`,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'QR Master — Beautiful, trackable QR codes',
    description: 'Design branded QR codes and track every scan.',
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d16' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Applies persisted theme + locale before first paint to avoid flashes.
const bootstrapScript = `(function(){try{var t=localStorage.getItem('qrm.theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);var l=localStorage.getItem('qrm.locale');if(l==='ar'){document.documentElement.lang='ar';document.documentElement.dir='rtl';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrapScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
