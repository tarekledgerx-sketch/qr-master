'use client';

import * as React from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw, Search } from 'lucide-react';
import type { MessageKey } from '@qrmaster/core';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Pagination,
  Skeleton,
  Textarea,
} from '@qrmaster/ui';
import { useI18n } from '@/lib/i18n';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  const known = /^[a-z]+\.[A-Za-z.]+$/.test(message);
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{t((known ? message : 'error.generic') as MessageKey)}</span>
        {onRetry ? (
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RefreshCw className="size-3.5" /> {t('common.retry')}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="ps-9"
        aria-label={placeholder}
      />
    </div>
  );
}

export function TableCard({
  loading,
  error,
  onRetry,
  empty,
  emptyLabel,
  children,
  footer,
}: {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  empty: boolean;
  emptyLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Card className="overflow-hidden">
      {loading ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-10 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="p-5">
          <ErrorState message={error} onRetry={onRetry} />
        </div>
      ) : empty ? (
        <EmptyState
          className="m-5 border-0"
          icon={Inbox}
          title={emptyLabel ?? t('admin.noResults')}
        />
      ) : (
        <>
          <div className="overflow-x-auto">{children}</div>
          {footer ? <div className="border-t border-border/60 px-4 py-3 sm:px-5">{footer}</div> : null}
        </>
      )}
    </Card>
  );
}

export function TablePagination({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useI18n();
  return (
    <Pagination
      page={page}
      pageCount={pageCount}
      onPageChange={onPageChange}
      labels={{ previous: t('common.back'), next: t('common.next'), page: t('common.page'), of: t('common.of') }}
    />
  );
}

export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th className={`whitespace-nowrap px-4 py-3 text-start text-xs font-medium text-muted-foreground ${className ?? ''}`}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-middle text-sm ${className ?? ''}`}>{children}</td>;
}

/**
 * Dialog that collects a mandatory reason before a destructive/moderating
 * action. The reason is stored in the audit log via the log_admin_action RPC.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  reasonLabel,
  loading = false,
  destructive = true,
  minLength = 3,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  reasonLabel: string;
  loading?: boolean;
  destructive?: boolean;
  minLength?: number;
  onConfirm: (reason: string) => void | Promise<void>;
}) {
  const { t } = useI18n();
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    const trimmed = reason.trim();
    if (trimmed.length < minLength) {
      setError(trimmed.length === 0 ? 'validation.required' : 'validation.tooShort');
      return;
    }
    setError(null);
    await onConfirm(trimmed);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {destructive ? <AlertTriangle className="size-5 text-destructive" /> : null}
            {title}
          </DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <Field label={reasonLabel} htmlFor="reason-input" error={error ? t(error as MessageKey) : null}>
          <Textarea
            id="reason-input"
            value={reason}
            rows={3}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('admin.suspendReason')}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {t('common.cancel')}
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={() => void submit()} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
