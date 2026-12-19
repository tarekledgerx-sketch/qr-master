# Architecture

QR Master is a pnpm + Turborepo TypeScript monorepo. The web app and admin console are **fully static Next.js exports** (hosted on GitHub Pages), the mobile app is an **offline-first Expo** companion, and all server-side behavior runs in **Supabase** (Auth, PostgreSQL with RLS, and Deno Edge Functions).

## 1. Runtime topology

```
                 ┌─────────────────────────────────────────────┐
                 │              GitHub Pages (static)          │
                 │  /qr-master/            → apps/web export  │
                 │  /qr-master/admin/      → apps/admin export│
                 └───────────────┬─────────────────────────────┘
                                 │ HTTPS (static assets only)
        ┌────────────────────────┼─────────────────────────────┐
        │                        │                             │
   Browser: web            Browser: admin               Mobile: Expo app
   (generator, scanner,    (role-gated console)         (generate, scan, history;
    auth, dashboard)                                    local AsyncStorage only)
        │                        │
        │ supabase-js            │ supabase-js (anon key + RLS only)
        ▼                        ▼
┌───────────────────────────────────────────────────────────────┐
│                         Supabase project                      │
│  Auth (email/password, sessions)                              │
│  PostgREST + PostgreSQL (tables, triggers, RLS, RPCs)         │
│  Edge Functions (Deno):                                       │
│    health · r · report-abuse · create-checkout ·              │
│    cancel-subscription · delete-account · stripe-webhook      │
└───────────────┬───────────────────────────────────────────────┘
                │ server-side HTTPS (secrets only in function env)
        ┌───────┴────────┐
        ▼                ▼
     Stripe API     (customer redirect destination)
```

Key properties:

- **No Next.js server at runtime.** Every page is pre-rendered at build time (`output: 'export'`), so there are no API routes, server actions, middleware, or server-rendered per-request data. Anything requiring a server is either a Supabase call from the browser or an Edge Function.
- **Two build-time base paths.** Web uses `NEXT_PUBLIC_BASE_PATH` (`/qr-master` on Pages). Admin defaults to `${siteBase}/admin` (`/qr-master/admin`). During the Pages workflow the admin export is copied into `apps/web/out/admin/`.
- **No secret ever reaches a browser bundle.** Web/admin only read `NEXT_PUBLIC_*` values. The Supabase **anon** key is public and protected by RLS. `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `RATE_LIMIT_SALT` exist only in Edge Function secrets.
- **Local mode is a first-class, clearly-labelled fallback.** When Supabase public env vars are missing or invalid, the web app uses `localStorage` and the Free plan only; server-dependent features show explicit "backend required / payments disabled" states instead of faking success.

## 2. Repository map

```
apps/
  web/      Next.js 15 App Router static export — public site, auth, generator,
            scanner, resolver page, dashboard, analytics, billing
  admin/    Next.js 15 App Router static export — admin console (served at /admin)
  mobile/   Expo SDK 53 + expo-router app — offline companion (4 tabs)
packages/
  types/        Shared domain types (QR content, designs, plans, records, API shapes)
  core/         Pure TS domain logic: payload builders, design defaults/evaluation,
                URL/redirect safety, short codes, plans/quotas, analytics
                aggregation, formatting, en/ar dictionaries, edge-function pure helpers
  validation/   Zod schemas used by web, admin and tests (auth, content, dynamic QR,
                plans, moderation, platform settings)
  qr-engine/    QR matrix generation, custom SVG painting, raster/PDF export helpers
  ui/           Radix + Tailwind component library shared by web and admin
supabase/
  migrations/   PostgreSQL schema + triggers + RLS + RPCs
  functions/    Deno Edge Functions and `_shared/` helpers
  config.toml   Local stack and per-function JWT settings
