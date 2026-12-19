# API Reference

QR Master has no custom REST server of its own. Clients talk to two Supabase surfaces:

1. **PostgREST** (auto-generated from the schema) using the public anon key and the signed-in user's JWT, protected by RLS. See [DATABASE.md](DATABASE.md) for table/policy details.
2. **Edge Functions** under `https://<project-ref>.supabase.co/functions/v1/` for operations that need the service role, rate limiting, or provider signature verification.

All Edge Function responses use `Cache-Control: no-store` and permissive CORS headers (`Access-Control-Allow-Origin: *`, allowed headers `authorization, x-client-info, apikey, content-type, stripe-signature`). JSON responses are `application/json; charset=utf-8`; HTML responses (`r` in non-JSON mode) include `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.

## Authentication summary

| Function | Gateway `verify_jwt` (`config.toml`) | Function-level check |
| --- | --- | --- |
| `health` | false | none (public) |
| `r` | false | public; maintenance + hashed-IP rate limit |
| `report-abuse` | false | public; hashed-IP rate limit (20/hour); optional bearer token only enriches `reporter_id`/`reporter_email` |
| `stripe-webhook` | false | Stripe HMAC signature over the raw body; fails closed if secret missing |
| `create-checkout` | true | `getAuthUser(req)` re-verifies the bearer token; active profile required |
| `cancel-subscription` | true | `getAuthUser(req)` re-verifies the bearer token |
| `delete-account` | true | `getAuthUser(req)` re-verifies the bearer token |

Authenticated calls from the web app go through `supabase.functions.invoke(name, { body })`, which attaches the current session's JWT and the anon `apikey`. Service-role clients (Edge Functions) use `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from function secrets, never from a browser.

For `verify_jwt = false` functions Supabase's gateway does not check a JWT, so `report-abuse` may be called with only the anon `apikey`.

---

## `GET /functions/v1/health`

Liveness probe. Any HTTP method other than `OPTIONS` returns:

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{ "ok": true, "service": "qr-master-functions" }
```

---

## `GET|HEAD /functions/v1/r/<code>` (dynamic short-link resolver)

Resolves a dynamic QR short code. This is the public endpoint behind short links.

### Request

- **Path code:** `/functions/v1/r/<code>` — the function finds the last `r` path segment and takes the next segment.
- **Query alternatives:** `?code=<code>` or `?c=<code>` (used if no path code). Invalid/unknown codes still go through the same lookup path.
- **Method:** `GET` or `HEAD` only; other methods → `405 {"status":"method_not_allowed"}`.
- **Response format negotiation:**
  - JSON when `?format=json` is present, **or** `Accept` includes `application/json` and does not include `text/html`.
  - Otherwise an HTML status page (or a raw `302` on success).

There is no request body.

### Processing order

1. `platform_settings.maintenance_mode = true` → `503` (HTML adds `Retry-After: 120`), JSON `{ "status": "maintenance" }`.
2. Rate limit via `check_rate_limit` with bucket `r:<sha256(ip:RATE_LIMIT_SALT:YYYY-MM-DD)>` and `p_limit = platform_settings.scan_rate_limit_per_minute` (default 120 per 60 s). Exceeded → `429` with `Retry-After: 60`, JSON `{ "status": "rate_limited" }`. If the RPC errors, the function fails open (redirect availability wins).
3. Short-code syntax check `^[A-Za-z0-9]{6,16}$`; invalid → `404`, JSON `{ "status": "not_found" }`.
4. Look up `qr_codes` by `short_code` where `mode = 'dynamic'` (service role), evaluate with `evaluateRedirect` (archived/missing → not found; disabled → disabled; paused → paused; invalid/private destination → blocked; before `starts_at` → scheduled; at/after `expires_at` → expired).
5. On `ok`: classify the `User-Agent` (coarse device/browser/OS), read optional CDN country headers (`x-vercel-ip-country`, `cf-ipcountry`, `x-country-code`, `x-appengine-country`) and region, keep only the referrer host, and insert a `qr_scans` row. Insert failure is logged but does not block the redirect.
6. JSON mode returns the destination; HTML mode re-validates the destination with `sanitizeRedirectTarget` and returns `302` with `Location`, `Cache-Control: no-store, no-cache, must-revalidate`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.

### JSON responses (when negotiation selects JSON)

| Situation | HTTP | Body |
| --- | --- | --- |
| Active code | 200 | `{ "status": "ok", "destination": "https://example.com/..." }` |
| Missing/static/archived/unknown code | 404 | `{ "status": "not_found" }` |
| Owner paused code | 423 | `{ "status": "paused" }` |
| Admin disabled code | 410 | `{ "status": "disabled" }` |
| Stored destination is not a safe public `http(s)` URL | 410 | `{ "status": "blocked" }` |
| Before `starts_at` | 503 | `{ "status": "scheduled" }` |
| At/after `expires_at` | 410 | `{ "status": "expired" }` |
| Maintenance mode | 503 | `{ "status": "maintenance" }` |
| Rate limited | 429 | `{ "status": "rate_limited" }` |
| Unexpected server/lookup error | 500 | `{ "status": "error" }` |

The static `/r/?c=<code>` page calls this endpoint with `?format=json`, then re-validates the returned destination client-side (`validateRedirectTarget`) and requires an explicit user click before opening it.

### HTML responses

- Success: `302` with `Location` and no body.
- Non-success: an HTML page titled with the status reason, escaped code, `noindex`, and a link to `APP_URL`. Status codes match the table above (`not_found` 404, `paused` 423, `disabled`/`expired`/`blocked` 410, `scheduled`/`maintenance` 503, rate limit 429, unexpected error 500 or 410 for invalid post-evaluation destination). Rate-limit HTML is the blocked page with title "Too many requests".

### Example

```bash
curl -i "https://<ref>.supabase.co/functions/v1/r/AbC123xY?format=json" \
  -H "apikey: <anon-key>"
