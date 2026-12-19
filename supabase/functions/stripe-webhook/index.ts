import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { jsonResponse } from '../_shared/http.ts';
import { env, serviceClient } from '../_shared/supabase.ts';
import {
  mapStripeStatus,
  subscriptionPeriod,
  verifyStripeSignature,
  type StripeSubscriptionLike,
} from '../_shared/stripe.ts';

/**
 * Stripe webhook — the ONLY place a paid subscription becomes active.
 *
 * Security properties:
 *  - The raw body is verified against the `stripe-signature` header using
 *    HMAC-SHA256 with a timestamp tolerance before any JSON is trusted.
 *  - If `STRIPE_WEBHOOK_SECRET` is not configured the endpoint fails closed.
 *  - Only signed provider events can change plans/status/payment records.
 *  - Writes are idempotent so Stripe retries are safe.
 */

interface StripeEvent {
  id?: string;
  type?: string;
  data?: { object?: Record<string, unknown> };
}

interface InvoiceLike {
  id?: string;
  customer?: string;
  subscription?: string | { id?: string; metadata?: Record<string, string> };
  payment_intent?: string;
  amount_paid?: number;
  amount_due?: number;
  currency?: string;
  number?: string;
  subscription_details?: { metadata?: Record<string, string> };
  metadata?: Record<string, string>;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  provider: string;
  provider_subscription_id: string | null;
  provider_customer_id: string | null;
  current_period_start: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

function validPlan(value: unknown): 'pro' | 'business' | null {
  return value === 'pro' || value === 'business' ? value : null;
}

async function findSubscriptionByProviderId(
  supabase: SupabaseClient,
  providerSubscriptionId: string,
): Promise<SubscriptionRow | null> {
  const { data } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('provider_subscription_id', providerSubscriptionId)
    .maybeSingle();
  return (data as SubscriptionRow | null) ?? null;
}

async function findSubscriptionByUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<SubscriptionRow | null> {
  const { data } = await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  return (data as SubscriptionRow | null) ?? null;
}

async function profileExists(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('id').eq('id', userId).maybeSingle();
  return Boolean(data);
}

async function handleSubscriptionChange(
  supabase: SupabaseClient,
  object: Record<string, unknown>,
  deleted: boolean,
): Promise<string> {
  const sub = object as StripeSubscriptionLike & { metadata?: Record<string, string>; customer?: string };
  const providerSubscriptionId = typeof sub.id === 'string' ? sub.id : '';
  if (!providerSubscriptionId) return 'ignored:missing_subscription_id';

  const existingByProvider = await findSubscriptionByProviderId(supabase, providerSubscriptionId);
  const meta = (sub.metadata ?? {}) as Record<string, string>;
  const userId = typeof meta.user_id === 'string' && meta.user_id ? meta.user_id : existingByProvider?.user_id ?? null;
  if (!userId) return 'ignored:unknown_subscription';

  if (!(await profileExists(supabase, userId))) return 'ignored:unknown_profile';

  const existing = (await findSubscriptionByUser(supabase, userId)) ?? existingByProvider;
  const requestedPlan = validPlan(meta.plan_id);
  // Never invent a paid plan: require either trusted metadata from our own
  // checkout session or an existing paid plan already stored for this user.
  const planId = requestedPlan ?? (existing && existing.plan_id !== 'free' ? existing.plan_id : null);
  if (!planId) return 'ignored:missing_plan';

  if (deleted) {
    const { error } = await supabase
      .from('subscriptions')
      .update({
        status: 'canceled',
        cancel_at_period_end: false,
        provider: 'stripe',
        provider_subscription_id: providerSubscriptionId,
      })
      .eq('user_id', userId);
    if (error) throw new Error(`subscription cancel update failed: ${error.message}`);
    return `canceled:${userId}`;
  }

  const status = mapStripeStatus(typeof sub.status === 'string' ? sub.status : undefined);
  const period = subscriptionPeriod(sub);

  const row = {
    user_id: userId,
    plan_id: planId,
    status,
    current_period_start: period.start,
    current_period_end: period.end,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    provider: 'stripe',
    provider_subscription_id: providerSubscriptionId,
    provider_customer_id: typeof sub.customer === 'string' ? sub.customer : null,
  };

  // A user's subscription row is unique on user_id. Upserting keeps the
  // active plan in sync across created/updated/retry events.
  const { error } = await supabase.from('subscriptions').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error(`subscription upsert failed: ${error.message}`);
  return `updated:${userId}:${planId}:${status}`;
}

async function resolveInvoiceSubscription(
  supabase: SupabaseClient,
  invoice: InvoiceLike,
): Promise<SubscriptionRow | null> {
  const nested = typeof invoice.subscription === 'object' && invoice.subscription ? invoice.subscription : null;
  const providerSubscriptionId =
    typeof invoice.subscription === 'string' ? invoice.subscription : nested?.id ?? null;
  if (providerSubscriptionId) {
    const found = await findSubscriptionByProviderId(supabase, providerSubscriptionId);
    if (found) return found;
  }
  const userId =
    nested?.metadata?.user_id ??
    invoice.subscription_details?.metadata?.user_id ??
    invoice.metadata?.user_id ??
    null;
  if (typeof userId === 'string' && userId) {
    return findSubscriptionByUser(supabase, userId);
  }
  return null;
}

async function handleInvoice(
  supabase: SupabaseClient,
  object: Record<string, unknown>,
  failed: boolean,
): Promise<string> {
  const invoice = object as InvoiceLike;
  const invoiceId = typeof invoice.id === 'string' ? invoice.id : '';
  if (!invoiceId) return 'ignored:missing_invoice_id';

  const subscription = await resolveInvoiceSubscription(supabase, invoice);
  if (!subscription) return 'ignored:unknown_subscription';

  const amountCents = failed
    ? Number(invoice.amount_due ?? invoice.amount_paid ?? 0)
    : Number(invoice.amount_paid ?? 0);
  const amountUsd = Number.isFinite(amountCents) && amountCents > 0 ? amountCents / 100 : 0;
  const currency = (typeof invoice.currency === 'string' ? invoice.currency : 'usd').toUpperCase().slice(0, 3);

  const payment = {
    user_id: subscription.user_id,
    subscription_id: subscription.id,
    amount_usd: amountUsd,
    currency,
    status: failed ? 'failed' : 'succeeded',
    provider: 'stripe',
    // Stripe invoice ids are unique and stable across webhook retries.
    provider_payment_id: `invoice:${invoiceId}`,
    description: failed
      ? `Failed payment for ${subscription.plan_id} plan${invoice.number ? ` (invoice ${invoice.number})` : ''}`
      : `Subscription payment for ${subscription.plan_id} plan${invoice.number ? ` (invoice ${invoice.number})` : ''}`,
  };

  if (failed) {
    // Never overwrite an already-successful payment with a failed status.
    const { error } = await supabase
      .from('payments')
      .upsert(payment, { onConflict: 'provider_payment_id', ignoreDuplicates: true });
    if (error) throw new Error(`failed payment upsert error: ${error.message}`);
    return `payment_failed:${invoiceId}`;
  }

  const { error } = await supabase.from('payments').upsert(payment, { onConflict: 'provider_payment_id' });
  if (error) throw new Error(`payment upsert error: ${error.message}`);
  return `payment_succeeded:${invoiceId}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret) {
    console.error('stripe-webhook: STRIPE_WEBHOOK_SECRET is not configured');
    return jsonResponse({ error: 'webhook_not_configured' }, 503);
  }

  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature');
  const valid = await verifyStripeSignature(rawBody, signature, secret).catch(() => false);
  if (!valid) return jsonResponse({ error: 'invalid_signature' }, 400);

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const type = typeof event.type === 'string' ? event.type : '';
  const object = event.data?.object;
  if (!type || !object || typeof object !== 'object') {
    return jsonResponse({ received: true, result: 'ignored:malformed_event' }, 200);
  }

  try {
    const supabase = serviceClient();
    let result = 'ignored:unhandled_event';

    switch (type) {
      case 'checkout.session.completed': {
        // Checkout completion alone NEVER activates a plan. Subscription state
        // is driven exclusively by customer.subscription.* events below.
        const session = object as {
          mode?: string;
          customer?: string;
          subscription?: string;
          client_reference_id?: string;
        };
        if (session.mode === 'subscription' && typeof session.subscription === 'string') {
          const sub = await findSubscriptionByProviderId(supabase, session.subscription);
          const userId = sub?.user_id ?? session.client_reference_id ?? null;
          if (userId && typeof session.customer === 'string') {
            const { error } = await supabase
              .from('subscriptions')
              .update({ provider_customer_id: session.customer })
              .eq('user_id', userId);
            if (error) throw new Error(`customer link failed: ${error.message}`);
            result = `checkout_linked:${userId}`;
          } else {
            result = 'checkout_awaiting_subscription_event';
          }
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        result = await handleSubscriptionChange(supabase, object, false);
        break;
      case 'customer.subscription.deleted':
        result = await handleSubscriptionChange(supabase, object, true);
        break;
      case 'invoice.paid':
      case 'invoice.payment_succeeded':
        result = await handleInvoice(supabase, object, false);
        break;
      case 'invoice.payment_failed':
        result = await handleInvoice(supabase, object, true);
        break;
      default:
        result = `ignored:${type}`;
    }

    // Audit trail for verified webhook activity (service-role inserts are
    // logged by the audit trigger for table mutations; this records the event).
    await supabase.from('audit_logs').insert({
      actor_id: null,
      action: `stripe.${type}`,
      target_type: 'stripe_event',
      target_id: typeof event.id === 'string' ? event.id : null,
      metadata: { result },
    });

    return jsonResponse({ received: true, result }, 200);
  } catch (error) {
    console.error('stripe-webhook processing error', error instanceof Error ? error.message : String(error));
    // Returning 500 lets Stripe retry; all writes above are idempotent.
    return jsonResponse({ error: 'processing_failed' }, 500);
  }
});
