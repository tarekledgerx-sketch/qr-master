'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { loginSchema } from '@qrmaster/validation';
import { Alert, AlertDescription, Button, Field, Input, useToast } from '@qrmaster/ui';
import { AuthShell } from '@/components/auth-shell';
import { AppleIcon, GoogleIcon } from '@/components/oauth-icons';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { safeNextPath, useQueryParam } from '@/lib/use-query';

export default function LoginPage() {
  const { t } = useI18n();
  const { signIn, signInWithOAuth, user, loading, mode } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const nextParam = useQueryParam('next');
  const next = safeNextPath(nextParam);

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse({ email, password });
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
    const result = await signIn(parsed.data.email, parsed.data.password);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    toast({ title: t('auth.login.success'), variant: 'success' });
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
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            {t('common.signUp')}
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
        >
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              className="pe-11"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute end-1 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted-foreground transition hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            {t('auth.forgot')}
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={submitting}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
          {t('auth.login.submit')}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="grid gap-2">
        <Button variant="outline" onClick={() => void onOAuth('google')} type="button">
          <GoogleIcon /> {t('auth.google')}
        </Button>
        <Button variant="outline" onClick={() => void onOAuth('apple')} type="button">
          <AppleIcon /> {t('auth.apple')}
        </Button>
      </div>
    </AuthShell>
  );
}
