'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  CreditCard,
  FileClock,
  Flag,
  Globe,
  Languages,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  Package,
  QrCode,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Field,
  Input,
  Skeleton,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useAdmin } from '@/lib/admin-context';
import { WEB_APP_URL } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

interface NavItem {
  href: string;
  labelKey: MessageKey;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { href: '/', labelKey: 'admin.overview', icon: LayoutDashboard },
  { href: '/users', labelKey: 'admin.users', icon: Users },
  { href: '/codes', labelKey: 'admin.qr.title', icon: QrCode },
  { href: '/subscriptions', labelKey: 'nav.subscriptions', icon: BarChart3 },
  { href: '/payments', labelKey: 'nav.payments', icon: CreditCard },
  { href: '/plans', labelKey: 'nav.plans', icon: Package },
  { href: '/reports', labelKey: 'nav.reports', icon: Flag },
  { href: '/audit', labelKey: 'nav.audit', icon: FileClock },
  { href: '/platform', labelKey: 'admin.platform.title', icon: Settings2 },
];

function normalizePath(pathname: string | null): string {
  const path = (pathname ?? '/').replace(/\/+$/, '');
  return path === '' ? '/' : path;
}

function BrandMark() {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,var(--brand-from,#6366f1),var(--brand-mid,#8b5cf6),var(--brand-to,#d946ef))] text-white shadow-lg shadow-primary/25">
      <ShieldCheck className="size-5" />
    </span>
  );
}

function TopControls() {
  const { t, locale, toggleLocale } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleLocale}
        aria-label={t('common.language')}
        title={t('common.language')}
      >
        <Languages className="size-4" />
        <span className="text-xs font-semibold">{locale === 'ar' ? 'English' : 'العربية'}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
        aria-label={t('common.theme')}
        title={t('common.theme')}
      >
        {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>
    </div>
  );
}

function CenteredCard({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <div className="pointer-events-none absolute inset-0 bg-dots opacity-50" aria-hidden />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-sm font-extrabold tracking-tight">{t('admin.title')}</span>
        </Link>
        <TopControls />
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

function SignInView() {
  const { t } = useI18n();
  const { signIn } = useAdmin();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('validation.required');
      return;
    }
    setBusy(true);
    try {
      const result = await signIn(email, password);
      if (!result.ok) setError(result.error ?? 'error.generic');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 shadow-glow sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <BrandMark />
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">{t('admin.title')}</h1>
          <p className="text-xs text-muted-foreground">{t('admin.subtitle')}</p>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">{t('admin.signInHint')}</p>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{t(error as MessageKey)}</AlertDescription>
          </Alert>
        ) : null}
        <Field label={t('auth.email')} htmlFor="admin-email">
          <Input
            id="admin-email"
            type="email"
            dir="ltr"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
          />
        </Field>
        <Field label={t('auth.password')} htmlFor="admin-password">
          <Input
            id="admin-password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
          {t('auth.login.submit')}
        </Button>
      </form>
      <div className="mt-5 text-center">
        <a
          href={WEB_APP_URL}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" /> {t('admin.backToApp')}
        </a>
      </div>
    </Card>
  );
}

function UnconfiguredView() {
  const { t } = useI18n();
  return (
    <Card className="p-6 sm:p-8">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
        <ShieldAlert className="size-6" />
      </span>
      <h1 className="text-lg font-bold">{t('admin.backendRequired')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('admin.backendRequiredHint')}</p>
      <p className="mt-3 rounded-xl border border-border/70 bg-muted/40 p-3 font-mono text-[11px] text-muted-foreground" dir="ltr">
        NEXT_PUBLIC_SUPABASE_URL · NEXT_PUBLIC_SUPABASE_ANON_KEY
      </p>
      <a
        href={WEB_APP_URL}
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('admin.backToApp')}
      </a>
    </Card>
  );
}

