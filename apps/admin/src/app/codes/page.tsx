'use client';

import * as React from 'react';
import { QrCode, RefreshCw, ShieldOff, ShieldCheck } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import type { QrStatus } from '@qrmaster/types';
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
  fetchProfiles,
  setCodeStatus,
  type AdminCodeRow,
  type AdminProfileRow,
} from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

const PAGE_SIZE = 10;

const STATUS_VARIANT: Record<QrStatus, 'success' | 'warning' | 'destructive'> = {
  active: 'success',
  paused: 'warning',
  disabled: 'destructive',
};

function payloadHost(payload: string): string {
  try {
    if (/^https?:\/\//i.test(payload)) {
      const url = new URL(payload);
      return `${url.hostname}${url.pathname}`.slice(0, 60);
    }
  } catch {
    /* not a URL */
  }
  return payload;
}

export default function CodesPage() {
  const { t, formatDate } = useI18n();
  const { profile: self } = useAdmin();
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([fetchCodes(), fetchProfiles()]).then(([codes, profiles]) => ({ codes, profiles })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | QrStatus>('all');
  const [modeFilter, setModeFilter] = React.useState<'all' | 'static' | 'dynamic'>('all');
  const [disableTarget, setDisableTarget] = React.useState<AdminCodeRow | null>(null);
  const [enableTarget, setEnableTarget] = React.useState<AdminCodeRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const ownerByUser = React.useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const profile of data?.profiles ?? []) map.set(profile.id, profile);
    return map;
  }, [data]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.codes ?? []).filter((code) => {
      if (statusFilter !== 'all' && code.status !== statusFilter) return false;
      if (modeFilter !== 'all' && code.mode !== modeFilter) return false;
      if (!query) return true;
      const owner = ownerByUser.get(code.userId);
      return (
        code.name.toLowerCase().includes(query) ||
        (code.shortCode ?? '').toLowerCase().includes(query) ||
        code.payload.toLowerCase().includes(query) ||
        (owner?.email ?? '').toLowerCase().includes(query)
      );
    });
  }, [data, search, statusFilter, modeFilter, ownerByUser]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, statusFilter, modeFilter, setPage]);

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

  const confirmEnable = async () => {
    if (!enableTarget) return;
    setBusy(true);
    try {
      await setCodeStatus(self?.email ?? '', enableTarget, 'active', 'Re-enabled via admin console');
      toast({ title: t('admin.qr.enable'), description: enableTarget.name, variant: 'success' });
      setEnableTarget(null);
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
        title={t('admin.qr.title')}
        description={t('admin.qr.subtitle')}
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
              <SelectTrigger className="w-[150px]" aria-label={t('common.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="active">{t('common.active')}</SelectItem>
                <SelectItem value="paused">{t('common.paused')}</SelectItem>
                <SelectItem value="disabled">{t('codes.disabledBadge')}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={modeFilter} onValueChange={(value) => setModeFilter(value as typeof modeFilter)}>
              <SelectTrigger className="w-[150px]" aria-label={t('admin.qr.title')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="static">{t('codes.filter.static')}</SelectItem>
                <SelectItem value="dynamic">{t('codes.filter.dynamic')}</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {data?.codes.length ?? 0}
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
              <Th>{t('admin.qr.title')}</Th>
              <Th>{t('admin.qr.owner')}</Th>
              <Th>{t('common.status')}</Th>
              <Th>{t('common.created')}</Th>
              <Th className="text-end">{t('common.actions')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map((code) => {
              const owner = ownerByUser.get(code.userId);
              return (
                <tr key={code.id} className="hover:bg-muted/20">
                  <Td>
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <QrCode className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium">
                          <span className="truncate">{code.name}</span>
                          <Badge variant="outline">{code.type}</Badge>
                          <Badge variant={code.mode === 'dynamic' ? 'default' : 'secondary'}>
                            {code.mode === 'dynamic' ? t('gen.mode.dynamic') : t('gen.mode.static')}
                          </Badge>
                          {code.archived ? <Badge variant="secondary">{t('common.archived')}</Badge> : null}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                          {code.shortCode ? `${code.shortCode} · ` : ''}
                          {payloadHost(code.payload)}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <p className="max-w-[200px] truncate text-xs" dir="ltr">
                      {owner?.email ?? code.userId}
                    </p>
                  </Td>
                  <Td>
                    <Badge variant={STATUS_VARIANT[code.status]}>
                      {code.status === 'active'
                        ? t('common.active')
                        : code.status === 'paused'
                          ? t('common.paused')
                          : t('codes.disabledBadge')}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(code.createdAt)}</Td>
                  <Td className="text-end">
                    {code.status === 'disabled' ? (
                      <Button variant="outline" size="sm" onClick={() => setEnableTarget(code)}>
                        <ShieldCheck className="size-3.5" /> {t('admin.qr.enable')}
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setDisableTarget(code)}>
                        <ShieldOff className="size-3.5" /> {t('admin.qr.disable')}
                      </Button>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>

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

      <ConfirmDialog
        open={enableTarget !== null}
        onOpenChange={(open) => !open && setEnableTarget(null)}
        title={t('admin.qr.enable')}
        description={enableTarget?.name}
        confirmLabel={t('admin.qr.enable')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        destructive={false}
        onConfirm={confirmEnable}
      />
    </div>
  );
}
