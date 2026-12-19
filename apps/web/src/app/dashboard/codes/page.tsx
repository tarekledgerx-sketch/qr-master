'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  Copy,
  Download,
  Eye,
  FolderInput,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { checkQrQuota, generateShortCode } from '@qrmaster/core';
import { downloadBlob, sanitizeFilename, svgToPngBlob } from '@qrmaster/qr-engine/raster';
import { renderQrSvg } from '@qrmaster/qr-engine';
import type { MessageKey } from '@qrmaster/core';
import { QR_CONTENT_TYPES } from '@qrmaster/types';
import type { QrCodeRecord } from '@qrmaster/types';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Input,
  Pagination,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  cn,
  useToast,
} from '@qrmaster/ui';
import { shortLinkFor as shortLinkForCode } from '@/lib/config';
import { QrThumb, effectivePayload as getEffectivePayload } from '@/components/qr-thumb';
import { useDashboard } from '@/lib/dashboard-context';
import { deleteCodes, insertCode, updateCode } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { useQueryParam } from '@/lib/use-query';

const PAGE_SIZE = 8;

export default function CodesPage() {
  const { t, formatNumber, formatDate } = useI18n();
  const { toast } = useToast();
  const { user, codes, folders, loading, refresh, scans, planId, limits } = useDashboard();
  const viewParam = useQueryParam('view');

  const [query, setQuery] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<string>('all');
  const [modeFilter, setModeFilter] = React.useState<'all' | 'static' | 'dynamic'>('all');
  const [folderFilter, setFolderFilter] = React.useState<string>('all');
  const [sort, setSort] = React.useState<'newest' | 'oldest' | 'name' | 'scans'>('newest');
  const [scope, setScope] = React.useState<'active' | 'favorites' | 'archived'>('active');
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const [renaming, setRenaming] = React.useState<QrCodeRecord | null>(null);
  const [renameValue, setRenameValue] = React.useState('');
  const [moving, setMoving] = React.useState<QrCodeRecord[] | null>(null);
  const [moveFolderId, setMoveFolderId] = React.useState<string>('none');
  const [deleting, setDeleting] = React.useState<QrCodeRecord[] | null>(null);
  const [previewing, setPreviewing] = React.useState<QrCodeRecord | null>(null);
  const [previewSvg, setPreviewSvg] = React.useState('');
  const [downloading, setDownloading] = React.useState(false);

  const folderParam = useQueryParam('folder');
  React.useEffect(() => {
    if (viewParam === 'favorites') setScope('favorites');
    if (viewParam === 'archived') setScope('archived');
  }, [viewParam]);
  React.useEffect(() => {
    if (folderParam) setFolderFilter(folderParam);
  }, [folderParam]);

  const scanCounts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const scan of scans) map.set(scan.qrId, (map.get(scan.qrId) ?? 0) + 1);
    return map;
  }, [scans]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = codes.filter((code) => {
      if (scope === 'archived' && !code.archived) return false;
      if (scope !== 'archived' && code.archived) return false;
      if (scope === 'favorites' && !code.favorite) return false;
      if (typeFilter !== 'all' && code.type !== typeFilter) return false;
      if (modeFilter !== 'all' && code.mode !== modeFilter) return false;
      if (folderFilter === 'none' && code.folderId !== null) return false;
      if (folderFilter !== 'all' && folderFilter !== 'none' && code.folderId !== folderFilter) return false;
      if (q) {
        const hay = `${code.name} ${code.payload} ${code.shortCode ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sort === 'scans') return (scanCounts.get(b.id) ?? 0) - (scanCounts.get(a.id) ?? 0);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [codes, scope, typeFilter, modeFilter, folderFilter, query, sort, scanCounts]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  React.useEffect(() => {
    setPage(1);
  }, [query, typeFilter, modeFilter, folderFilter, sort, scope]);

  // Drop selections that no longer exist.
  React.useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(codes.map((c) => c.id));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [codes]);

  const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name ?? null;

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOnPageSelected = pageItems.length > 0 && pageItems.every((item) => selected.has(item.id));
  const toggleAllOnPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageItems.forEach((item) => next.delete(item.id));
      else pageItems.forEach((item) => next.add(item.id));
      return next;
    });
  };

  const run = async (action: () => Promise<void>, successTitle?: string) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      if (successTitle) toast({ title: successTitle, variant: 'success' });
      return true;
    } catch (error) {
      const key = error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message) ? error.message : 'error.generic';
      toast({ title: t(key as MessageKey), variant: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = (code: QrCodeRecord) => {
    void run(async () => {
      await updateCode(code.id, { favorite: !code.favorite });
    });
  };

  const submitRename = async () => {
    const target = renaming;
    const name = renameValue.trim();
    if (!target || !name) return;
    const ok = await run(async () => {
      await updateCode(target.id, { name: name.slice(0, 80) });
    }, t('common.updated'));
    if (ok) setRenaming(null);
  };

  const submitMove = async () => {
    const targets = moving;
    if (!targets || targets.length === 0) return;
    const folderId = moveFolderId === 'none' ? null : moveFolderId;
    const ok = await run(async () => {
      for (const target of targets) {
        await updateCode(target.id, { folderId });
      }
    }, t('common.updated'));
    if (ok) {
      setMoving(null);
      setSelected(new Set());
    }
  };

  const duplicate = async (code: QrCodeRecord) => {
    const active = codes.filter((c) => !c.archived);
    const quota = checkQrQuota({
      planId,
      mode: code.mode,
      staticCount: active.filter((c) => c.mode === 'static').length,
      dynamicCount: active.filter((c) => c.mode === 'dynamic').length,
      limits,
    });
    if (!quota.allowed) {
      toast({ title: t('gen.quotaReached'), description: t('gen.quotaHint'), variant: 'error' });
      return;
    }
    const now = new Date().toISOString();
    const copy: QrCodeRecord = {
      ...code,
      id: '',
      userId: user.id,
      name: `${code.name} (${t('common.duplicate')})`.slice(0, 80),
      shortCode: code.mode === 'dynamic' ? generateShortCode(8) : null,
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await run(async () => {
      await insertCode(copy);
    }, t('common.created'));
  };

  const toggleArchive = (list: QrCodeRecord[], archived: boolean) => {
    void run(async () => {
      for (const item of list) {
        await updateCode(item.id, { archived, status: archived ? 'paused' : 'active' });
      }
    }, t('common.updated')).then(() => setSelected(new Set()));
  };

  const confirmDelete = async () => {
    const targets = deleting;
    if (!targets || targets.length === 0) return;
    const ok = await run(async () => {
      await deleteCodes(targets.map((c) => c.id));
    }, t('common.deleted'));
    if (ok) {
      setDeleting(null);
      setSelected(new Set());
    }
  };

  const openPreview = (code: QrCodeRecord) => {
    setPreviewing(code);
    try {
      setPreviewSvg(renderQrSvg(getEffectivePayload(code), code.design).svg);
    } catch {
      setPreviewSvg('');
    }
  };

  const downloadPreviewPng = async () => {
    if (!previewing) return;
    setDownloading(true);
    try {
      const rendered = renderQrSvg(getEffectivePayload(previewing), previewing.design);
      const blob = await svgToPngBlob(rendered.svg, rendered.width, rendered.height);
      downloadBlob(blob, `${sanitizeFilename(previewing.name)}.png`);
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    } finally {
      setDownloading(false);
    }
  };

  const copyShort = async (code: QrCodeRecord) => {
    const link = code.shortCode ? shortLinkForCode(code.shortCode) : code.payload;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: t('common.copied'), variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    }
  };

  const selectedCodes = React.useMemo(
    () => codes.filter((c) => selected.has(c.id)),
    [codes, selected],
  );

  const filtersActive =
    query.trim() !== '' || typeFilter !== 'all' || modeFilter !== 'all' || folderFilter !== 'all' || scope !== 'active';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{t('codes.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('codes.subtitle')}</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/generator">
            <Plus className="size-4" /> {t('dash.newCode')}
          </Link>
        </Button>
      </div>

      {/* Scope chips */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { value: 'active', label: t('common.all') },
            { value: 'favorites', label: t('nav.favorites'), icon: Star },
            { value: 'archived', label: t('common.archived'), icon: Archive },
          ] as const
        ).map((item) => {
          const activeScope = scope === item.value;
          const Icon = 'icon' in item ? item.icon : undefined;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setScope(item.value)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                activeScope
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              {Icon ? <Icon className="size-3.5" /> : null}
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('codes.searchPlaceholder')}
              aria-label={t('common.search')}
              className="ps-9"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label={t('common.filter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('codes.filter.all')}</SelectItem>
              {QR_CONTENT_TYPES.map((item) => (
                <SelectItem key={item} value={item}>
                  {t(`type.${item}` as MessageKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={modeFilter} onValueChange={(value) => setModeFilter(value as typeof modeFilter)}>
            <SelectTrigger aria-label={t('gen.mode')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('codes.filter.all')}</SelectItem>
              <SelectItem value="static">{t('gen.mode.static')}</SelectItem>
              <SelectItem value="dynamic">{t('gen.mode.dynamic')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={folderFilter} onValueChange={setFolderFilter}>
            <SelectTrigger aria-label={t('nav.folders')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('nav.folders')}</SelectItem>
              <SelectItem value="none">{t('codes.noFolder')}</SelectItem>
              {folders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {folder.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(value) => setSort(value as typeof sort)}>
            <SelectTrigger aria-label={t('common.sort')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t('codes.sort.newest')}</SelectItem>
              <SelectItem value="oldest">{t('codes.sort.oldest')}</SelectItem>
              <SelectItem value="name">{t('codes.sort.name')}</SelectItem>
              <SelectItem value="scans">{t('codes.sort.scans')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {filtersActive ? (
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {formatNumber(filtered.length)} / {formatNumber(codes.length)}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery('');
                setTypeFilter('all');
                setModeFilter('all');
                setFolderFilter('all');
                setScope('active');
                setSort('newest');
              }}
            >
              <X className="size-3.5" /> {t('common.clear')}
            </Button>
          </div>
        ) : null}
      </Card>

      {/* Bulk bar */}
      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <span className="text-sm font-semibold">
            {t('codes.selected', { count: selected.size })}
          </span>
          <div className="ms-auto flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => toggleArchive(selectedCodes, true)}>
              <Archive className="size-3.5" /> {t('codes.bulk.archive')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(async () => {
                for (const item of selectedCodes) await updateCode(item.id, { favorite: true });
              }, t('common.updated'))}
            >
              <Star className="size-3.5" /> {t('codes.bulk.favorite')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setMoving(selectedCodes);
                setMoveFolderId('none');
              }}
            >
              <FolderInput className="size-3.5" /> {t('codes.bulk.move')}
            </Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => setDeleting(selectedCodes)}>
              <Trash2 className="size-3.5" /> {t('codes.bulk.delete')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <EmptyState
            className="m-5 border-0"
            icon={QrCode}
            title={t('codes.empty')}
            description={t('codes.emptyHint')}
            action={
              <Button asChild>
                <Link href="/dashboard/generator">
                  <Plus className="size-4" /> {t('dash.newCode')}
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-start text-xs text-muted-foreground">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleAllOnPage}
                        aria-label={t('common.select')}
                        className="size-4 accent-[hsl(var(--primary))]"
                      />
                    </th>
                    <th className="px-2 py-3 font-medium">{t('common.name')}</th>
                    <th className="px-2 py-3 font-medium">{t('gen.mode')}</th>
                    <th className="px-2 py-3 font-medium">{t('nav.folders')}</th>
                    <th className="px-2 py-3 text-end font-medium">{t('codes.scans')}</th>
                    <th className="px-2 py-3 font-medium">{t('common.status')}</th>
                    <th className="px-2 py-3 font-medium">{t('codes.created')}</th>
                    <th className="w-12 px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {pageItems.map((code) => (
                    <tr key={code.id} className={cn('transition hover:bg-muted/40', selected.has(code.id) && 'bg-primary/5')}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(code.id)}
                          onChange={() => toggleSelected(code.id)}
                          aria-label={`${t('common.select')} ${code.name}`}
                          className="size-4 accent-[hsl(var(--primary))]"
                        />
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex items-center gap-3">
                          <QrThumb code={code} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleFavorite(code)}
                                className={cn(
                                  'shrink-0 rounded p-0.5 transition hover:bg-amber-500/10',
                                  code.favorite ? 'text-amber-500' : 'text-muted-foreground/40 hover:text-amber-500',
                                )}
                                aria-label={t(code.favorite ? 'common.unfavorite' : 'common.favorite')}
                              >
                                <Star className={cn('size-3.5', code.favorite && 'fill-current')} />
                              </button>
                              <Link
                                href={`/dashboard/codes/view/?id=${encodeURIComponent(code.id)}`}
                                className="max-w-[16rem] truncate font-semibold hover:text-primary"
                              >
                                {code.name}
                              </Link>
                            </div>
                            <p className="mt-0.5 max-w-[18rem] truncate text-xs text-muted-foreground" dir="auto">
                              {t(`type.${code.type}` as MessageKey)} · {code.mode === 'dynamic' ? '↗' : ''}{' '}
                              {code.mode === 'dynamic' ? (code.shortCode ? `/r/${code.shortCode}` : code.payload) : code.payload}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <Badge variant={code.mode === 'dynamic' ? 'default' : 'secondary'}>
                          {t(code.mode === 'dynamic' ? 'gen.mode.dynamic' : 'gen.mode.static')}
                        </Badge>
                      </td>
                      <td className="px-2 py-3 text-xs text-muted-foreground">{folderName(code.folderId) ?? t('codes.noFolder')}</td>
                      <td className="px-2 py-3 text-end font-semibold tabular-nums">{formatNumber(scanCounts.get(code.id) ?? 0)}</td>
                      <td className="px-2 py-3">
                        <CodeStatus code={code} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-xs text-muted-foreground">{formatDate(code.createdAt)}</td>
                      <td className="px-4 py-3 text-end">
                        <RowMenu
                          code={code}
                          onPreview={() => openPreview(code)}
                          onRename={() => {
                            setRenaming(code);
                            setRenameValue(code.name);
                          }}
                          onDuplicate={() => void duplicate(code)}
                          onMove={() => {
                            setMoving([code]);
                            setMoveFolderId(code.folderId ?? 'none');
                          }}
                          onArchive={() => toggleArchive([code], !code.archived)}
                          onDelete={() => setDeleting([code])}
                          onCopyLink={() => void copyShort(code)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-border/60 md:hidden">
              {pageItems.map((code) => (
                <li key={code.id} className="flex items-start gap-3 p-4">
                  <input
                    type="checkbox"
                    checked={selected.has(code.id)}
                    onChange={() => toggleSelected(code.id)}
                    aria-label={`${t('common.select')} ${code.name}`}
                    className="mt-1.5 size-4 accent-[hsl(var(--primary))]"
                  />
                  <QrThumb code={code} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/dashboard/codes/view/?id=${encodeURIComponent(code.id)}`}
                        className="truncate font-semibold hover:text-primary"
                      >
                        {code.name}
                      </Link>
                      <RowMenu
                        code={code}
                        onPreview={() => openPreview(code)}
                        onRename={() => {
                          setRenaming(code);
                          setRenameValue(code.name);
                        }}
                        onDuplicate={() => void duplicate(code)}
                        onMove={() => {
                          setMoving([code]);
                          setMoveFolderId(code.folderId ?? 'none');
                        }}
                        onArchive={() => toggleArchive([code], !code.archived)}
                        onDelete={() => setDeleting([code])}
                        onCopyLink={() => void copyShort(code)}
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant={code.mode === 'dynamic' ? 'default' : 'secondary'}>
                        {t(`type.${code.type}` as MessageKey)}
                      </Badge>
                      <Badge variant="outline">{t(code.mode === 'dynamic' ? 'gen.mode.dynamic' : 'gen.mode.static')}</Badge>
                      <CodeStatus code={code} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {formatNumber(scanCounts.get(code.id) ?? 0)} {t('codes.scans')} · {formatDate(code.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-border/60 px-4 py-2">
              <Pagination
                page={currentPage}
                pageCount={pageCount}
                onPageChange={setPage}
                labels={{
                  previous: t('common.back'),
                  next: t('common.next'),
                  page: t('common.page'),
                  of: t('common.of'),
                }}
              />
            </div>
          </>
        )}
      </Card>

      {/* ------------------------------- Dialogs ------------------------------- */}

      {/* Rename */}
      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('common.rename')}</DialogTitle>
            <DialogDescription>{renaming?.name}</DialogDescription>
          </DialogHeader>
          <Field label={t('gen.name')} htmlFor="rename-input">
            <Input
              id="rename-input"
              value={renameValue}
              maxLength={80}
              autoFocus
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitRename();
                }
              }}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void submitRename()} disabled={busy || renameValue.trim() === ''}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to folder */}
      <Dialog open={Boolean(moving)} onOpenChange={(open) => !open && setMoving(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('codes.bulk.move')}</DialogTitle>
            <DialogDescription>
              {moving ? t('codes.selected', { count: moving.length }) : ''}
            </DialogDescription>
          </DialogHeader>
          <Field label={t('nav.folders')} htmlFor="move-folder">
            <Select value={moveFolderId} onValueChange={setMoveFolderId}>
              <SelectTrigger id="move-folder">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('codes.noFolder')}</SelectItem>
                {folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {folders.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              <Link href="/dashboard/folders" className="font-medium text-primary hover:underline">
                {t('folders.new')}
              </Link>
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoving(null)} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void submitMove()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting && deleting.length > 1 ? t('codes.bulk.delete') : t('codes.deleteConfirm')}
        description={
          deleting && deleting.length > 1
            ? `${t('codes.selected', { count: deleting.length })} — ${t('codes.deleteConfirmHint')}`
            : t('codes.deleteConfirmHint')
        }
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        onConfirm={confirmDelete}
      />

      {/* Preview */}
      <Dialog open={Boolean(previewing)} onOpenChange={(open) => !open && setPreviewing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{previewing?.name}</DialogTitle>
            <DialogDescription>
              {previewing ? t(`type.${previewing.type}` as MessageKey) : ''} ·{' '}
              {previewing ? t(previewing.mode === 'dynamic' ? 'gen.mode.dynamic' : 'gen.mode.static') : ''}
            </DialogDescription>
          </DialogHeader>
          {previewSvg ? (
            <div className="qr-preview mx-auto w-full max-w-[280px]" dangerouslySetInnerHTML={{ __html: previewSvg }} />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('gen.preview.error')}</p>
          )}
          {previewing?.mode === 'dynamic' && previewing.shortCode ? (
            <p dir="ltr" className="break-all rounded-lg bg-muted/50 p-2.5 text-center font-mono text-[11px] text-muted-foreground">
              {shortLinkForCode(previewing.shortCode)}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => void downloadPreviewPng()} disabled={downloading}>
              {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              {t('common.downloadPng')}
            </Button>
            {previewing ? (
              <Button asChild>
                <Link href={`/dashboard/codes/view/?id=${encodeURIComponent(previewing.id)}`}>{t('common.edit')}</Link>
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CodeStatus({ code }: { code: QrCodeRecord }) {
  const { t } = useI18n();
  if (code.archived) return <Badge variant="secondary">{t('common.archived')}</Badge>;
  if (code.status === 'paused') return <Badge variant="warning">{t('codes.pausedBadge')}</Badge>;
  if (code.status === 'disabled') return <Badge variant="destructive">{t('scan.unsafe')}</Badge>;
  return <Badge variant="success">{t('common.active')}</Badge>;
}

function RowMenu({
  code,
  onPreview,
  onRename,
  onDuplicate,
  onMove,
  onArchive,
  onDelete,
  onCopyLink,
}: {
  code: QrCodeRecord;
  onPreview: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onMove: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onCopyLink: () => void;
}) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t('common.actions')}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="truncate">{code.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onPreview}>
          <Eye /> {t('common.preview')}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/codes/view/?id=${encodeURIComponent(code.id)}`}>
            <Pencil /> {t('common.edit')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onRename}>
          <Pencil /> {t('common.rename')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate}>
          <Copy /> {t('common.duplicate')}
        </DropdownMenuItem>
        {code.mode === 'dynamic' ? (
          <DropdownMenuItem onSelect={onCopyLink}>
            <Copy /> {t('common.copyLink')}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={onMove}>
          <FolderInput /> {t('codes.bulk.move')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onArchive}>
          {code.archived ? <ArchiveRestore /> : <Archive />}
          {t(code.archived ? 'common.unarchive' : 'common.archive')}
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={onDelete}>
          <Trash2 /> {t('common.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Kept small; row menu lives in this module because it is only used here.
