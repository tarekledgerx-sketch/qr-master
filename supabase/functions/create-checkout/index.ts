import { corsHeaders, jsonResponse } from '../_shared/http.ts';
import { env, getAuthUser, getProfile, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const user = await getAuthUser(req);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  let body: { planId?: unknown; billingInterval?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const planId = body.planId === 'pro' || body.planId === 'business' ? body.planId : null;
  const interval = body.billingInterval === 'yearly' ? 'yearly' : body.billingInterval === 'monthly' ? 'monthly' : null;
  if (!planId || !interval) return jsonResponse({ error: 'invalid_plan' }, 400);

  const supabase = serviceClient();
  const profile = await getProfile(supabase, user.id);
  if (!profile) return jsonResponse({ error: 'profile_not_found' }, 404);
  if (profile.status !== 'active') return jsonResponse({ error: 'account_suspended' }, 403);

  const { data: settings } = await supabase
    .from('platform_settings')
    .select('payments_enabled, maintenance_mode')
    .eq('id', 1)
    .maybeSingle();
  if (!settings?.payments_enabled || settings?.maintenance_mode) {
    return jsonResponse({ error: 'payments_disabled' }, 503);
  }

  const { data: plan, error: planError } = await supabase
    .from('plan_configs')
    .select('plan_id, price_monthly_usd, price_yearly_usd')
    .eq('plan_id', planId)
    .maybeSingle();
  if (planError || !plan) return jsonResponse({ error: 'plan_not_found' }, 404);

  const priceUsd = interval === 'yearly' ? Number(plan.price_yearly_usd) : Number(plan.price_monthly_usd);
  const amountCents = Math.round(priceUsd * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return jsonResponse({ error: 'invalid_price' }, 400);
  }

  const stripeKey = env('STRIPE_SECRET_KEY');
  const appUrl = env('APP_URL', 'https://tarekledgerx-sketch.github.io/qr-master').replace(/\/+$/, '');
  if (!stripeKey) return jsonResponse({ error: 'payments_disabled' }, 503);

  const form = new URLSearchParams();
  form.set('mode', 'subscription');
  form.set('customer_email', profile.email || user.email || '');
  form.set('client_reference_id', user.id);
  form.set('success_url', `${appUrl}/dashboard/billing/?checkout=success`);
  form.set('cancel_url', `${appUrl}/dashboard/billing/?checkout=cancelled`);
  form.set('allow_promotion_codes', 'true');
  form.set('line_items[0][price_data][currency]', 'usd');
  form.set('line_items[0][price_data][unit_amount]', String(amountCents));
  form.set('line_items[0][price_data][recurring][interval]', interval === 'yearly' ? 'year' : 'month');
  form.set('line_items[0][price_data][product_data][name]', `QR Master ${planId === 'pro' ? 'Pro' : 'Business'}`);
  form.set('line_items[0][quantity]', '1');
  form.set('metadata[user_id]', user.id);
  form.set('metadata[plan_id]', planId);
  form.set('metadata[billing_interval]', interval);
  form.set('subscription_data[metadata][user_id]', user.id);
  form.set('subscription_data[metadata][plan_id]', planId);

  try {
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2024-06-20',
      },
      body: form.toString(),
    });
    const session = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      console.error('stripe checkout error', session.error?.message ?? stripeRes.status);
      return jsonResponse({ error: 'checkout_failed' }, 502);
    }
    // The subscription is NOT activated here — only the verified Stripe webhook may do that.
    return jsonResponse({ url: session.url }, 200);
  } catch (error) {
    console.error('create-checkout failure', error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: 'checkout_failed' }, 502);
  }
});
