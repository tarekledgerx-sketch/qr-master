import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return (
    <article className="container-page prose prose-slate max-w-3xl py-16 dark:prose-invert">
      <h1 className="text-3xl font-extrabold tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 2026</p>

      <h2 className="mt-8 text-xl font-bold">What we collect</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        QR Master is designed around data minimisation. When you create an account we store your email address,
        display name and optional avatar URL. When someone scans one of your <strong>dynamic</strong> QR codes we
        record the time, a coarse device category (mobile, tablet, desktop), browser family, operating system
        family, and the country/region reported by the hosting edge network. We do not store IP addresses,
        precise locations, or advertising identifiers for scan analytics.
      </p>

      <h2 className="mt-8 text-xl font-bold">What we do not do</h2>
      <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm text-muted-foreground">
        <li>We do not sell personal data.</li>
        <li>We do not build profiles of individual people from IP addresses.</li>
        <li>We do not claim an analytics figure counts unique humans — only scans.</li>
        <li>We do not run third-party advertising trackers in the application.</li>
      </ul>

      <h2 className="mt-8 text-xl font-bold">Local mode</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        When no backend is configured, all data — accounts, QR codes, folders and scan history — stays in your
        browser&apos;s local storage and never leaves your device. Passwords in local mode are stored only as salted
        PBKDF2 hashes.
      </p>

      <h2 className="mt-8 text-xl font-bold">Static QR codes</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Static QR codes are rendered entirely in your browser. Their content is never sent to our servers, even in
        cloud mode.
      </p>

      <h2 className="mt-8 text-xl font-bold">Retention and your rights</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Scan events are retained according to your plan (30 days on Free, 1 year on Pro, 3 years on Business). You
        can delete individual QR codes or your entire account at any time from Settings, which removes your codes
        and their scan events. To exercise access or deletion rights, use the in-app controls or contact the
        project maintainers through the GitHub repository.
      </p>

      <h2 className="mt-8 text-xl font-bold">Contact</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Questions about privacy can be raised in the project repository:{' '}
        <a className="text-primary underline" href="https://github.com/tarekledgerx-sketch/qr-master">
          github.com/tarekledgerx-sketch/qr-master
        </a>
        .
      </p>
    </article>
  );
}
