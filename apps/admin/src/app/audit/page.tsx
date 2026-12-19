'use client';

import * as React from 'react';
import { FileClock, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, cn } from '@qrmaster/ui';
import {
  PageHeader,
  SearchInput,
  TableCard,
  TablePagination,
  Td,
  Th,
} from '@/components/page-parts';
import { fetchAuditLogs, fetchProfiles, type AdminProfileRow } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useAsync, usePaged } from '@/lib/use-async';

const PAGE_SIZE = 15;

function actionVariant(action: string): 'default' | 'warning' | 'destructive' | 'success' | 'secondary' {
  if (action.startsWith('admin.user')) return 'warning';
  if (action.includes('disable') || action.includes('delete') || action.includes('suspend')) return 'destructive';
  if (action.startsWith('stripe.') || action.startsWith('account.')) return 'secondary';
  if (action.includes('enable') || action.includes('reactivate') || action.includes('update')) return 'success';
  return 'default';
}

export default function AuditPage() {
  const { t, formatDateTime } = useI18n();
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([fetchAuditLogs(300), fetchProfiles()]).then(([logs, profiles]) => ({ logs, profiles })),
    [],
  );

  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState<'all' | 'admin' | 'stripe' | 'account'>('all');

  const profileById = React.useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const profile of data?.profiles ?? []) map.set(profile.id, profile);
    return map;
  }, [data]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.logs ?? []).filter((entry) => {
      if (category === 'admin' && !entry.action.startsWith('admin.')) return false;
      if (category === 'stripe' && !entry.action.startsWith('stripe.')) return false;
      if (category === 'account' && !entry.action.startsWith('account.')) return false;
      if (!query) return true;
      const actorEmail = entry.actorId ? profileById.get(entry.actorId)?.email ?? '' : '';
      return (
        entry.action.toLowerCase().includes(query) ||
        entry.targetType.toLowerCase().includes(query) ||
        (entry.targetId ?? '').toLowerCase().includes(query) ||
        actorEmail.toLowerCase().includes(query)
      );
    });
  }, [data, search, category, profileById]);

  const { page, setPage, pageCount, paged } = usePaged(filtered, PAGE_SIZE);
  React.useEffect(() => {
    setPage(1);
  }, [search, category, setPage]);

  return (
    <div>
      <PageHeader
        title={t('admin.audit.title')}
        description={t('admin.audit.subtitle')}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> {t('common.refresh')}
          </Button>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder={t('common.search')} />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={category} onValueChange={(value) => setCategory(value as typeof category)}>
              <SelectTrigger className="w-[170px]" aria-label={t('common.filter')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="admin">admin.*</SelectItem>
                <SelectItem value="stripe">stripe.*</SelectItem>
                <SelectItem value="account">account.*</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline">
              {filtered.length} / {data?.logs.length ?? 0}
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
        <table className="w-full min-w-[920px] text-sm">
          <thead className="border-b border-border/60 bg-muted/30">
            <tr>
              <Th>{t('admin.audit.time')}</Th>
              <Th>{t('admin.audit.actor')}</Th>
              <Th>{t('admin.audit.action')}</Th>
              <Th>{t('admin.audit.target')}</Th>
              <Th>{t('admin.metadata')}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {paged.map((entry) => {
              const actor = entry.actorId ? profileById.get(entry.actorId) : undefined;
              const metadata = JSON.stringify(entry.metadata);
              return (
                <tr key={entry.id} className="align-top hover:bg-muted/20">
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(entry.createdAt)}
                  </Td>
                  <Td>
                    {entry.actorId ? (
                      <>
                        <p className="max-w-[180px] truncate text-xs font-medium" dir="ltr">
                          {actor?.email ?? `${entry.actorId.slice(0, 8)}…`}
                        </p>
                        {actor ? <p className="truncate text-[11px] text-muted-foreground">{actor.fullName}</p> : null}
                      </>
                    ) : (
                      <Badge variant="secondary">
                        <FileClock className="size-3" /> {t('admin.system')}
                      </Badge>
                    )}
                  </Td>
                  <Td>
                    <Badge variant={actionVariant(entry.action)} className="font-mono text-[11px]" dir="ltr">
                      {entry.action}
                    </Badge>
                  </Td>
                  <Td>
                    <p className="text-xs font-medium" dir="ltr">
                      {entry.targetType}
                    </p>
                    <p className="max-w-[180px] truncate font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {entry.targetId || '—'}
                    </p>
                  </Td>
                  <Td>
                    <p
                      className="max-w-[260px] truncate font-mono text-[11px] text-muted-foreground"
                      dir="ltr"
                      title={metadata}
                    >
                      {metadata === '{}' ? '—' : metadata}
                    </p>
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
