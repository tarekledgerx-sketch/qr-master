# Installation

This guide covers local setup for every workspace, enabling the optional Supabase backend, configuring plans/payments, and running the mobile app.

## 1. Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | ≥ 20.11 | Node 20 LTS or newer |
| pnpm | 9.15.4 | `corepack enable` then `corepack prepare pnpm@9.15.4 --activate`, or `npm i -g pnpm@9.15.4` |
| Git | any recent | |
| Supabase CLI | latest | Optional — only needed for cloud mode backend deployment |
| Docker | optional | Only for `supabase start` local stack |
| Expo Go or Android/iOS toolchain | SDK 53 compatible | Optional — for running the mobile app on a device/emulator |

## 2. Install dependencies

```bash
git clone https://github.com/tarekledgerx-sketch/qr-master.git
cd qr-master
pnpm install
```

## 3. Run the web app (local mode by default)

```bash
pnpm dev:web
# http://localhost:3000
```

Without Supabase environment variables the web app runs in **local mode**:

- Data (accounts, QR codes, folders, scan history, local analytics) is stored in this browser's `localStorage`.
- Accounts use local PBKDF2-hashed passwords; they are not real server accounts.
- The Free plan applies; dynamic QR creation, cloud analytics and payments show a clear "backend required / not enabled" state instead of simulating success.
- The UI shows a "Local mode" badge so it is never confused with the cloud service.

Optional environment file `apps/web/.env.local` (copy from `.env.example`):

```dotenv
NEXT_PUBLIC_BASE_PATH=/qr-master          # leave empty when hosting at the root
NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SHORT_LINK_BASE=
NEXT_PUBLIC_PAYMENTS_ENABLED=false
```

All `NEXT_PUBLIC_*` values are inlined into the static bundle at build time. Never put the service-role key, Stripe secret or webhook secret in any `NEXT_PUBLIC_*` variable.

## 4. Enable the Supabase backend (cloud mode)

1. Create a Supabase project (or start a local stack with `supabase start`).
2. Link and apply migrations:

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   This applies `supabase/migrations/20260101000000_init.sql` (schema, triggers, quotas, RLS, rate-limit RPC) and `20260101000001_admin_rpc.sql` (`log_admin_action`).
3. Auth settings (Dashboard → Authentication → URL Configuration):
   - Site URL: your deployed site, e.g. `https://tarekledgerx-sketch.github.io/qr-master`
   - Redirect URLs: `https://tarekledgerx-sketch.github.io/qr-master/**` and `http://localhost:3000/**`
   - Email provider enabled; confirm email as desired. The `handle_new_user` trigger creates a profile and a Free subscription for every new auth user (and rejects sign-ups while `platform_settings.signups_enabled = false`).