docs/           INSTALLATION, ARCHITECTURE, DATABASE, API, DEPLOYMENT, SECURITY, CONTRIBUTING
.github/workflows/  ci.yml (verify) and deploy.yml (GitHub Pages)
```

Dependency direction is acyclic: `types` ← `core` ← `qr-engine`; `ui` is independent; apps depend on packages. Workspace packages export TypeScript source directly and Next/Metro transpile them (`transpilePackages` in Next, `watchFolders` in Metro).

## 3. Web app (`apps/web`)

Next.js App Router, React 19, Tailwind CSS 3.4, Radix-based components from `@qrmaster/ui`. Bilingual English/Arabic with document `dir="rtl"` for Arabic, light/dark/system themes, persisted in `localStorage` and applied by an inline bootstrap script before first paint (`qrm.theme`, `qrm.locale`).

### Routes (all static)

| Area | Routes |
| --- | --- |
| Public | `/` (landing), `/pricing`, `/privacy`, `/terms` |
| Tools | `/generator` (anonymous, Free plan; saving requires an account), `/scanner` |
| Short-link resolver | `/r/?c=<code>` (no dynamic route segments; reads query params via `useQueryParams`) |
| Auth | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` |
| Dashboard | `/dashboard`, `/dashboard/codes`, `/dashboard/codes/view/?id=<id>`, `/dashboard/folders`, `/dashboard/generator`, `/dashboard/scanner`, `/dashboard/analytics`, `/dashboard/settings`, `/dashboard/billing` |

Query-string parameters are used instead of dynamic segments because static export cannot pre-render arbitrary IDs.

### Key modules

- `src/lib/config.ts` — build-time public config (`BASE_PATH`, `SITE_URL`, Supabase URL/anon key, short-link base, payments flag). `isSupabaseConfigured` requires an `https://*.supabase.co` URL and a non-trivial anon key.
- `src/lib/supabase.ts` — lazy singleton Supabase browser client (`persistSession`, `autoRefreshToken`, PKCE).
- `src/lib/auth.tsx` — `AuthProvider` with two backends:
  - **Cloud:** Supabase Auth; email verification, password reset, profile and session handling.
  - **Local:** accounts stored in `localStorage` with PBKDF2-hashed passwords; clearly labelled local mode; no server claims.
- `src/lib/data.ts` — data access for codes, folders, scans, subscription and payments. Every function branches on `getSupabase()`: cloud mode uses PostgREST/RLS; local mode reads/writes `localStorage`. Database errors map to i18n keys (`quota_exceeded` → quota message, RLS errors → forbidden).
- `src/lib/local-store.ts` — defensive `localStorage` read/write helpers.
- `src/lib/scan-utils.ts`, `src/components/scanner-view.tsx` — browser scanning pipeline (camera stream frames decoded with `jsQR`), image upload, camera switching and flashlight where the platform exposes torch support, plus safe preview/confirmation before opening URLs.
- `src/components/generator.tsx` — the shared generator UI (14 content types, live SVG preview, design controls, templates, plan gating, export, save/create dynamic code). Used by `/generator` and `/dashboard/generator` and for editing via `/dashboard/codes/view`.
- `src/components/qr-preview.tsx`, `src/components/design-panel.tsx`, `src/components/content-form.tsx`, plan cards, shells and providers.
- `src/app/r/page.tsx` — resolver UI used when short links point to `<SITE_URL>/r/?c=<code>`. It calls the `r` Edge Function with `?format=json`, re-validates the destination with `validateRedirectTarget`, lets the user open it explicitly, and offers an abuse report form backed by `report-abuse`.

### Generator flow

1. User selects one of 14 content types; `packages/core` builds the payload (`buildQrPayload` with Wi-Fi/vCard/iCalendar escaping).
2. Design controls edit a `QrDesign` (colors, gradient, dot/corner/eye styles, logo, frames, labels, CTA, size, quiet zone, error correction).
3. `evaluateDesign` computes contrast and scannability warnings shown in the UI.
4. `packages/qr-engine` produces the QR matrix and custom SVG (`renderQrSvg`).
5. Export:
   - **SVG:** direct download of the generated SVG.
   - **PNG:** SVG → image → canvas (`@qrmaster/qr-engine/raster`).
   - **PDF:** lazy `import('@qrmaster/qr-engine/pdf')` so jsPDF stays out of the initial bundle; gated by `planAllows(planId, 'pdfExport')`.
