'use client';

import * as React from 'react';
import Link from 'next/link';
import { MailCheck, Loader2, Send } from 'lucide-react';
import { Alert, AlertDescription, Button, Card, useToast } from '@qrmaster/ui';
import { AuthShell } from '@/components/auth-shell';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useQueryParam } from '@/lib/use-query';

export default function VerifyEmailPage() {
  const { t } = useI18n();
  const { resendVerification, user, mode } = useAuth();
  const { toast } = useToast();
  const emailParam = useQueryParam('email');
  const email = emailParam || user?.email || '';
  const [sending, setSending] = React.useState(false);

  const resend = async () => {
    if (!email) return;
    setSending(true);
    const result = await resendVerification(email);
    setSending(false);
    if (result.ok) toast({ title: t('auth.verify.sent'), variant: 'success' });
    else toast({ title: t(result.error as never), variant: 'warning' });
  };

  return (
    <AuthShell title={t('auth.verify.title')} footer={
      <Link href="/login" className="font-semibold text-primary hover:underline">
        {t('common.signIn')}
      </Link>
    }>
      <Card className="space-y-5 p-6 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <MailCheck className="size-7" />
        </div>
        <p className="text-sm text-muted-foreground">
          {t('auth.verify.subtitle', { email: email || '—' })}
        </p>
        {mode === 'local' ? (
          <Alert variant="info" className="text-start">
            <AlertDescription>{t('auth.localNotice')}</AlertDescription>
          </Alert>
        ) : (
          <Button onClick={() => void resend()} disabled={!email || sending} className="w-full">
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {t('auth.verify.resend')}
          </Button>
        )}
        <p className="text-xs text-muted-foreground">{t('auth.terms')}</p>
      </Card>
    </AuthShell>
  );
}
