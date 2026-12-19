'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import { forgotPasswordSchema } from '@qrmaster/validation';
import { Alert, AlertDescription, Button, Field, Input } from '@qrmaster/ui';
import { AuthShell } from '@/components/auth-shell';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const { resetPassword, mode } = useAuth();
  const [email, setEmail] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'validation.email');
      return;
    }
    setError(null);
    setSubmitting(true);
    const result = await resetPassword(parsed.data.email);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSent(true);
  };

  return (
    <AuthShell
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      footer={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          {t('common.back')} · {t('common.signIn')}
        </Link>
      }
    >
      {sent ? (
        <Alert variant="success">
          <AlertDescription>{t('auth.forgot.sent')}</AlertDescription>
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {mode === 'local' && (
            <Alert variant="warning">
              <AlertDescription>{t('common.configRequiredHint')}</AlertDescription>
            </Alert>
          )}
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{t(formError as never)}</AlertDescription>
            </Alert>
          ) : null}
          <Field label={t('auth.email')} htmlFor="email" error={error ? t(error as never) : null}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(error)}
              required
            />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}
      {sent ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
          {t('auth.forgot.sent')}
        </p>
      ) : null}
    </AuthShell>
  );
}