function BlockedView() {
  const { status, profile, error, signOut, refresh } = useAdmin();
  const { t } = useI18n();
  const [busy, setBusy] = React.useState(false);

  const titleKey: MessageKey =
    status === 'forbidden'
      ? 'admin.roleRequired'
      : status === 'suspended'
        ? 'auth.suspended'
        : 'error.generic';
  const hintKey: MessageKey =
    status === 'forbidden' ? 'admin.roleRequiredHint' : status === 'error' ? 'error.network' : 'error.generic';

  return (
    <Card className="p-6 text-center sm:p-8">
      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <ShieldAlert className="size-6" />
      </span>
      <h1 className="text-lg font-bold">{t(titleKey)}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t(hintKey)}</p>
      {profile?.email ? (
        <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
          {profile.email}
        </p>
      ) : null}
      {status === 'error' && error && error !== 'network' ? (
        <p className="mt-2 break-words text-xs text-muted-foreground" dir="ltr">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-col gap-2">
        {status === 'error' ? (
          <Button variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-4" /> {t('common.retry')}
          </Button>
        ) : null}
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void signOut().finally(() => setBusy(false));
          }}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
          {t('common.signOut')}
        </Button>
      </div>
      <a
        href={WEB_APP_URL}
        className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className="size-3.5 rtl:rotate-180" /> {t('admin.backToApp')}
      </a>
    </Card>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { profile, signOut, isSuperAdmin } = useAdmin();
  const { toast } = useToast();
  const pathname = usePathname();
  const path = normalizePath(pathname);
  const [signingOut, setSigningOut] = React.useState(false);

  // Gate header needs the real translator; CenteredCard's placeholder helper is
  // not used in the ready shell.
  const activeItem = NAV.find((item) => item.href === path) ?? NAV[0]!;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      toast({ title: t('common.signOut'), variant: 'success' });
    } finally {
      setSigningOut(false);
    }
  };

  const roleKey: MessageKey =
    profile?.role === 'super_admin' ? 'admin.role.super_admin' : profile?.role === 'admin' ? 'admin.role.admin' : 'admin.role.user';

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e border-border/70 bg-card/50 lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <BrandMark />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight">{t('admin.title')}</p>
            <p className="truncate text-[11px] text-muted-foreground">QR Master</p>
          </div>
        </div>
        <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label={t('admin.title')}>
          {NAV.map((item) => {
            const active = item.href === path;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <item.icon className="size-4 shrink-0" />
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border/70 p-3">
          <a
            href={WEB_APP_URL}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <Globe className="size-3.5" /> {t('admin.backToApp')}
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <span className="lg:hidden">
                <BrandMark />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold sm:text-base">{t(activeItem.labelKey)}</p>
                <p className="hidden truncate text-xs text-muted-foreground sm:block">{t('admin.subtitle')}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <TopControls />
              <div className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden />
              <div className="hidden items-center gap-2 sm:flex">
                <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {(profile?.fullName || profile?.email || '?').slice(0, 1).toUpperCase()}
                </span>
                <div className="max-w-[150px]">
                  <p className="truncate text-xs font-semibold" dir="ltr">
                    {profile?.email}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{t(roleKey)}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                aria-label={t('common.signOut')}
                title={t('common.signOut')}
              >
                {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              </Button>
            </div>
          </div>
          {/* Mobile nav */}
          <nav className="scrollbar-thin flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" aria-label={t('admin.title')}>
            {NAV.map((item) => {
              const active = item.href === path;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                    active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  <item.icon className="size-3.5" /> {t(item.labelKey)}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { status } = useAdmin();

  if (status === 'ready') return <Shell>{children}</Shell>;
  if (status === 'signedOut') {
    return (
      <CenteredCard>
        <SignInView />
      </CenteredCard>
    );
  }
  if (status === 'unconfigured') {
    return (
      <CenteredCard>
        <UnconfiguredView />
      </CenteredCard>
    );
  }
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-6 animate-spin text-primary" />
        <Skeleton className="h-3 w-28" />
      </div>
    );
  }
  return (
    <CenteredCard>
      <BlockedView />
    </CenteredCard>
  );
}
