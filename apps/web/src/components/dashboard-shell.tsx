'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  CreditCard,
  ExternalLink,
  FolderOpen,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Menu,
  Plus,
  QrCode,
  ScanLine,
  Settings,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Progress,
  cn,
} from '@qrmaster/ui';
import { BrandLink } from '@/components/brand-link';
import { LocaleToggle, ThemeToggle } from '@/components/toggles';
import { useAuth } from '@/lib/auth';
import { BASE_PATH } from '@/lib/config';
import { DashboardProvider, useDashboard } from '@/lib/dashboard-context';
import { useI18n } from '@/lib/i18n';

const NAV_ITEMS: Array<{ href: string; labelKey: MessageKey; icon: React.ComponentType<{ className?: string }>; exact?: boolean }> = [
  { href: '/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/codes', labelKey: 'nav.myQr', icon: QrCode },
  { href: '/dashboard/links', labelKey: 'nav.links', icon: Link2 },
  { href: '/dashboard/generator', labelKey: 'nav.generator', icon: Sparkles },
  { href: '/dashboard/scanner', labelKey: 'nav.scanner', icon: ScanLine },
  { href: '/dashboard/folders', labelKey: 'nav.folders', icon: FolderOpen },
  { href: '/dashboard/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
  { href: '/dashboard/billing', labelKey: 'nav.billing', icon: CreditCard },
  { href: '/dashboard/settings', labelKey: 'nav.settings', icon: Settings },
];

function isActive(pathname: string | null, href: string, exact?: boolean): boolean {
  if (!pathname) return false;
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (exact) return clean === href;
  return clean === href || clean.startsWith(`${href}/`);
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, mode } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [nextPath, setNextPath] = React.useState('/dashboard');

  React.useEffect(() => {
    if (typeof window !== 'undefined' && pathname && pathname.startsWith('/dashboard')) {
      setNextPath(`${pathname.replace(/\/+$/, '') || '/dashboard'}${window.location.search}`);
    }
  }, [pathname]);

  React.useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
    }
  }, [loading, user, nextPath, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Loader2 className="size-7 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <DashboardProvider user={user}>
      <DashboardLayout mode={mode}>{children}</DashboardLayout>
    </DashboardProvider>
  );
}

function DashboardLayout({ children, mode }: { children: React.ReactNode; mode: 'cloud' | 'local' }) {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const { codes, planId, limits, loading } = useDashboard();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const active = codes.filter((c) => !c.archived);
  const staticCount = active.filter((c) => c.mode === 'static').length;
  const dynamicCount = active.filter((c) => c.mode === 'dynamic').length;
  const staticPct = limits.maxStaticQr > 0 ? Math.min(100, (staticCount / limits.maxStaticQr) * 100) : 0;
  const dynamicPct = limits.maxDynamicQr > 0 ? Math.min(100, (dynamicCount / limits.maxDynamicQr) * 100) : 0;

  const currentTitle = (() => {
    const clean = (pathname ?? '').replace(/\/+$/, '');
    if (clean === '/dashboard') return t('nav.overview');
    if (clean.startsWith('/dashboard/codes/view')) return t('codes.detail.title');
    if (clean === '/dashboard/codes') return t('codes.title');
    if (clean === '/dashboard/links') return t('links.title');
    if (clean === '/dashboard/generator') return t('gen.title');
    if (clean === '/dashboard/scanner') return t('scan.title');
    if (clean === '/dashboard/folders') return t('folders.title');
    if (clean === '/dashboard/analytics') return t('analytics.title');
    if (clean === '/dashboard/billing') return t('billing.title');
    if (clean === '/dashboard/settings') return t('settings.title');
    return t('common.dashboard');
  })();

  const handleSignOut = async () => {
    await signOut();
    router.replace('/');
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <BrandLink />
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label={t('common.close')}
        >
          <X className="size-4" />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label={t('common.dashboard')}>
        {NAV_ITEMS.map((item) => {
          const selected = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              aria-current={selected ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                selected
                  ? 'bg-primary/10 text-primary shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <item.icon className="size-[18px] shrink-0" />
              {t(item.labelKey)}
            </Link>
          );
        })}
        {user && (user.role === 'admin' || user.role === 'super_admin') ? (
          <a
            href={`${BASE_PATH}/admin/`}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <Shield className="size-[18px] shrink-0" />
            {t('nav.admin')}
            <ExternalLink className="ms-auto size-3.5 opacity-60" />
          </a>
        ) : null}
      </nav>

      <div className="space-y-3 border-t border-border/60 p-4">
        <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">{t('dash.quota')}</span>
            <Badge variant="outline" className="bg-background">
              {t(`plan.${planId}` as MessageKey)}
            </Badge>
          </div>
          {loading ? (
            <div className="space-y-2">
              <div className="h-2 animate-pulse rounded-full bg-muted" />
              <div className="h-2 animate-pulse rounded-full bg-muted" />
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>{t('dash.quota.static')}</span>
                  <span className="tabular-nums">
                    {staticCount} / {limits.maxStaticQr}
                  </span>
                </div>
                <Progress value={staticPct} className="h-1.5" indicatorClassName={staticPct >= 100 ? 'bg-destructive' : undefined} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>{t('dash.quota.dynamic')}</span>
                  <span className="tabular-nums">
                    {dynamicCount} / {limits.maxDynamicQr}
                  </span>
                </div>
                <Progress value={dynamicPct} className="h-1.5" indicatorClassName={dynamicPct >= 100 ? 'bg-destructive' : undefined} />
              </div>
            </div>
          )}
          {planId === 'free' ? (
            <Button size="sm" variant="outline" className="mt-3 w-full" asChild>
              <Link href="/dashboard/billing">
                <Sparkles className="size-3.5" /> {t('common.upgrade')}
              </Link>
            </Button>
          ) : null}
        </div>
        <Button size="sm" className="w-full" asChild>
          <Link href="/dashboard/generator">
            <Plus className="size-4" /> {t('dash.newCode')}
          </Link>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/20">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 border-e border-border/60 bg-background lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t('common.close')}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw] animate-in slide-in-from-left border-e border-border/60 bg-background shadow-2xl rtl:animate-in rtl:slide-in-from-right">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:ps-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/60 bg-background/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label={t('nav.menu')}
            >
              <Menu className="size-5" />
            </Button>
            <h1 className="truncate text-base font-bold sm:text-lg">{currentTitle}</h1>
          </div>
          <div className="flex items-center gap-1">
            <LocaleToggle />
            <ThemeToggle />
            <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 px-2">
                  <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                    {(user?.fullName || user?.email || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[8rem] truncate text-sm sm:inline">
                    {user?.fullName || user?.email.split('@')[0]}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/settings">
                    <Settings /> {t('common.settings')}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE_PATH}/`}>
                    <ExternalLink /> {t('app.name')}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => void handleSignOut()}>
                  <LogOut /> {t('common.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          {mode === 'local' ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <strong className="font-semibold">{t('common.localMode')}:</strong> {t('common.localModeHint')}
              </span>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
