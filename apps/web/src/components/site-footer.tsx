'use client';

import Link from 'next/link';
import { Github, Heart } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { BASE_PATH } from '@/lib/config';
import { BrandLink } from './brand-link';

export function SiteFooter() {
  const { t } = useI18n();
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-border/60 bg-muted/30">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <BrandLink />
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{t('app.description')}</p>
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            {t('footer.status')}
          </p>
        </div>

        <FooterColumn
          title={t('landing.footer.product')}
          links={[
            { href: '/generator', label: t('nav.generator') },
            { href: '/scanner', label: t('nav.scanner') },
            { href: '/pricing', label: t('nav.pricing') },
            { href: '/dashboard', label: t('common.dashboard') },
          ]}
        />
        <FooterColumn
          title={t('landing.footer.resources')}
          links={[
            { href: '/#features', label: t('nav.features') },
            { href: '/#how', label: t('landing.how.title') },
            { href: '/#faq', label: t('pricing.faq.title') },
          ]}
        />
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">{t('landing.footer.legal')}</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              <a
                className="transition hover:text-foreground"
                href="https://github.com/tarekledgerx-sketch/qr-master"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Github className="size-4" /> GitHub
                </span>
              </a>
            </li>
            <li>
              <Link className="transition hover:text-foreground" href="/privacy">
                {t('landing.footer.privacy')}
              </Link>
            </li>
            <li>
              <Link className="transition hover:text-foreground" href="/terms">
                {t('landing.footer.terms')}
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-xs text-muted-foreground sm:flex-row">
          <p>
            © {year} QR Master. {t('landing.footer.rights')}
          </p>
          <p className="inline-flex items-center gap-1.5">
            {t('footer.builtWith')} <Heart className="size-3.5 text-rose-500" />
          </p>
        </div>
      </div>
      <span className="hidden">{BASE_PATH}</span>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: Array<{ href: string; label: string }>;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="space-y-2 text-sm text-muted-foreground">
        {links.map((link) => (
          <li key={link.href}>
            {link.href.includes('#') ? (
              <a className="transition hover:text-foreground" href={`${BASE_PATH}${link.href}`}>
                {link.label}
              </a>
            ) : (
              <Link className="transition hover:text-foreground" href={link.href}>
                {link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
