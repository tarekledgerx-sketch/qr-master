'use client';

import * as React from 'react';
import Link from 'next/link';
import { FolderOpen, FolderPlus, Loader2, QrCode, Trash2 } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Label,
  Skeleton,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useDashboard } from '@/lib/dashboard-context';
import { deleteFolder, insertFolder } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b'];

export default function FoldersPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { user, codes, folders, loading, refresh, limits } = useDashboard();

  const [name, setName] = React.useState('');
  const [color, setColor] = React.useState(COLORS[0]!);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [deleting, setDeleting] = React.useState<{ id: string; name: string } | null>(null);

  const counts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const code of codes) {
      if (code.folderId && !code.archived) map.set(code.folderId, (map.get(code.folderId) ?? 0) + 1);
    }
    return map;
  }, [codes]);

  const limitReached = folders.length >= limits.maxFolders;

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('validation.required');
      return;
    }
    if (trimmed.length > 50) {
      setError('validation.tooLong');
      return;
    }
    if (limitReached) {
      toast({ title: t('gen.quotaReached'), description: t('gen.quotaHint'), variant: 'warning' });
      return;
    }
    setBusy(true);
    try {
      await insertFolder({
        id: '',
        userId: user.id,
        name: trimmed,
        color,
        createdAt: new Date().toISOString(),
      });
      setName('');
      await refresh();
      toast({ title: t('common.created'), variant: 'success' });
    } catch (err) {
      const key = err instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(err.message) ? err.message : 'error.generic';
      toast({ title: t(key as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteFolder(deleting.id);
      await refresh();
      toast({ title: t('common.deleted'), variant: 'success' });
    } catch (err) {
      const key = err instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(err.message) ? err.message : 'error.generic';
      toast({ title: t(key as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('folders.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('folders.subtitle')}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Folder list */}
        <div className="space-y-3">
          {loading ? (
            <>
              <Skeleton className="h-20 w-full rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-2xl" />
            </>
          ) : folders.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                className="border-0"
                icon={FolderOpen}
                title={t('folders.empty')}
                description={t('folders.emptyHint')}
              />
            </Card>
          ) : (
            folders.map((folder) => {
              const count = counts.get(folder.id) ?? 0;
              return (
                <Card key={folder.id} className="flex items-center gap-4 p-4 transition hover:shadow-md">
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-white shadow-sm"
                    style={{ backgroundColor: folder.color }}
                  >
                    <FolderOpen className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{folder.name}</p>
                    <p className="text-xs text-muted-foreground">{t('folders.count', { count })}</p>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/dashboard/codes?folder=${encodeURIComponent(folder.id)}`}>
                      <QrCode className="size-3.5" /> {t('common.view')}
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setDeleting({ id: folder.id, name: folder.name })}
                    aria-label={`${t('common.delete')} ${folder.name}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </Card>
              );
            })
          )}
        </div>

        {/* New folder */}
        <Card className="p-5 lg:sticky lg:top-20">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold">
            <FolderPlus className="size-4 text-primary" /> {t('folders.new')}
          </h3>
          <form onSubmit={create} className="space-y-4" noValidate>
            <Field
              label={t('folders.name')}
              htmlFor="folder-name"
              error={error ? t(error as MessageKey) : null}
              hint={limitReached ? t('gen.quotaReached') : `${folders.length} / ${limits.maxFolders}`}
            >
              <Input
                id="folder-name"
                value={name}
                maxLength={50}
                placeholder={t('folders.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(error)}
              />
            </Field>
            <div className="space-y-1.5">
              <Label>{t('folders.color')}</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={c}
                    aria-pressed={color === c}
                    className={cn(
                      'size-8 rounded-full transition',
                      color === c ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'hover:scale-110',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={busy || limitReached}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <FolderPlus className="size-4" />}
              {t('folders.new')}
            </Button>
            {limitReached ? (
              <p className="text-center text-xs text-muted-foreground">
                <Link href="/dashboard/billing" className="font-semibold text-primary hover:underline">
                  {t('common.upgrade')}
                </Link>
              </p>
            ) : null}
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting ? `${t('common.delete')} — ${deleting.name}` : ''}
        description={t('folders.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