6. Save:
   - **Static:** stored as a `qr_codes` row (`mode = 'static'`, `short_code = null`) in cloud mode, or in local storage in local mode.
   - **Dynamic:** only in cloud mode. Destination is validated with `validateDynamicDestination`; a random short code is generated client-side from a cryptographic source; the row is inserted with `mode = 'dynamic'`. Local mode refuses and explains that dynamic codes need the backend. Server triggers re-check quotas, destination scheme, short-code format/immutability and plan-gated design features.

Design features locked by the user's plan are stripped before save (`applyPlanToDesign`) and also rejected by the `enforce_qr_limits` trigger.

### Analytics

In cloud mode `fetchScans(qrIds)` loads up to 5,000 scan events for the user's codes. `packages/core/analytics.ts` aggregates them into day/week/month series, device/browser/OS/country/referrer breakdowns and top codes; the dashboard offers 7d/30d/90d/12m ranges, a code filter and CSV export. In local mode no server-side scan events exist (`fetchScans` returns an empty list), so analytics shows its empty/no-data states rather than invented numbers. Metrics are deliberately privacy-first: coarse UA categories, optional CDN country header, no cookies/fingerprinting, and the UI does not claim "unique visitors".

### Billing UI

`/dashboard/billing` shows the current plan (from `fetchSubscription`), plan comparison, payment history, and checkout/cancel controls. Checkout is available only when **all** of these hold: `NEXT_PUBLIC_PAYMENTS_ENABLED=true` at build time, Supabase cloud mode, and the server's `create-checkout` accepts the request (requiring `platform_settings.payments_enabled = true`, no maintenance mode, and a configured Stripe key). Otherwise the UI clearly states that payments are disabled. There is no simulated payment or client-side plan upgrade.

## 4. Admin console (`apps/admin`)

A separate static Next.js export mounted at `/qr-master/admin`. It contains only a sign-in screen plus the console; there is no admin sign-up.

- `src/lib/admin-context.tsx` and `src/components/admin-gate.tsx` load the signed-in user's own `profiles` row and require `role in ('admin','super_admin')` **and** `status = 'active'`, re-reading it on auth changes. Non-admin or suspended accounts see an explanatory state with sign-out and no data queries.
- `src/lib/data.ts` performs all reads and mutations directly against Supabase with the anon key; RLS and helper functions (`is_admin()`, `is_super_admin()`) enforce authorization in PostgreSQL. No service-role key exists in the console.
- Admin mutations call `log_admin_action(...)` to record semantic actions with reasons; database triggers also capture table-level mutations by admins and service-role callers.

| Route | Purpose |
| --- | --- |
| `/` | Overview metrics (users, active users, codes, dynamic codes, 30-day scans, MRR from paid plans, conversion), recent reports and audit entries |
| `/users` | Search/filter profiles; suspend (reason required) / reactivate |
| `/codes` | Moderate QR codes; disable with reason / re-enable |
| `/subscriptions` | Read-only subscription list |
| `/payments` | Read-only payment records |
| `/plans` | Edit plan prices and quotas via `planUpdateSchema` (yearly price derived as 10× monthly) |
| `/reports` | Abuse reports: resolve/dismiss, disable the reported code |
| `/audit` | Audit log viewer |
| `/platform` | Maintenance mode, signups enabled, redirect rate limit; payments-enabled and abuse threshold shown read-only |

## 5. Mobile companion (`apps/mobile`)

Expo SDK 53, React Native 0.79, expo-router 5 with four tabs:

| Tab | File | Behavior |
| --- | --- | --- |
| Generate | `app/(tabs)/index.tsx` | 14 content types, design templates, live SVG preview via `react-native-svg` (`SvgXml`), contrast/scannability warning, copy/share, save to local history |
| Scan | `app/(tabs)/scan.tsx` | `expo-camera` QR scanning with permission flow, camera switch, flashlight (back camera); result requires confirmation before opening a validated http(s) URL; copy; auto-saves to history |
| History | `app/(tabs)/history.tsx` | Device-local history (AsyncStorage, max 100, deduplicated), filter generated/scanned, copy, safe open, delete/clear |
| Settings | `app/(tabs)/settings.tsx` | English/Arabic, light/dark/system theme, history management, link to the web app |

