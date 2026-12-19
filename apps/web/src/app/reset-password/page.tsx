'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { resetPasswordSchema } from '@qrmaster/validation';
import { Alert, AlertDescription, Button, Field, Input, useToast } from '@qrmaster/ui';
import { AuthShell } from '@/components/auth-shell';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const { updatePassword, mode, user, loading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    const result = await updatePassword(parsed.data.password);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    toast({ title: t('auth.reset.success'), variant: 'success' });
    router.replace('/dashboard');
  };

  const linkInvalid = mode === 'local' || (!loading && !user);

  return (
    <AuthShell
      title={t('auth.reset.title')}
      subtitle={t('auth.reset.invalid')}
      footer={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          {t('common.signIn')}
        </Link>
      }
    >
      {linkInvalid ? (
        <Alert variant="warning">
          <AlertDescription>{t('auth.reset.invalid')}</AlertDescription>
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{t(formError as never)}</AlertDescription>
            </Alert>
          ) : null}
          <Field
            label={t('auth.password')}
            htmlFor="password"
            error={errors.password ? t(errors.password as never) : null}
            hint={t('auth.weakPassword')}
          >
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              required
            />
          </Field>
          <Field
            label={t('auth.confirmPassword')}
            htmlFor="confirmPassword"
            error={errors.confirmPassword ? t(errors.confirmPassword as never) : null}
          >
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={Boolean(errors.confirmPassword)}
              required
            />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
            {t('auth.reset.submit')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
