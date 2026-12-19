'use client';

import * as React from 'react';
import { CheckCircle2, Flag, RefreshCw, ShieldOff, XCircle } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import type { AbuseReportStatus } from '@qrmaster/types';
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
  fetchCodes,
  fetchReports,
  setCodeStatus,
  setReportStatus,
  type AdminCodeRow,
  type AdminReportRow,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

const PAGE_SIZE = 10;

const REPORT_STATUS_VARIANT: Record<AbuseReportStatus, 'warning' | 'success' | 'secondary' | 'default'> = {
  open: 'warning',
  reviewing: 'default',
  resolved: 'success',
  dismissed: 'secondary',
};

export default function ReportsPage() {
  const { t, formatDateTime } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([fetchReports(500), fetchCodes()]).then(([reports, codes]) => ({ reports, codes })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | AbuseReportStatus>('all');
  const [resolveTarget, setResolveTarget] = React.useState<AdminReportRow | null>(null);
  const [dismissTarget, setDismissTarget] = React.useState<AdminReportRow | null>(null);
  const [disableTarget, setDisableTarget] = React.useState<AdminCodeRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const codeById = React.useMemo(() => {
    const map = new Map<string, AdminCodeRow>();
    for (const code of data?.codes ?? []) map.set(code.id, code);
    return map;
  }, [data]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.reports ?? []).filter((report) => {
      if (statusFilter !== 'all' && report.status !== statusFilter) return false;
      if (!query) return true;
      const code = report.qrId ? codeById.get(report.qrId) : undefined;
      return (
        report.reason.toLowerCase().includes(query) ||
        (report.shortCode ?? '').toLowerCase().includes(query) ||
        report.details.toLowerCase().includes(query) ||
        (report.reporterEmail ?? '').toLowerCase().includes(query) ||
        (code?.name ?? '').toLowerCase().includes(query)
      );
    });
  }, [data, search, statusFilter, codeById]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, statusFilter, setPage]);

  const decide = async (report: AdminReportRow, status: 'resolved' | 'dismissed') => {
    if (!self) return;
    setBusy(true);
    try {
      await setReportStatus(self.id, report, status);
      toast({ title: t('common.saved'), variant: 'success' });
      setResolveTarget(null);
      setDismissTarget(null);
      reload();
    } catch (err) {
      toast({ title: t((err instanceof Error ? err.message : 'error.generic') as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const confirmDisable = async (reason: string) => {
    if (!disableTarget) return;
    setBusy(true);
    try {
      await setCodeStatus(self?.email ?? '', disableTarget, 'disabled', reason);
      toast({ title: t('admin.qr.disable'), description: disableTarget.name, variant: 'success' });
      setDisableTarget(null);
      reload();
    } catch (err) {
      toast({ title: t((err instanceof Error ? err.message : 'error.generic') as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t('admin.reports.title')}
        description={t('admin.reports.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder={t('admin.qr.search')} />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
              <SelectTrigger className="w-[160px]" aria-label={t('common.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="open">open</SelectItem>
                <SelectItem value="reviewing">reviewing</SelectItem>
                <SelectItem value="resolved">resolved</SelectItem>
                <SelectItem value="dismissed">dismissed</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {data?.reports.length ?? 0}
            </Badge>
          </div>
        </div>
      </Card>

      <TableCard
        loading={loading}
        error={error}
        onRetry={reload}
        empty={!loading && !error && filtered.length === 0}
        emptyLabel={t('admin.reports.empty')}
        footer={<TablePagination page={page} pageCount={pageCount} onPageChange={setPage} />}
      >
        <table className="w-full min-w-[980px] text-sm">
          <thead className="border-b border-border/60 bg-muted/30">
            <tr>
              <Th>{t('admin.qr.title')}</Th>
              <Th>{t('admin.reports.reason')}</Th>
              <Th>{t('admin.reports.reporter')}</Th>
              <Th>{t('admin.recorded')}</Th>
              <Th>{t('billing.status')}</Th>
              <Th className="text-end">{t('common.actions')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map((report) => {
              const code = report.qrId ? codeById.get(report.qrId) : undefined;
              const open = report.status === 'open' || report.status === 'reviewing';
              return (
                <tr key={report.id} className="hover:bg-muted/20">
                  <Td>
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Flag className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {code?.name ?? (report.shortCode ? `/${report.shortCode}` : t('common.unknown'))}
                        </p>
                        <p className="truncate text-xs text-muted-foreground" dir="ltr">
                          {report.shortCode ?? report.qrId ?? '—'}
                          {code ? ` · ${code.status}` : ''}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <p className="font-medium capitalize">{report.reason}</p>
                    {report.details ? (
                      <p className="max-w-[260px] whitespace-normal break-words text-xs text-muted-foreground">
                        {report.details}
                      </p>
                    ) : null}
                  </Td>
                  <Td>
                    <p className="max-w-[180px] truncate text-xs" dir="ltr">
                      {report.reporterEmail ?? '—'}
                    </p>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(report.createdAt)}
                  </Td>
                  <Td>
                    <Badge variant={REPORT_STATUS_VARIANT[report.status]}>{report.status}</Badge>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {open ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setResolveTarget(report)}
                          >
                            <CheckCircle2 className="size-3.5" /> {t('admin.reports.resolve')}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setDismissTarget(report)}>
                            <XCircle className="size-3.5" /> {t('admin.reports.dismiss')}
                          </Button>
                        </>
                      ) : null}
                      {code && code.status !== 'disabled' ? (
                        <Button variant="outline" size="sm" onClick={() => setDisableTarget(code)}>
                          <ShieldOff className="size-3.5" /> {t('admin.qr.disable')}
                        </Button>
                      ) : null}
                      {!open && (!code || code.status === 'disabled') ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : null}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>

      <ConfirmDialog
        open={resolveTarget !== null}
        onOpenChange={(open) => !open && setResolveTarget(null)}
        title={t('admin.reports.resolve')}
        description={resolveTarget?.reason}
        confirmLabel={t('admin.reports.resolve')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        destructive={false}
        onConfirm={() => (resolveTarget ? decide(resolveTarget, 'resolved') : undefined)}
      />

      <ConfirmDialog
        open={dismissTarget !== null}
        onOpenChange={(open) => !open && setDismissTarget(null)}
        title={t('admin.reports.dismiss')}
        description={dismissTarget?.reason}
        confirmLabel={t('admin.reports.dismiss')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        destructive={false}
        onConfirm={() => (dismissTarget ? decide(dismissTarget, 'dismissed') : undefined)}
      />

      <ReasonDialog
        open={disableTarget !== null}
        onOpenChange={(open) => !open && setDisableTarget(null)}
        title={t('admin.qr.disable')}
        description={t('admin.qr.disableConfirm')}
        confirmLabel={t('admin.qr.disable')}
        reasonLabel={t('admin.suspendReason')}
        loading={busy}
        onConfirm={confirmDisable}
      />
    </div>
  );
}