# HTTP/2 200
# {"status":"ok","destination":"https://example.com/"}
```

---

## `POST /functions/v1/report-abuse`

Public abuse report form endpoint used by the `/r` resolver page.

### Request

```json
{
  "shortCode": "AbC123xY",
  "reason": "phishing",
  "details": "Optional description, up to 2000 characters"
}
```

- `reason`: one of `phishing`, `malware`, `spam`, `illegal`, `copyright`, `other`.
- `shortCode` must match the short-code syntax.
- `details` is trimmed and truncated to 2,000 characters.
- Optional `Authorization: Bearer <user-jwt>`: if valid, the user's id/e-mail are stored as reporter; an invalid token is ignored (reporter stays anonymous). In practice the resolver page sends only the anon key.

### Behavior

- Rate limit: 20 accepted reports per hour per hashed IP (`report:<sha256(ip:salt:day)>`) via `check_rate_limit`; exceeded → `429 { "error": "rate_limited" }`.
- Inserts into `abuse_reports` with `status = 'open'`; `qr_id` is filled when the short code matches a dynamic code, otherwise null.
- Auto-disable: if the code exists and its count of `open` reports is ≥ `platform_settings.abuse_auto_block_threshold` (default 3), the code is updated to `status = 'disabled'` (unless already disabled). This happens without a separate audit RPC; `audit_row_change` logs the service-role update.
- The response is the same whether or not the code exists, to avoid code enumeration.

### Responses

| HTTP | Body |
| --- | --- |
| 200 | `{ "ok": true }` |
| 400 | `{ "error": "invalid_json" \| "invalid_code" \| "invalid_reason" }` |
| 405 | `{ "error": "method_not_allowed" }` |
| 429 | `{ "error": "rate_limited" }` |
| 500 | `{ "error": "report_failed" \| "server_error" }` |

If the rate-limit RPC returns an error response, `data` is null and the report continues (availability over strict limiting); if the RPC call throws, the outer catch returns `500 { "error": "server_error" }`.

---

## `POST /functions/v1/create-checkout`

Creates a Stripe Checkout Session for a paid plan. Requires a valid Supabase user JWT (`verify_jwt = true`).

### Request

```json
{ "planId": "pro", "billingInterval": "monthly" }
```

- `planId`: `"pro"` or `"business"` (anything else → `invalid_plan`; Free cannot be checked out).
- `billingInterval`: `"monthly"` or `"yearly"`.

### Server checks

1. `getAuthUser(req)` → null → `401 { "error": "unauthorized" }`.
2. Profile row must exist (`404 profile_not_found`) and `status === 'active'` (`403 account_suspended`).
3. `platform_settings.payments_enabled` must be true and `maintenance_mode` false, otherwise `503 payments_disabled`.
4. Plan must exist in `plan_configs` (`404 plan_not_found`); price is `price_yearly_usd` or `price_monthly_usd`, converted to cents and must be a positive finite integer (`400 invalid_price`).
5. `STRIPE_SECRET_KEY` must be configured (`503 payments_disabled`).

### Stripe session

The function calls `POST https://api.stripe.com/v1/checkout/sessions` (`Stripe-Version: 2024-06-20`) with form fields:

- `mode=subscription`, `customer_email`, `client_reference_id=<user id>`, `allow_promotion_codes=true`
- `success_url=${APP_URL}/dashboard/billing/?checkout=success`, `cancel_url=${APP_URL}/dashboard/billing/?checkout=cancelled`
- one line item using inline `price_data` (currency `usd`, `unit_amount` = plan price in cents, recurring interval `month` or `year`, product name `QR Master Pro` / `QR Master Business`, quantity 1)
- metadata `user_id`, `plan_id`, `billing_interval` on the session, plus `subscription_data[metadata][user_id]` and `[plan_id]` so subscription webhooks carry them.

