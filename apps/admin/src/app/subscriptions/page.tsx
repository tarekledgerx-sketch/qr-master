'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import type { PlanId } from '@qrmaster/types';
import {
  Badge,
  Button,
  Card,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
} from '@qrmaster/ui';
import {
  PageHeader,
  SearchInput,
  TableCard,
  TablePagination,
  Td,
  Th,
} from '@/components/page-parts';
import {
  effectivePlan,
  fetchProfiles,
  fetchSubscriptions,
  type AdminProfileRow,
  type AdminSubscriptionRow,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

const PAGE_SIZE = 10;

const SUB_STATUS_VARIANT: Record<AdminSubscriptionRow['status'], 'success' | 'warning' | 'secondary' | 'destructive'> = {
  active: 'success',
  trialing: 'success',
  past_due: 'warning',
  canceled: 'secondary',
  incomplete: 'warning',
};

export default function SubscriptionsPage() {
  const { t, formatDate } = useI18n();
  const { data, loading, error, reload } = useAsync(
    () =>
      Promise.all([fetchSubscriptions(), fetchProfiles()]).then(([subscriptions, profiles]) => ({
        subscriptions,
        profiles,
      })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [planFilter, setPlanFilter] = React.useState<'all' | PlanId>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | AdminSubscriptionRow['status']>('all');

  const profileByUser = React.useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const profile of data?.profiles ?? []) map.set(profile.id, profile);
    return map;
  }, [data]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = React.useMemo(() => new Date(), []);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.subscriptions ?? []).filter((sub) => {
      if (planFilter !== 'all' && effectivePlan(sub, now) !== planFilter) return false;
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (!query) return true;
      const email = profileByUser.get(sub.userId)?.email ?? '';
      return (
        email.toLowerCase().includes(query) ||
        (sub.providerSubscriptionId ?? '').toLowerCase().includes(query)
      );
    });
  }, [data, search, planFilter, statusFilter, profileByUser, now]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, planFilter, statusFilter, setPage]);

  return (
    <div>
      <PageHeader
        title={t('admin.subs.title')}
        description={t('admin.subs.subtitle')}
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
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
            >
              <SelectTrigger className="w-[150px]" aria-label={t('billing.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="active">active</SelectItem>
                <SelectItem value="trialing">trialing</SelectItem>
                <SelectItem value="past_due">past_due</SelectItem>
                <SelectItem value="canceled">canceled</SelectItem>
                <SelectItem value="incomplete">incomplete</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {data?.subscriptions.length ?? 0}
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
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-border/60 bg-muted/30">
            <tr>
              <Th>{t('admin.users')}</Th>
              <Th>{t('admin.users.plan')}</Th>
              <Th>{t('billing.status')}</Th>
              <Th>{t('admin.provider')}</Th>
              <Th>{t('admin.periodEnd')}</Th>
              <Th>{t('admin.recorded')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map((sub) => {
              const owner = profileByUser.get(sub.userId);
              const planId = effectivePlan(sub, now);
              return (
                <tr key={sub.id} className="hover:bg-muted/20">
                  <Td>
                    <p className="max-w-[220px] truncate font-medium" dir="ltr">
                      {owner?.email ?? sub.userId}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {owner?.fullName || '—'}
                    </p>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={planId === 'free' ? 'outline' : planId === 'pro' ? 'default' : 'warning'}>
                        {t(`plan.${planId}` as MessageKey)}
                      </Badge>
                      {sub.planId !== planId ? (
                        <span className="text-[11px] text-muted-foreground" dir="ltr">
                          ({sub.planId})
                        </span>
                      ) : null}
                    </div>
                  </Td>
                  <Td>
                    <Badge variant={SUB_STATUS_VARIANT[sub.status]}>{sub.status}</Badge>
                  </Td>
                  <Td>
                    <p className="text-xs font-medium capitalize">{sub.provider}</p>
                    <p className="max-w-[180px] truncate font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {sub.providerSubscriptionId ?? '—'}
                    </p>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {sub.currentPeriodEnd ? formatDate(sub.currentPeriodEnd) : t('common.never')}
                    {sub.cancelAtPeriodEnd ? (
                      <div className="mt-0.5">
                        <Badge variant="warning">{t('billing.cancel')}</Badge>
                      </div>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(sub.createdAt)}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>

    </div>
  );
}
