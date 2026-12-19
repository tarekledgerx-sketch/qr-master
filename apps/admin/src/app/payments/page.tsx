'use client';

import * as React from 'react';
import { CircleDollarSign, CreditCard, RefreshCw, TriangleAlert } from 'lucide-react';
import type { PaymentStatus } from '@qrmaster/types';
import {
  Badge,
  Button,
  Card,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatCard,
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
import { fetchPayments, fetchProfiles, type AdminProfileRow } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

const PAGE_SIZE = 10;

const STATUS_VARIANT: Record<PaymentStatus, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  succeeded: 'success',
  pending: 'warning',
  failed: 'destructive',
  refunded: 'secondary',
};

export default function PaymentsPage() {
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([fetchPayments(), fetchProfiles()]).then(([payments, profiles]) => ({ payments, profiles })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | PaymentStatus>('all');

  const profileByUser = React.useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const profile of data?.profiles ?? []) map.set(profile.id, profile);
    return map;
  }, [data]);

  const summary = React.useMemo(() => {
    const payments = data?.payments ?? [];
    const succeeded = payments.filter((p) => p.status === 'succeeded');
    const failed = payments.filter((p) => p.status === 'failed');
    return {
      collected: succeeded.reduce((sum, p) => sum + p.amountUsd, 0),
      succeeded: succeeded.length,
      failed: failed.length,
      pending: payments.filter((p) => p.status === 'pending').length,
    };
  }, [data]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.payments ?? []).filter((payment) => {
      if (statusFilter !== 'all' && payment.status !== statusFilter) return false;
      if (!query) return true;
      const email = profileByUser.get(payment.userId)?.email ?? '';
      return (
        email.toLowerCase().includes(query) ||
        payment.description.toLowerCase().includes(query) ||
        (payment.providerPaymentId ?? '').toLowerCase().includes(query)
      );
    });
  }, [data, search, statusFilter, profileByUser]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, statusFilter, setPage]);

  return (
    <div>
      <PageHeader
        title={t('admin.payments.title')}
        description={t('admin.payments.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={CircleDollarSign}
          accent="emerald"
          label={t('billing.amount')}
          value={formatCurrency(summary.collected)}
          hint={`${formatNumber(summary.succeeded)} · ${t('payment.succeeded')}`}
        />
        <StatCard
          icon={CreditCard}
          accent="primary"
          label={t('admin.payments.title')}
          value={formatNumber(data?.payments.length ?? 0)}
          hint={`${formatNumber(summary.pending)} · ${t('payment.pending')}`}
        />
        <StatCard
          icon={TriangleAlert}
          accent="amber"
          label={t('billing.status')}
          value={formatNumber(summary.failed)}
          hint={t('payment.failed')}
        />
      </div>

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder={t('admin.users.search')} />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
              <SelectTrigger className="w-[160px]" aria-label={t('billing.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="succeeded">{t('payment.succeeded')}</SelectItem>
                <SelectItem value="pending">{t('payment.pending')}</SelectItem>
                <SelectItem value="failed">{t('payment.failed')}</SelectItem>
                <SelectItem value="refunded">{t('payment.refunded')}</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {data?.payments.length ?? 0}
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
              <Th>{t('billing.date')}</Th>
              <Th>{t('admin.users')}</Th>
              <Th>{t('admin.payments.title')}</Th>
              <Th>{t('admin.provider')}</Th>
              <Th className="text-end">{t('billing.amount')}</Th>
              <Th>{t('billing.status')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map((payment) => {
              const owner = profileByUser.get(payment.userId);
              return (
                <tr key={payment.id} className="hover:bg-muted/20">
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(payment.createdAt)}</Td>
                  <Td>
                    <p className="max-w-[200px] truncate text-xs font-medium" dir="ltr">
                      {owner?.email ?? payment.userId}
                    </p>
                  </Td>
                  <Td>
                    <p className="max-w-[280px] truncate font-medium">{payment.description || '—'}</p>
                    <p className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {payment.providerPaymentId ?? payment.id}
                    </p>
                  </Td>
                  <Td>
                    <Badge variant="outline" className="capitalize">
                      {payment.provider}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-end font-semibold tabular-nums">
                    {formatCurrency(payment.amountUsd, payment.currency)}
                  </Td>
                  <Td>
                    <Badge variant={STATUS_VARIANT[payment.status]}>
                      {t(`payment.${payment.status}` as `payment.${PaymentStatus}`)}
                    </Badge>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>
    </div>
  );
}
