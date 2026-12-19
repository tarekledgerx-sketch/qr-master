'use client';

import * as React from 'react';
import { Badge, Card, Tabs, TabsList, TabsTrigger } from '@qrmaster/ui';
import { PlanCards } from '@/components/plan-cards';
import { PublicShell } from '@/components/public-shell';
import { useAuth } from '@/lib/auth';
import { PAYMENTS_ENABLED } from '@/lib/config';
import { fetchSubscription } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { PlanId } from '@qrmaster/types';

export default function PricingPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [billing, setBilling] = React.useState<'monthly' | 'yearly'>('monthly');
  const [currentPlan, setCurrentPlan] = React.useState<PlanId | null>(null);

  React.useEffect(() => {
    let active = true;
    if (!user) {
      setCurrentPlan(null);
      return;
    }
    void fetchSubscription(user.id)
      .then((sub) => {
        if (active) setCurrentPlan(sub.planId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  const faqs = [
    { q: t('pricing.faq.q1'), a: t('pricing.faq.a1') },
    { q: t('pricing.faq.q2'), a: t('pricing.faq.a2') },
    { q: t('pricing.faq.q3'), a: t('pricing.faq.a3') },
  ];

  return (
    <PublicShell>
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="bg-grid absolute inset-0" />
          <div className="absolute -top-24 left-1/2 size-[26rem] -translate-x-1/2 rounded-full bg-brand-500/20 blur-3xl" />
        </div>
        <div className="container-page py-16 text-center sm:py-20">
          <Badge variant="secondary" className="mb-4">{t('nav.pricing')}</Badge>
          <h1 className="text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">{t('pricing.title')}</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground">{t('pricing.subtitle')}</p>
          <div className="mt-8 flex justify-center">
            <Tabs value={billing} onValueChange={(value) => setBilling(value as 'monthly' | 'yearly')}>
              <TabsList>
                <TabsTrigger value="monthly">{t('pricing.monthly')}</TabsTrigger>
                <TabsTrigger value="yearly" className="gap-2">
                  {t('pricing.yearly')}
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    {t('pricing.yearlyHint')}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <PlanCards billing={billing} currentPlanId={currentPlan} paymentsEnabled={PAYMENTS_ENABLED} />
      </section>

      <section id="faq" className="container-page scroll-mt-20 pb-24">
        <h2 className="mb-8 text-center text-2xl font-extrabold tracking-tight sm:text-3xl">{t('pricing.faq.title')}</h2>
        <div className="mx-auto grid max-w-3xl gap-4">
          {faqs.map((faq) => (
            <Card key={faq.q} className="p-5">
              <h3 className="mb-1.5 font-semibold">{faq.q}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
            </Card>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
