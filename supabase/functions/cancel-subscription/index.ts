import { corsHeaders, jsonResponse } from '../_shared/http.ts';
import { env, getAuthUser, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const user = await getAuthUser(req);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);

  const supabase = serviceClient();
  const { data: sub, error } = await supabase
    .from('subscriptions')
    .select('id, plan_id, status, provider, provider_subscription_id, cancel_at_period_end')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !sub) return jsonResponse({ error: 'subscription_not_found' }, 404);
  const row = sub as {
    id: string;
    plan_id: string;
    status: string;
    provider: string;
    provider_subscription_id: string | null;
    cancel_at_period_end: boolean;
  };

  if (row.plan_id === 'free' || row.status !== 'active' && row.status !== 'trialing') {
    return jsonResponse({ error: 'no_paid_subscription' }, 400);
  }
  if (row.provider !== 'stripe' || !row.provider_subscription_id) {
    return jsonResponse({ error: 'not_manageable' }, 400);
  }
  if (row.cancel_at_period_end) return jsonResponse({ ok: true }, 200);

  const stripeKey = env('STRIPE_SECRET_KEY');
  if (!stripeKey) return jsonResponse({ error: 'payments_disabled' }, 503);

  try {
    const stripeRes = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(row.provider_subscription_id)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2024-06-20',
      },
      body: new URLSearchParams({ cancel_at_period_end: 'true' }).toString(),
    });
    if (!stripeRes.ok) {
      const detail = await stripeRes.text().catch(() => '');
      console.error('stripe cancel error', stripeRes.status, detail.slice(0, 300));
      return jsonResponse({ error: 'cancel_failed' }, 502);
    }

    // Persist the flag; access continues until the period ends. Stripe's
    // customer.subscription.updated / deleted webhooks remain authoritative.
    const { error: updateError } = await supabase
      .from('subscriptions')
      .update({ cancel_at_period_end: true })
      .eq('id', row.id);
    if (updateError) console.error('cancel flag update error', updateError.message);

    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    console.error('cancel-subscription failure', error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: 'cancel_failed' }, 502);
  }
});