- `src/lib/history-core.ts` holds pure history logic (unit-tested); `src/lib/history.tsx` is the AsyncStorage-backed provider.
- `src/lib/content-forms.ts` defines the mobile field specs and payload builder bridge.
- `src/lib/i18n.tsx` and `src/lib/theme.tsx` persist locale/theme under `qrm.mobile.locale` / `qrm.mobile.theme`; RTL is handled with writing direction/alignment rather than force-RTL.
- The app has no account system, no Supabase client and no server sync. Dynamic QR management, analytics and billing stay in the web app.

## 6. Shared packages

### `@qrmaster/types`
Pure TypeScript types: `QrContentType`, content input shapes, `QrDesign`, `QrCodeRecord`, `Folder`, `ScanEvent`, `Plan`, `SubscriptionStatus`, `Payment`, `AbuseReport`, `AuditLog`, etc.

### `@qrmaster/core`
Dependency-free domain logic (except `qrcode` is *not* here — it lives in qr-engine):

- `qr/payloads.ts` — payload builders for all 14 types, `describePayload`, escaping helpers.
- `qr/design.ts` — `DEFAULT_DESIGN`, `QR_TEMPLATES`, normalization, `evaluateDesign` contrast/scannability checks.
- `qr/url-safety.ts` — URL validation, private/blocked host rules, redirect target sanitization (`validateRedirectTarget`, `validateUrl`, `validateDynamicDestination` re-export/usage).
- `qr/short-code.ts` — cryptographically random short-code generation and validation.
- `plans.ts` — `PLAN_LIMITS`, `PLANS`, `checkQrQuota`, `planAllows`.
- `analytics.ts` — scan aggregation.
- `format.ts` — date/number/relative formatting.
- `i18n/en.ts`, `i18n/ar.ts`, `i18n/index.ts` — complete bilingual dictionary and `translate`.
- Pure helpers mirroring Edge Function logic (stripe signature/status mapping, redirect evaluation, headers, etc.) so they can be unit-tested in Node without Deno.

### `@qrmaster/qr-engine`
`matrix.ts` (QR matrix via `qrcode`), `svg.ts` (custom SVG painting with gradients, dots, corners, eyes, logo, frames, labels, CTA, quiet zone), `raster.ts` (SVG → PNG in browser), `pdf.ts` (jsPDF export, lazy-loaded via `@qrmaster/qr-engine/pdf`).

### `@qrmaster/validation`
Zod schemas for auth, QR content (discriminated union of all 14 types), dynamic destination, QR create/update, folders, abuse reports, plan edits, user suspension and platform settings.

### `@qrmaster/ui`
Radix primitives + Tailwind components: Button, Card, Input/Textarea/Select/Switch, Badge, Alert, Dialog/ConfirmDialog, Pagination, StatCard, Skeleton, Toast provider, etc. Shared by web and admin only (mobile uses React Native components and shares no DOM UI).

## 7. Server-side architecture (Supabase)

### Database
PostgreSQL schema with RLS on every table; details in [DATABASE.md](DATABASE.md). Important invariants enforced in the database, not just the UI:

- Users can read/update only their own profile and cannot change `role`, `status` or `email` (trigger `protect_profile_fields`). Only super admins can grant/revoke admin roles, and admins cannot modify super admins.
- Folders and QR codes are owner-scoped by RLS; triggers enforce plan quotas, immutable `mode`/`type`/`short_code` on update, valid dynamic destinations (`http(s)://`), valid folder ownership, and plan-gated logo/frame features.
- Dynamic (non-admin) updates cannot set or re-enable `disabled`; only admins/service role can disable or re-enable a code. Users may still pause/resume their own codes.
- `subscriptions`, `payments`, `qr_scans`, `audit_logs`, `abuse_reports`, `platform_settings` are read-only to clients (select policies only), except admin update policies where documented. All writes to these tables come from triggers or Edge Functions using the service role.
- `plan_configs` is publicly readable; only admins can update it.
- A new auth user gets a `profiles` row and a Free subscription via `handle_new_user`; sign-ups are rejected when `platform_settings.signups_enabled = false`.

