import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms of Service' };

export default function TermsPage() {
  return (
    <article className="container-page prose prose-slate max-w-3xl py-16 dark:prose-invert">
      <h1 className="text-3xl font-extrabold tracking-tight">Terms of Service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 2026</p>

      <h2 className="mt-8 text-xl font-bold">Acceptable use</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        You may use QR Master to create QR codes for lawful purposes. You must not use dynamic QR codes to
        distribute malware, phishing pages, illegal content, or spam, or to abuse redirect functionality. We may
        disable codes that violate these rules and suspend accounts responsible for repeated abuse.
      </p>

      <h2 className="mt-8 text-xl font-bold">Your content</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        You keep ownership of the content you encode. You are responsible for ensuring you have the right to share
        links, contact details and files you turn into QR codes. Static QR codes are generated locally in your
        browser.
      </p>

      <h2 className="mt-8 text-xl font-bold">Dynamic QR codes and redirects</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Dynamic codes point to a short link that resolves to the destination you configure. Destinations must be
        public http(s) URLs. Private network addresses, embedded credentials and non-web schemes are rejected to
        protect scanners. Paused, expired or disabled codes show an unavailable page instead of redirecting.
      </p>

      <h2 className="mt-8 text-xl font-bold">Subscriptions</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Paid plans renew automatically until cancelled. Plan changes take effect as described on the pricing page.
        Where live payments are not enabled, no charges are made and paid features remain locked.
      </p>

      <h2 className="mt-8 text-xl font-bold">Service availability</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        The service is provided on an &quot;as is&quot; basis without warranties. We aim for high availability but do not
        guarantee uninterrupted service. Always test a printed QR code before a large print run.
      </p>

      <h2 className="mt-8 text-xl font-bold">Contact</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Reach the maintainers through{' '}
        <a className="text-primary underline" href="https://github.com/tarekledgerx-sketch/qr-master">
          github.com/tarekledgerx-sketch/qr-master
        </a>
        .
      </p>
    </article>
  );
}
