'use client';

import * as React from 'react';
import { Ban, CheckCircle2, RefreshCw, UserRound, Users } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import type { PlanId } from '@qrmaster/types';
import { firstIssue, suspendUserSchema } from '@qrmaster/validation';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
  useToast,
} from '@qrmaster/ui';
import {
  PageHeader,
  ReasonDialog,
  SearchInput,
  TableCard,
  TablePagination,
  Td,
  Th,
} from '@/components/page-parts';
import { useAdmin } from '@/lib/admin-context';
import {
  effectivePlan,
  fetchProfiles,
  fetchSubscriptions,
  setUserStatus,
  type AdminProfileRow,
  type AdminSubscriptionRow,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

interface UserRowView {
  profile: AdminProfileRow;
  subscription: AdminSubscriptionRow | undefined;
  planId: PlanId;
}

const PAGE_SIZE = 10;

export default function UsersPage() {
  const { t, formatDate, formatRelative } = useI18n();
  const { profile: self, isSuperAdmin } = useAdmin();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([fetchProfiles(), fetchSubscriptions()]).then(([profiles, subscriptions]) => ({ profiles, subscriptions })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'suspended'>('all');
  const [planFilter, setPlanFilter] = React.useState<'all' | PlanId>('all');

  const [suspendTarget, setSuspendTarget] = React.useState<AdminProfileRow | null>(null);
  const [reactivateTarget, setReactivateTarget] = React.useState<AdminProfileRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const rows = React.useMemo<UserRowView[]>(() => {
    if (!data) return [];
    const subByUser = new Map(data.subscriptions.map((sub) => [sub.userId, sub]));
    return data.profiles.map((profile) => {
      const subscription = subByUser.get(profile.id);
      return { profile, subscription, planId: effectivePlan(subscription) };
    });
  }, [data]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.profile.status !== statusFilter) return false;
      if (planFilter !== 'all' && row.planId !== planFilter) return false;
      if (!query) return true;
      return (
        row.profile.email.toLowerCase().includes(query) ||
        row.profile.fullName.toLowerCase().includes(query) ||
        row.profile.id.toLowerCase().includes(query)
      );
    });
  }, [rows, search, statusFilter, planFilter]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, statusFilter, planFilter, setPage]);

  const confirmSuspend = async (reason: string) => {
    if (!suspendTarget) return;
    const parsed = suspendUserSchema.safeParse({ userId: suspendTarget.id, reason });
    if (!parsed.success) {
      toast({ title: t(firstIssue(parsed.error) as MessageKey), variant: 'error' });
      return;
    }
    setBusy(true);
    try {
      await setUserStatus(self?.email ?? '', suspendTarget, 'suspended', parsed.data.reason);
      toast({ title: t('common.saved'), description: suspendTarget.email, variant: 'success' });
      setSuspendTarget(null);
      reload();
    } catch (err) {
      toast({ title: t((err instanceof Error ? err.message : 'error.generic') as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const confirmReactivate = async () => {
    if (!reactivateTarget) return;
    setBusy(true);
    try {
      await setUserStatus(self?.email ?? '', reactivateTarget, 'active', 'Reactivated via admin console');
      toast({ title: t('common.saved'), description: reactivateTarget.email, variant: 'success' });
      setReactivateTarget(null);
      reload();
    } catch (err) {
      toast({ title: t((err instanceof Error ? err.message : 'error.generic') as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const canModerate = (target: AdminProfileRow): boolean => {
    if (self?.id === target.id) return false;
    if (target.role === 'super_admin' && !isSuperAdmin) return false;
    return true;
  };

  return (
    <div>
      <PageHeader
        title={t('admin.users')}
        description={t('admin.users.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder={t('admin.users.search')} />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
              <SelectTrigger className="w-[150px]" aria-label={t('admin.users.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="active">{t('common.active')}</SelectItem>
                <SelectItem value="suspended">{t('admin.suspended')}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={planFilter} onValueChange={(value) => setPlanFilter(value as typeof planFilter)}>
              <SelectTrigger className="w-[150px]" aria-label={t('admin.users.plan')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="free">{t('plan.free')}</SelectItem>
                <SelectItem value="pro">{t('plan.pro')}</SelectItem>
                <SelectItem value="business">{t('plan.business')}</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {rows.length}
            </Badge>
          </div>
        </div>
      </Card>

      <TableCard
        loading={loading}
        error={error}
        onRetry={reload}
        empty={!loading && !error && filtered.length === 0}
        footer={<TablePagination page={page} pageCount={pageCount} onPageChange={setPage} />}
      >
        <table className="w-full min-w-[880px] text-sm">
          <thead className="border-b border-border/60 bg-muted/30">
            <tr>
              <Th>{t('admin.users')}</Th>
              <Th>{t('admin.users.role')}</Th>
              <Th>{t('admin.users.plan')}</Th>
              <Th>{t('admin.users.status')}</Th>
              <Th>{t('admin.users.joined')}</Th>
              <Th>{t('admin.users.lastActive')}</Th>
              <Th className="text-end">{t('common.actions')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map(({ profile, subscription, planId }) => {
              const initial = (profile.fullName || profile.email || '?').slice(0, 1).toUpperCase();
              return (
                <tr key={profile.id} className="hover:bg-muted/20">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-xs font-bold text-primary">
                        {initial}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{profile.fullName || '—'}</p>
                        <p className="truncate text-xs text-muted-foreground" dir="ltr">
                          {profile.email}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge variant={profile.role === 'super_admin' ? 'default' : profile.role === 'admin' ? 'default' : 'secondary'}>
                      {profile.role === 'super_admin' ? (
                        <>
                          <Users className="size-3" /> {t('admin.role.super_admin')}
                        </>
                      ) : profile.role === 'admin' ? (
                        t('admin.role.admin')
                      ) : (
                        t('admin.role.user')
                      )}
                    </Badge>
                  </Td>
                  <Td>
                    <div className="space-y-1">
                      <Badge variant={planId === 'free' ? 'outline' : planId === 'pro' ? 'default' : 'warning'}>
                        {t(`plan.${planId}` as MessageKey)}
                      </Badge>
                      {subscription && subscription.cancelAtPeriodEnd ? (
                        <p className="text-[11px] text-muted-foreground">
                          {t('billing.cancelsOn', {
                            date: subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : '',
                          })}
                        </p>
                      ) : null}
                    </div>
                  </Td>
                  <Td>
                    <Badge variant={profile.status === 'active' ? 'success' : 'destructive'}>
                      {profile.status === 'active' ? t('common.active') : t('admin.suspended')}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(profile.createdAt)}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {profile.lastActiveAt ? formatRelative(profile.lastActiveAt) : t('common.never')}
                  </Td>
                  <Td className="text-end">
                    {canModerate(profile) ? (
                      profile.status === 'active' ? (
                        <Button variant="outline" size="sm" onClick={() => setSuspendTarget(profile)}>
                          <Ban className="size-3.5" /> {t('admin.users.suspend')}
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setReactivateTarget(profile)}>
                          <CheckCircle2 className="size-3.5" /> {t('admin.users.reactivate')}
                        </Button>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <UserRound className="size-3.5" /> {profile.id === self?.id ? t('common.profile') : '—'}
                      </span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>

      <ReasonDialog
        open={suspendTarget !== null}
        onOpenChange={(open) => !open && setSuspendTarget(null)}
        title={t('admin.users.suspend')}
        description={
          suspendTarget
            ? t('admin.users.suspendConfirm', { email: suspendTarget.email })
            : undefined
        }
        confirmLabel={t('admin.users.suspend')}
        reasonLabel={t('admin.suspendReason')}
        loading={busy}
        onConfirm={confirmSuspend}
      />

      <ConfirmDialog
        open={reactivateTarget !== null}
        onOpenChange={(open) => !open && setReactivateTarget(null)}
        title={t('admin.users.reactivate')}
        description={reactivateTarget?.email}
        confirmLabel={t('admin.users.reactivate')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        destructive={false}
        onConfirm={confirmReactivate}
      />
    </div>
  );
}