### Edge Functions

| Function | JWT verification (`config.toml`) | Responsibility |
| --- | --- | --- |
| `health` | off | Public health probe `{ ok: true, service: 'qr-master-functions' }` |
| `r` | off (public by design) | Resolve a dynamic short code, enforce maintenance/rate limit, validate destination, record a scan, issue a 302 (HTML) or JSON for `/r` resolver |
| `report-abuse` | off (public form; own rate limit) | Rate-limited abuse report insertion; optional reporter identity if a valid bearer token is present; auto-disables code at threshold |
| `stripe-webhook` | off; verifies Stripe HMAC signature over raw body | The **only** place paid plans/payments change; fails closed without `STRIPE_WEBHOOK_SECRET` |
| `create-checkout` | on (user JWT) | Creates a Stripe Checkout Session for pro/business; never upgrades a plan |
| `cancel-subscription` | on (user JWT) | Sets `cancel_at_period_end` in Stripe for the caller's Stripe subscription |
| `delete-account` | on (user JWT) | Writes audit entry and deletes the caller's auth user via service role (cascades profile and user data) |

Function-specific request/response contracts are in [API.md](API.md).

### Why Edge Functions use service role

The anon key + RLS intentionally does not permit clients to insert `qr_scans` (would allow fake analytics), read/write any abuse report, modify subscriptions/payments, or update platform settings. Edge Functions run with `SUPABASE_SERVICE_ROLE_KEY` and are therefore trusted server code; they re-validate every input and never trust client-supplied identity for authenticated actions (`getAuthUser` resolves the JWT). Public functions have their own protections: maintenance check + hashed-IP rate limiting for `r`, report rate limit + sanitized insert for `report-abuse`, and HMAC signature + timestamp tolerance for `stripe-webhook`.

## 8. End-to-end flows

### Dynamic QR creation (cloud mode only)
1. Generator validates the destination with `validateDynamicDestination`.
2. A random short code is generated (6–16 alphanumeric via Web Crypto).
3. `insertCode` inserts into `qr_codes` (`mode: 'dynamic'`, `short_code`, `payload`, `design`, optional schedule/folder).
4. `enforce_qr_limits` checks ownership, destination starts with `http(s)://`, short-code format, plan quota (`max_dynamic_qr` among non-archived), and plan-gated design features.
5. The short link shown is `${NEXT_PUBLIC_SHORT_LINK_BASE}/r/<code>` when configured, otherwise `${SITE_URL}/r/?c=<code>` (the static resolver page which itself calls the `r` function JSON API).

### Dynamic QR scan/redirect
1. Request hits the `r` function (`GET /functions/v1/r/<code>` or `?code=`/`?c=`; HTTPS `.../functions/v1/r/<code>` when using `NEXT_PUBLIC_SHORT_LINK_BASE`).
2. Function checks method, loads `platform_settings` (maintenance → 503 with `Retry-After: 120`, rate limit → 429), validates the code format (→ 404).
3. It loads the row by `short_code` where `mode = 'dynamic'`, then `evaluateRedirect` decides: `not_found` 404, `disabled` 410, `paused` 423, `blocked` 410, `scheduled` 503, `expired` 410, `ok` 302.
4. For `ok`, it classifies the User-Agent into coarse device/browser/OS, reads an approximate country header if the CDN provides one, extracts referrer host, inserts a `qr_scans` row, and re-validates the destination with `sanitizeRedirectTarget` immediately before the 302. HTML error pages are escaped and `noindex`; JSON responses return only a status and (for `ok`) the destination.
5. The static `/r` resolver UI (if used) calls the same function with `?format=json`, re-validates the returned destination, shows the host, and requires the user to click before opening it. Never auto-opens.

