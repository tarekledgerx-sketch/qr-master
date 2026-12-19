'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, Crown, Sparkles, Zap } from 'lucide-react';
import { PLAN_ORDER, PLANS, type MessageKey } from '@qrmaster/core';
import type { PlanId } from '@qrmaster/types';
import { Badge, Button, Card, cn } from '@qrmaster/ui';
import { fetchPlanPricing, type PlanPricing } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

const planIcons = { free: Sparkles, pro: Zap, business: Crown } as const;

export function PlanCards({
  billing = 'monthly',
  currentPlanId,
  compact = false,
  paymentsEnabled = false,
}: {
  billing?: 'monthly' | 'yearly';
  currentPlanId?: PlanId | null;
  compact?: boolean;
  paymentsEnabled?: boolean;
}) {
  const { t, formatCurrency } = useI18n();
  const [pricing, setPricing] = React.useState<Partial<Record<PlanId, PlanPricing>>>({});
  React.useEffect(() => {
    let active = true;
    fetchPlanPricing().then(
      (next) => {
        if (active && next) setPricing(next);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {PLAN_ORDER.map((planId) => {
        const plan = PLANS[planId];
        const Icon = planIcons[planId];
        const isCurrent = currentPlanId === planId;
        const live = pricing[planId];
        const price =
          billing === 'yearly'
            ? (live?.priceYearlyUsd ?? plan.priceYearlyUsd)
            : (live?.priceMonthlyUsd ?? plan.priceMonthlyUsd);
        const highlighted = Boolean(plan.highlighted) && !compact;
        return (
          <Card
            key={planId}
            className={cn(
              'relative flex flex-col overflow-hidden p-6 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg',
              highlighted && 'border-primary/50 shadow-glow',
            )}
          >
            {highlighted ? (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--brand-from)] via-[var(--brand-mid)] to-[var(--brand-to)]" />
            ) : null}
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={cn(
                    'grid size-10 place-items-center rounded-xl',
                    planId === 'free' && 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
                    planId === 'pro' && 'bg-primary/10 text-primary',
                    planId === 'business' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                  )}
                >
                  <Icon className="size-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold leading-none">{t(`plan.${planId}` as MessageKey)}</h3>
                  {isCurrent ? (
                    <span className="mt-1 inline-block text-xs font-medium text-primary">
                      {t('pricing.currentPlan')}
                    </span>
                  ) : null}
                </div>
              </div>
              {planId === 'pro' ? <Badge>{t('pricing.yearlyHint')}</Badge> : null}
            </div>

            <p className="mb-5 min-h-[2.5rem] text-sm text-muted-foreground">{plan.description}</p>

            <div className="mb-6 flex items-end gap-1">
              <span className="text-4xl font-extrabold tracking-tight tabular-nums">
                {price === 0 ? t('common.free') : formatCurrency(price)}
              </span>
              {price !== 0 ? (
                <span className="pb-1 text-sm text-muted-foreground">
                  {billing === 'yearly' ? t('common.perYear') : t('common.perMonth')}
                </span>
              ) : null}
            </div>

            <ul className="mb-6 flex-1 space-y-2.5 text-sm">
              {plan.features.map((featureKey) => (
                <li key={featureKey} className="flex items-start gap-2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Check className="size-3" />
                  </span>
                  <span className="text-muted-foreground">{t(featureKey as MessageKey)}</span>
                </li>
              ))}
            </ul>

            {compact ? (
              <Button variant={planId === 'pro' ? 'default' : 'outline'} asChild className="w-full">
                <Link href="/pricing">{t('common.learnMore')}</Link>
              </Button>
            ) : planId === 'free' ? (
              <Button variant="outline" asChild className="w-full">
                <Link href="/generator">{t('common.tryFree')}</Link>
              </Button>
            ) : (
              <Button
                variant={planId === 'pro' ? 'default' : 'outline'}
                asChild
                className="w-full"
              >
                <Link href={isCurrent ? '/dashboard/billing' : '/dashboard/billing?plan=' + planId}>
                  {isCurrent ? t('billing.changePlan') : t('pricing.choosePlan')}
                </Link>
              </Button>
            )}
          </Card>
        );
      })}
      {!compact && !paymentsEnabled ? (
        <p className="text-center text-xs text-muted-foreground lg:col-span-3">
          {t('billing.paymentsDisabledHint')}
        </p>
      ) : null}
    </div>
  );
}