**The function never upgrades a plan.** Only `stripe-webhook` can change subscription state.

### Responses

| HTTP | Body | Meaning |
| --- | --- | --- |
| 200 | `{ "url": "https://checkout.stripe.com/..." }` | Redirect the browser to this URL |
| 400 | `{ "error": "invalid_json" \| "invalid_plan" \| "invalid_price" }` | Bad request |
| 401 | `{ "error": "unauthorized" }` | Missing/invalid JWT |
| 403 | `{ "error": "account_suspended" }` | Profile suspended |
| 404 | `{ "error": "profile_not_found" \| "plan_not_found" }` | Missing row |
| 405 | `{ "error": "method_not_allowed" }` | Not POST |
| 502 | `{ "error": "checkout_failed" }` | Stripe call failed or returned no URL |
| 503 | `{ "error": "payments_disabled" }` | Flag off, maintenance, or Stripe key missing |

---

## `POST /functions/v1/cancel-subscription`

Requests cancellation at period end for the caller's Stripe subscription. Requires a valid user JWT.

### Request

Empty body or `{}`; no fields are read.

### Behavior

1. Loads the caller's `subscriptions` row by `user_id` (`404 subscription_not_found` if missing or query fails).
2. Refuses if `plan_id === 'free'`, status is not `active`/`trialing`, provider is not `stripe`, or `provider_subscription_id` is missing (`400 no_paid_subscription` or `400 not_manageable`).
3. If `cancel_at_period_end` is already true, returns `200 { "ok": true }` (idempotent).
4. Requires `STRIPE_SECRET_KEY` (`503 payments_disabled`).
5. Calls `POST https://api.stripe.com/v1/subscriptions/<provider_subscription_id>` with `cancel_at_period_end=true` (`Stripe-Version: 2024-06-20`). Stripe failure → `502 cancel_failed`.
6. Persists `cancel_at_period_end: true` on the row (access continues until the period ends; Stripe's subscription webhooks remain authoritative) and returns `200 { "ok": true }`.

### Responses

| HTTP | Body |
| --- | --- |
| 200 | `{ "ok": true }` |
| 400 | `{ "error": "no_paid_subscription" \| "not_manageable" }` |
| 401 | `{ "error": "unauthorized" }` |
| 404 | `{ "error": "subscription_not_found" }` |
| 405 | `{ "error": "method_not_allowed" }` |
| 502 | `{ "error": "cancel_failed" }` |
| 503 | `{ "error": "payments_disabled" }` |

The web app shows the cancel control only when payments are enabled (build flag + cloud mode), and this function additionally requires a Stripe key and a Stripe-managed paid subscription.

---

## `POST /functions/v1/delete-account`

Deletes the caller's own account. Requires a valid user JWT. Body is ignored.

1. Inserts an `audit_logs` row (`action: 'account.delete'`, target profile id, metadata e-mail + `requested_by: 'self'`) before deletion.
2. Calls `supabase.auth.admin.deleteUser(user.id)`. Foreign-key cascades remove the profile, subscriptions, folders, QR codes, scans, payments and reports per [DATABASE.md](DATABASE.md); `audit_logs.actor_id` becomes null.

| HTTP | Body |
| --- | --- |
| 200 | `{ "ok": true }` |
| 401 | `{ "error": "unauthorized" }` |
| 405 | `{ "error": "method_not_allowed" }` |
| 500 | `{ "error": "delete_failed" }` |

---

## `POST /functions/v1/stripe-webhook`

Receives Stripe events. **This is the only code path that activates, changes, or cancels a paid subscription or records a payment.**

### Security

- `STRIPE_WEBHOOK_SECRET` must be set; otherwise every request returns `503 { "error": "webhook_not_configured" }` (fail closed).
- Reads the **raw** request body as text and verifies the `stripe-signature` header (`t=<unix>,v1=<hex>[,v1=...]`) with HMAC-SHA256 over `${t}.${rawBody}` using constant-time comparison, tolerance ±300 seconds, accepting any matching `v1` signature during secret rotation. Invalid/missing/stale → `400 { "error": "invalid_signature" }`.
- Only after signature verification is the JSON parsed.

### Handled events

| `event.type` | Action | `result` examples |
| --- | --- | --- |
| `checkout.session.completed` | For `mode === 'subscription'` with a string `subscription`: if the subscription row already exists (or `client_reference_id` is present) and a customer id is present, sets `provider_customer_id` on that user's subscription. **Does not change the plan.** | `checkout_linked:<user>` or `checkout_awaiting_subscription_event` |
| `customer.subscription.created` / `customer.subscription.updated` | Resolves the user from trusted subscription metadata `user_id` or an existing `provider_subscription_id`; requires an existing profile; resolves `plan_id` from metadata `plan_id` (pro/business) or keeps the existing paid plan (never invents one); maps Stripe status (`active`, `trialing`, `past_due`, `incomplete`; unknown/paused → `canceled`); extracts period bounds from root or first item; upserts the user's subscription row with provider `stripe`. | `updated:<user>:<plan>:<status>` |
| `customer.subscription.deleted` | Marks the user's subscription `status = 'canceled'`, `cancel_at_period_end = false` (plan falls back to Free via `current_plan_id`). | `canceled:<user>` |
| `invoice.paid` / `invoice.payment_succeeded` | Resolves the subscription by provider subscription id or invoice metadata `user_id`; upserts a `payments` row with `status = 'succeeded'`, `provider = 'stripe'`, `provider_payment_id = 'invoice:<invoice id>'`, amount from `amount_paid` (cents → USD) and 3-letter uppercase currency. | `payment_succeeded:<invoice>` |
| `invoice.payment_failed` | Upserts a `payments` row with `status = 'failed'`, using `amount_due` fallback. `ignoreDuplicates: true` ensures an existing successful payment for the same invoice id is never overwritten. | `payment_failed:<invoice>` |
| anything else | Ignored with `200`. | `ignored:<type>` |

Ignored-but-valid cases return `200` with `received: true` and a result such as `ignored:unknown_subscription`, `ignored:unknown_profile`, `ignored:missing_plan`, `ignored:missing_subscription_id`, `ignored:missing_invoice_id`, or `ignored:malformed_event`.

After processing, the function writes an `audit_logs` row (`action: 'stripe.<event.type>'`, target `stripe_event`, metadata `{ result }`). If processing (not audit insertion) throws, it returns `500 { "error": "processing_failed" }` so Stripe retries; subscription upserts on `user_id` and payment upserts on `provider_payment_id` are idempotent. Returning 5xx for an event Stripe cannot eventually process (e.g. missing profile) is possible; configure the Stripe endpoint to deliver at least the six subscription/invoice event types listed above.

### Success shape

```json
{ "received": true, "result": "updated:3f0c...:pro:active" }
```

### Stripe endpoint configuration

Endpoint URL: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`.

Recommended events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed` (the function also handles `invoice.payment_succeeded`).

---

## PostgREST usage in clients

Web and admin use `@supabase/supabase-js` with the anon key. Common calls:

| Area | Call |
| --- | --- |
| Auth | `supabase.auth.signUp`, `signInWithPassword`, `signInWithOAuth({ provider: 'google' \| 'apple' })`, `resetPasswordForEmail`, `updateUser`, `resend`, `signOut`, `getSession`, `getUser` |
| QR codes | `from('qr_codes').select/insert/update/delete` (RLS owner/admin; triggers enforce quotas, immutability and design gating) |
| Folders | `from('folders')` CRUD (trigger enforces folder quota) |
| Analytics | `from('qr_scans').select(...).in('qr_id', ids)` (owner/admin select only, max 5,000 in UI) |
| Subscription/payments | `from('subscriptions').select(...)`, `from('payments').select(...)` (read-only) |
| Plans | `from('plan_configs').select('*')` (public); admin `update(...)` |
| Admin moderation | `from('profiles').update({ status })`, `from('qr_codes').update({ status })`, `from('abuse_reports').update(...)`, `from('platform_settings').update(...)` |
| Admin audit | `rpc('log_admin_action', { p_action, p_target_type, p_target_id, p_metadata })` after privileged actions |
| Admin reads | `from('profiles')`, `from('subscriptions')`, `from('payments')`, `from('qr_codes')`, `from('abuse_reports')`, `from('audit_logs')`, `from('platform_settings')`, `from('plan_configs')` |

Direct writes outside the caller's own rows, subscription/payment changes, scan inserts, abuse report inserts and audit writes are rejected by RLS (no matching policy) even if someone calls PostgREST manually with the anon key and a valid JWT. Admin-only operations additionally depend on `public.is_admin()` evaluating the caller's current profile row server-side.

## Errors and conventions

- Edge Functions return lowercase snake_case error codes in `{ "error": "..." }` (or `{ "status": "..." }` for `r`). Clients map these to localized messages; they never display raw provider errors.
- No API version prefix is used. Stripe calls pin `Stripe-Version: 2024-06-20`.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required by every function that touches the database; missing values surface as 500-class errors (or fail-closed 503 for the webhook's missing signing secret).
- Edge Functions are implemented but have **not** been executed against a live Supabase project in this environment. Pure helper logic (redirect evaluation/sanitization, Stripe signature/status/period helpers, scan UA classification, HTML escaping) is unit-tested in `@qrmaster/core` (18 edge tests).