### Checkout and subscription activation
1. Signed-in user selects Pro/Business + monthly/yearly on `/dashboard/billing`; UI checks `NEXT_PUBLIC_PAYMENTS_ENABLED` and cloud mode.
2. `supabase.functions.invoke('create-checkout', { planId, billingInterval })` sends the user JWT.
3. Function authenticates the JWT, loads the profile (must be active), checks `platform_settings.payments_enabled = true` and `maintenance_mode = false`, loads price from `plan_configs`, and creates a Stripe Checkout Session with inline `price_data` and metadata (`user_id`, `plan_id`, `billing_interval`). It returns the Stripe URL; **no plan change**.
4. User pays on Stripe; Stripe calls `stripe-webhook`.
5. `stripe-webhook` verifies the raw-body signature and timestamp tolerance, then: `checkout.session.completed` only links `provider_customer_id`; `customer.subscription.created/updated` upserts the subscription (`plan_id` from metadata or an existing paid row); `customer.subscription.deleted` marks it `canceled`; invoice events upsert idempotent `payments` rows (`provider_payment_id = invoice:<id>`). `current_plan_id` only treats `active`/`trialing` subscriptions whose `current_period_end` is null or in the future as effective paid plans.
6. A separate `customer.subscription.deleted`/updated event at period end drives the downgrade to the Free plan limits.

### Account deletion
`deleteAccount` in `auth.tsx` calls the `delete-account` function with the user's JWT. The function writes an audit entry and calls `supabase.auth.admin.deleteUser`, cascading `profiles` and owned `folders`/`qr_codes`/`subscriptions`/`payments`/`abuse_reports` per foreign keys, and setting `audit_logs.actor_id` to null. In local mode, account deletion clears local user data.

## 9. Local mode vs cloud mode

| Capability | Local mode (no Supabase env) | Cloud mode (Supabase env) |
| --- | --- | --- |
| Data storage | Browser `localStorage` | Supabase Postgres with RLS |
| Accounts | Local PBKDF2-hashed accounts | Supabase Auth |
| Static QR generate/export | Yes (Free plan; PNG/SVG) | Yes, plan-gated (PDF on Pro/Business) |
| Save codes/folders | Yes (browser) | Yes (synced to account) |
| Dynamic QR codes | Disabled with explicit message | Yes (plan quota) |
| Scans/analytics | No server scan tracking or local scan analytics (empty/no-data states) | Recorded by `r`, stored in `qr_scans`, aggregated client-side |
| Abuse reporting on `/r` | Not available (`no_backend` state) | Calls `report-abuse` |
| Payments | Disabled | Available only if payments flags + Stripe configured |
| Admin console | Shows "Backend configuration required" | Works for active admin roles |

The mode is determined at build/dev time by `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` and cannot be switched at runtime; rebuild after changing them.

## 10. Cross-cutting concerns

- **i18n/RTL:** all copy is key-based in `packages/core/src/i18n/{en,ar}.ts`; Arabic sets `dir="rtl"` and uses logical CSS properties/Tailwind logical utilities. Mobile sets writing direction and text alignment explicitly.
- **Theming:** CSS variables with light/dark palettes; system mode follows `prefers-color-scheme`; no flash of wrong theme via inline bootstrap script.
- **Accessibility:** semantic buttons/labels, focus-visible rings, Radix dialogs for focus management, `sr-only` labels and `aria-invalid` on form fields.
- **Error handling:** loading skeletons, empty states, inline error alerts, retry actions, confirm dialogs for destructive actions, and toasts for outcomes.
- **Static-export constraints:** no `next/image` optimization, no dynamic route segments, no server-only APIs in pages. Query params are read through `useQueryParams`/`useQueryParam` (effects reading `window.location.search` after mount), avoiding `useSearchParams` prerender requirements. Post-login `?next=` targets pass through `safeNextPath`, which only accepts same-site relative paths.

See [DATABASE.md](DATABASE.md), [API.md](API.md), [SECURITY.md](SECURITY.md), and [DEPLOYMENT.md](DEPLOYMENT.md) for the detailed contracts.