4. Build-time web variables (`apps/web/.env.local` or repository Variables for the Pages workflow):
   - `NEXT_PUBLIC_SUPABASE_URL` — project URL (`https://<ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the **anon** public key
   - `NEXT_PUBLIC_SHORT_LINK_BASE` — e.g. `https://<ref>.supabase.co/functions/v1` so generated short links point at the `r` function (if omitted, links fall back to `<SITE_URL>/r/?c=<code>`, which resolves through the Edge Function when configured or shows a clear "backend not configured" state otherwise).
5. Deploy the Edge Functions and server-only secrets:

   ```bash
   cp supabase/functions/.env.example supabase/functions/.env
   # fill in the values, then:
   supabase secrets set --env-file supabase/functions/.env
   supabase functions deploy
   ```

   `supabase/config.toml` already sets `verify_jwt` per function (`health`, `r`, `report-abuse`, `stripe-webhook` = false with their own auth/signature checks; `create-checkout`, `cancel-subscription`, `delete-account` = true).
6. Restart `pnpm dev:web` with the variables set — the app switches to cloud mode (sign-up, dynamic QR, analytics, etc.).

### Promote the first admin

Sign up normally through `/register`, then in the Supabase SQL editor:

```sql
update public.profiles
set role = 'super_admin'
where email = 'you@example.com';
```

The SQL editor runs without `auth.uid()`, so the profile-protection trigger allows this bootstrap. Afterwards, admins manage roles through the database; the console intentionally has no admin sign-up screen.

## 5. Run the admin console

```bash
pnpm dev:admin
# http://localhost:3001/admin
```

Admin environment (`apps/admin/.env.local`):

```dotenv
NEXT_PUBLIC_BASE_PATH=/qr-master
NEXT_PUBLIC_ADMIN_BASE_PATH=/qr-master/admin
NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Without Supabase variables the console shows a clear "Backend configuration required" screen. With them, it shows a sign-in form for accounts whose `profiles.role` is `admin` or `super_admin` and whose `status` is `active`. Suspended or non-admin accounts see explanatory states and can sign out; no admin data is fetched for them.

## 6. Configure payments (optional, server-side only)

Payments are **disabled by default** and there is no "simulate payment" path.

1. Create Stripe products/prices for Pro and Business monthly.
2. Set Edge Function secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
3. Set the Edge Function secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and set the web build variable `NEXT_PUBLIC_PAYMENTS_ENABLED=true` so the checkout UI is allowed to call the function. The server still gates checkout: `create-checkout` requires `platform_settings.payments_enabled = true` (off by default) and `maintenance_mode = false`. Enable it in the Supabase SQL editor:

   ```sql
   update public.platform_settings
   set payments_enabled = true
   where id = 1;
   ```

   The admin console displays this flag read-only; it is server-managed. Prices come from `plan_configs` (`price_monthly_usd` / `price_yearly_usd`) and are sent to Stripe as inline `price_data`, so no Stripe Price IDs are required.
4. Register the Stripe webhook endpoint:

   ```
   https://<project-ref>.supabase.co/functions/v1/stripe-webhook
   ```

   Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` (also handled: `invoice.payment_succeeded`, `invoice.payment_failed`). The function verifies the raw-body HMAC signature and timestamp tolerance; it fails closed (`503 webhook_not_configured`) when `STRIPE_WEBHOOK_SECRET` is missing.
5. **Paid plans activate only from verified webhook events.** `create-checkout` never upgrades a plan; it only creates a Checkout Session with `user_id` and `plan_id`/interval metadata.

## 7. Run the mobile app

```bash
pnpm install
pnpm dev:mobile        # runs `expo start` in apps/mobile
```

Then press `a` for Android emulator, `i` for iOS simulator (macOS), or scan the QR code with Expo Go (SDK 53).

- The mobile app has no required environment variables. Optionally set `EXPO_PUBLIC_WEB_URL` to change the "open web app" link.
- Camera scanning requires a real device or an emulator with a virtual camera; camera permission text is configured in `app.json` via the `expo-camera` plugin.
- History and preferences are stored on-device with AsyncStorage; there is no server sync.
- Metro is configured for the pnpm monorepo in `apps/mobile/metro.config.js`. If you add native dependencies, use `pnpm --filter @qrmaster/mobile exec expo install <pkg>` and rebuild the dev client (`expo prebuild` / EAS) for native modules not in Expo Go.

Verify the JS bundle without a device:

```bash
cd apps/mobile
CI=1 pnpm exec expo export --platform android --output-dir dist
```

## 8. Common environment variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | web, admin | Supabase project URL (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web, admin | Supabase anon key, protected by RLS (public) |
| `NEXT_PUBLIC_SITE_URL` | web, admin | Canonical site URL used for absolute links |
| `NEXT_PUBLIC_BASE_PATH` | web, admin | Sub-path for static hosting (GitHub Pages: `/qr-master`) |
| `NEXT_PUBLIC_ADMIN_BASE_PATH` | admin | Admin sub-path (default `/qr-master/admin`) |
| `NEXT_PUBLIC_SHORT_LINK_BASE` | web | Base URL of the `r` Edge Function |
| `NEXT_PUBLIC_PAYMENTS_ENABLED` | web | Shows checkout only when `"true"`; webhook still gates activation |
| `APP_URL` | functions | Public site URL used in redirect pages and Stripe return URLs |
| `RATE_LIMIT_SALT` | functions | Salt for hashed rate-limit buckets |
| `STRIPE_SECRET_KEY` | functions | Stripe API key (server only) |
| `STRIPE_WEBHOOK_SECRET` | functions | Stripe webhook signing secret (server only) |

`SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` are injected by the Supabase Edge Functions runtime; they are listed in `supabase/functions/.env.example` for local runs only.

## 9. Troubleshooting

- **"Backend configuration required"**: `NEXT_PUBLIC_SUPABASE_*` variables were missing at build/dev time. Static exports inline env at build time — rebuild after changing them.
- **Admin sees "You do not have permission"**: confirm the signed-in account's `profiles.role` is `admin`/`super_admin` and `status = 'active'`.
- **Redirects from dynamic codes return "maintenance" (503)**: `platform_settings.maintenance_mode` is enabled; turn it off in Admin → Platform.
- **Rate-limited short links (429)**: `scan_rate_limit_per_minute` in platform settings or the `check_rate_limit` RPC bucket.
- **Mobile cannot resolve workspace packages**: run installs from the repo root with pnpm (not npm/yarn) and keep `metro.config.js` watch folders pointed at the workspace root.
