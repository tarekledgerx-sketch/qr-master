'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, UserPlus } from 'lucide-react';
import { registerSchema } from '@qrmaster/validation';
import { Alert, AlertDescription, Button, Field, Input, useToast } from '@qrmaster/ui';
import { AuthShell } from '@/components/auth-shell';
import { AppleIcon, GoogleIcon } from '@/components/oauth-icons';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { safeNextPath, useQueryParam } from '@/lib/use-query';

export default function RegisterPage() {
  const { t } = useI18n();
  const { signUp, signInWithOAuth, user, loading, mode } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const next = safeNextPath(useQueryParam('next'));

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);

  React.useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!accepted) {
      setFormError('auth.terms');
      return;
    }
    const parsed = registerSchema.safeParse({ fullName, email, password, confirmPassword });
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
    const result = await signUp({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    if (result.needsVerification) {
      router.push(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
      return;
    }
    toast({ title: t('auth.register.success'), variant: 'success' });
    router.replace(next);
  };

  const onOAuth = async (provider: 'google' | 'apple') => {
    if (mode === 'local') {
      toast({ title: t('auth.providerNotConfigured'), variant: 'warning' });
      return;
    }
    const result = await signInWithOAuth(provider);
    if (!result.ok) toast({ title: t(result.error as never), variant: 'warning' });
  };

  return (
    <AuthShell
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            {t('common.signIn')}
          </Link>
        </>
      }
    >
      {mode === 'local' && (
        <Alert variant="info" className="mb-5">
          <AlertDescription>{t('auth.localNotice')}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <Alert variant="destructive">
            <AlertDescription>{t(formError as never)}</AlertDescription>
          </Alert>
        ) : null}

        <Field label={t('auth.fullName')} htmlFor="fullName" error={errors.fullName ? t(errors.fullName as never) : null}>
          <Input
            id="fullName"
            autoComplete="name"
            placeholder="Tarek Ahmed"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={Boolean(errors.fullName)}
            required
          />
        </Field>

        <Field label={t('auth.email')} htmlFor="email" error={errors.email ? t(errors.email as never) : null}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            required
          />
        </Field>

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
            placeholder="••••••••"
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
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-invalid={Boolean(errors.confirmPassword)}
            required
          />
        </Field>

        <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 size-4 rounded border-input text-primary accent-[hsl(var(--primary))]"
          />
          <span>
            {t('auth.terms')}{' '}
            <Link href="/terms" className="text-primary hover:underline">
              {t('landing.footer.terms')}
            </Link>
          </span>
        </label>

        <Button type="submit" className="w-full" size="lg" disabled={submitting}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
          {t('auth.register.submit')}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="grid gap-2">
        <Button variant="outline" type="button" onClick={() => void onOAuth('google')}>
          <GoogleIcon /> {t('auth.google')}
        </Button>
        <Button variant="outline" type="button" onClick={() => void onOAuth('apple')}>
          <AppleIcon /> {t('auth.apple')}
        </Button>
      </div>
    </AuthShell>
  );
}
