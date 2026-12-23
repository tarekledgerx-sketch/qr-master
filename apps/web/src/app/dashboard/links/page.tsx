'use client';

import * as React from 'react';
import {
  Copy,
  ExternalLink,
  Link2,
  Link2Off,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { isValidLinkSlug, normalizeLinkAlias } from '@qrmaster/core';
import type { MessageKey } from '@qrmaster/core';
import type { ShortLink } from '@qrmaster/types';
import { validateDynamicDestination } from '@qrmaster/validation';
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
  EmptyState,
  Field,
  Input,
  Skeleton,
  useToast,
} from '@qrmaster/ui';
import { copyAliasAsLink, copyPlainText } from '@/lib/clipboard';
import { isSupabaseConfigured, shortLinkFor as shortLinkForSlug } from '@/lib/config';
import { useDashboard } from '@/lib/dashboard-context';
import { deleteShortLink, fetchShortLinks, insertShortLink, updateShortLink } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

function errorKey(error: unknown): string {
  return error instanceof Error && /^[a-z]+\.[a-zA-Z.]+$/.test(error.message)
    ? error.message
    : 'error.generic';
}

export default function ShortLinksPage() {
  const { t, formatDate } = useI18n();
  const { toast } = useToast();
  const { user } = useDashboard();
  const cloud = isSupabaseConfigured;

  const [links, setLinks] = React.useState<ShortLink[]>([]);
  const [loading, setLoading] = React.useState(cloud);
  const [destination, setDestination] = React.useState('');
  const [alias, setAlias] = React.useState('');
  const [label, setLabel] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState<ShortLink | null>(null);
  const [editDestination, setEditDestination] = React.useState('');
  const [editLabel, setEditLabel] = React.useState('');
  const [editError, setEditError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<ShortLink | null>(null);

  React.useEffect(() => {
    if (!cloud) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void fetchShortLinks(user.id)
      .then((list) => {
        if (active) setLinks(list);
      })
      .catch((error) => {
        if (!active) return;
        toast({ title: t(errorKey(error) as MessageKey), variant: 'error' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cloud, user.id, t, toast]);

  const destinationCheck = React.useMemo(() => validateDynamicDestination(destination), [destination]);
  const normalizedAlias = React.useMemo(() => normalizeLinkAlias(alias), [alias]);
  const aliasError = React.useMemo<string | null>(() => {
    if (!alias.trim()) return 'validation.required';
    if (normalizedAlias.length < 2) return 'links.aliasTooShort';
    if (!isValidLinkSlug(normalizedAlias)) return 'links.aliasInvalid';
    return null;
  }, [alias, normalizedAlias]);
  const aliasPreview = normalizedAlias || 'your-word';

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (busy || !destinationCheck.ok || aliasError) return;
    setBusy(true);
    try {
      const created = await insertShortLink({
        userId: user.id,
        slug: normalizedAlias,
        destination: destinationCheck.value,
        title: label,
      });
      setLinks((prev) => [created, ...prev]);
      setDestination('');
      setAlias('');
      setLabel('');
      setTouched(false);
      toast({
        title: t('links.created'),
        description: t('links.createdHint', { alias: created.slug }),
        variant: 'success',
      });
    } catch (error) {
      toast({ title: t(errorKey(error) as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (link: ShortLink) => {
    setEditing(link);
    setEditDestination(link.destination);
    setEditLabel(link.title);
    setEditError(null);
  };

  const saveEdit = async () => {
    if (!editing || busy) return;
    const checked = validateDynamicDestination(editDestination);
    if (!checked.ok) {
      setEditError(checked.error);
      return;
    }
    setEditError(null);
    setBusy(true);
    try {
      const updated = await updateShortLink(editing.id, {
        destination: checked.value,
        title: editLabel,
      });
      setLinks((prev) => prev.map((link) => (link.id === updated.id ? updated : link)));
      setEditing(null);
      toast({ title: t('common.updated'), variant: 'success' });
    } catch (error) {
      const key = errorKey(error);
      setEditError(key);
      toast({ title: t(key as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await deleteShortLink(deleting.id);
      setLinks((prev) => prev.filter((link) => link.id !== deleting.id));
      toast({ title: t('common.deleted'), variant: 'success' });
      setDeleting(null);
    } catch (error) {
      toast({ title: t(errorKey(error) as MessageKey), variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const copyAlias = async (link: ShortLink) => {
    try {
      // Visible/copied text is the alias; the real short URL stays behind it.
      await copyAliasAsLink(link.slug, shortLinkForSlug(link.slug));
      toast({ title: t('links.copiedAlias'), description: link.slug, variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    }
  };

  const copyFullLink = async (link: ShortLink) => {
    try {
      await copyPlainText(shortLinkForSlug(link.slug));
      toast({ title: t('links.copiedFull'), description: link.slug, variant: 'success' });
    } catch {
      toast({ title: t('error.generic'), variant: 'error' });
    }
  };

  if (!cloud) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{t('links.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('links.subtitle')}</p>
        </div>
        <Card className="p-6">
          <EmptyState
            className="border-0"
            icon={Link2Off}
            title={t('links.cloudOnly')}
            description={t('links.cloudOnlyHint')}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('links.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('links.subtitle')}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Link list */}
        <div className="space-y-3">
          {loading ? (
            <>
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
            </>
          ) : links.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                className="border-0"
                icon={Link2}
                title={t('links.empty')}
                description={t('links.emptyHint')}
              />
            </Card>
          ) : (
            links.map((link) => {
              const full = shortLinkForSlug(link.slug);
              return (
                <Card key={link.id} className="p-4 transition hover:shadow-md sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                          <Link2 className="size-4" />
                        </span>
                        {link.title ? <p className="truncate font-semibold">{link.title}</p> : null}
                        {link.status === 'disabled' ? (
                          <Badge variant="destructive">{t('links.disabled')}</Badge>
                        ) : null}
                      </div>
                      <a
                        href={full}
                        target="_blank"
                        rel="noopener noreferrer"
                        dir="auto"
                        title={full}
                        className="inline-flex max-w-full items-center gap-1.5 break-all text-start font-mono text-base font-bold text-primary hover:underline"
                      >
                        <span className="break-all">{link.slug}</span>
                        <ExternalLink className="size-4 shrink-0" />
                      </a>
                      <p className="break-all text-xs text-muted-foreground">
                        <span className="font-semibold">{t('links.destination')}:</span>{' '}
                        <span dir="ltr" className="font-mono">
                          {link.destination}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t('links.createdAt')} {formatDate(link.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => void copyAlias(link)}>
                        <Copy className="size-3.5" /> {t('links.copyAlias')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => void copyFullLink(link)}>
                        <Link2 className="size-3.5" /> {t('links.copyFull')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => startEdit(link)}
                        aria-label={`${t('common.edit')} ${link.slug}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setDeleting(link)}
                        aria-label={`${t('common.delete')} ${link.slug}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* New short link */}
        <Card className="p-5 lg:sticky lg:top-20">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-bold">
            <Link2 className="size-4 text-primary" /> {t('links.new')}
          </h3>
          <p className="mb-4 text-xs text-muted-foreground">{t('links.newHint')}</p>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field
              label={t('links.destination')}
              htmlFor="link-destination"
              error={touched && !destinationCheck.ok ? t(destinationCheck.error as MessageKey) : null}
            >
              <Input
                id="link-destination"
                type="url"
                inputMode="url"
                dir="ltr"
                value={destination}
                placeholder="https://example.com/login"
                onChange={(e) => setDestination(e.target.value)}
                aria-invalid={touched && !destinationCheck.ok}
              />
            </Field>
            <Field
              label={t('links.alias')}
              htmlFor="link-alias"
              error={touched && aliasError ? t(aliasError as MessageKey) : null}
              hint={t('links.aliasHint')}
            >
              <Input
                id="link-alias"
                dir="auto"
                value={alias}
                maxLength={80}
                placeholder={t('links.aliasPlaceholder')}
                onChange={(e) => setAlias(e.target.value)}
                aria-invalid={touched && Boolean(aliasError)}
              />
            </Field>
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs">
              <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t('links.preview')}
              </p>
              <p dir="auto" className="break-all font-mono text-base font-bold text-foreground">
                {aliasPreview}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">{t('links.previewHint')}</p>
            </div>
            <Field label={t('links.label')} htmlFor="link-label" optional={t('common.optional')}>
              <Input
                id="link-label"
                value={label}
                maxLength={80}
                placeholder={t('links.labelPlaceholder')}
                onChange={(e) => setLabel(e.target.value)}
              />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {t('links.create')}
            </Button>
          </form>
        </Card>
      </div>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('links.editTitle')}</DialogTitle>
            <DialogDescription dir="auto" className="break-all font-mono text-sm font-semibold">
              {editing ? editing.slug : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field
              label={t('links.destination')}
              htmlFor="link-edit-destination"
              error={editError ? t(editError as MessageKey) : null}
            >
              <Input
                id="link-edit-destination"
                type="url"
                inputMode="url"
                dir="ltr"
                value={editDestination}
                onChange={(e) => {
                  setEditDestination(e.target.value);
                  if (editError) setEditError(null);
                }}
                aria-invalid={Boolean(editError)}
              />
            </Field>
            <Field label={t('links.label')} htmlFor="link-edit-label" optional={t('common.optional')}>
              <Input
                id="link-edit-label"
                value={editLabel}
                maxLength={80}
                onChange={(e) => setEditLabel(e.target.value)}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void saveEdit()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting ? `${t('common.delete')} - ${deleting.slug}` : ''}
        description={t('links.deleteConfirmHint')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
