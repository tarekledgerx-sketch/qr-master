# Security

This document describes the threat model, implemented controls, and remaining limitations of QR Master. It is written to match the code and migrations in this repository — not marketing claims. No third-party penetration test or live backend security review has been performed.

## 1. Reporting a vulnerability

Please do not open a public issue for an unpatched vulnerability. Use GitHub's private vulnerability reporting on the repository (**Security → Report a vulnerability**; enable it in repository settings if it is not already on) or contact the repository owner privately through GitHub. Include steps to reproduce, affected component/commit, and impact. Never include real user data, Supabase service keys, Stripe secrets, or access tokens in a report.

## 2. Assets and trust boundaries

| Asset | Where it lives | Trust boundary |
| --- | --- | --- |
| User accounts and QR data | Supabase PostgreSQL + Auth | Protected by Supabase JWT + RLS + triggers |
| Admin capabilities | `profiles.role`, `profiles.status` | Verified in PostgreSQL for every request; UI gate is only UX |
| Scan analytics, subscriptions, payments, abuse reports, audit logs | PostgreSQL tables writable only by Edge Functions (service role) or triggers | Clients cannot write directly (RLS) |
| Stripe / Supabase service keys, rate-limit salt | Edge Function secrets only | Never in web/admin/mobile bundles or repository |
| Service-role operations | Deno Edge Functions | Validate inputs, derive identity from verified JWT or signed events |
| Short links and redirect destinations | `r` Edge Function + `/r` resolver page | Public, unauthenticated inputs; validated at write and redirect time |
| Browser local data (local mode) | `localStorage` | Same-origin user/browser only; **not** a server security boundary |
| Mobile history/preferences | Device AsyncStorage | Local to device; no account or server sync |

The web app, admin console and mobile app are treated as **untrusted clients**. Anyone can modify JavaScript, call PostgREST/Edge Functions directly with the public anon key, or craft arbitrary JWTs signed only if they possess real credentials. Security decisions therefore live in PostgreSQL, RLS, triggers and Edge Functions, never in hidden UI.

## 3. Authentication and authorization

### Cloud mode (Supabase Auth)
- Email/password registration and sign-in via Supabase Auth; email verification and password reset e-mails use `NEXT_PUBLIC_SITE_URL` redirects (`/dashboard/`, `/reset-password/`). Optional Google/Apple buttons call `signInWithOAuth`; if the provider is not enabled in Supabase they return a clear "provider not configured" message.
- The browser client uses only the **anon** key and stores the user's session in the browser via supabase-js defaults.
- `handle_new_user` creates a profile with role `user` and a Free subscription; sign-ups fail when `platform_settings.signups_enabled = false`.
- `protect_profile_fields` prevents users from changing their own `role`, `status`, `email`, or `id`. Regular admins cannot touch super-admin rows' role/status/email, and only a `super_admin` can grant or revoke admin roles. Profile rows are otherwise self-service (name, avatar, locale).
- Suspended accounts: the web client reads the profile on sign-in and session load, and signs the user out if `status = 'suspended'`. This is a UX block, not a hard API revocation: ownership RLS policies are keyed only on `user_id = auth.uid()`. For hard lockout, also ban the user in Supabase Auth or strengthen policies (see [DATABASE.md](DATABASE.md#6-operational-notes)).

### Admin console
- No admin sign-up exists. A signed-in user's own `profiles` row is re-read from the database; console data renders only when `role ∈ {admin, super_admin}` and `status = 'active'`. All other states (`signedOut`, `forbidden`, `suspended`, `unconfigured`, errors) render explanatory screens and do not query admin data.
- Every admin read/write goes through the anon client + RLS. Admin-only RPCs (`log_admin_action`) call `public.is_admin()` inside PostgreSQL; a forged client flag or local state change cannot bypass RLS.
- Role-changing via SQL by a non-super-admin still hits `protect_profile_fields` only when `auth.uid()` is present; direct SQL editor/service-role access is trusted operator access by design.
- Suspending an admin immediately revokes RLS-based admin access because `is_admin()` requires `status = 'active'`.

### Local mode
- When Supabase env vars are absent/invalid, the web app stores accounts/data in `localStorage`. Passwords are hashed with PBKDF2-SHA256 (120,000 iterations) and a per-account random salt; plaintext passwords are never stored. Local mode is Free-plan only, and dynamic QR codes, cloud analytics, abuse reports and payments are disabled with explicit messages.
- Local mode is **not** a security boundary: anyone with access to the browser profile/device or XSS on the origin can read or modify `localStorage`. It is intended for preview/demo/offline single-browser use, not for sensitive production data. Admin console access is never simulated in local mode.

## 4. Data protection (RLS, triggers, grants)

- RLS is enabled on all 11 tables. `anon` can only read `plan_configs`; no client role can insert/update/delete subscriptions, payments, qr_scans, abuse_reports, audit_logs or rate_limit_events (see the matrix in [DATABASE.md](DATABASE.md#4-row-level-security-and-grants)).
- `qr_codes`, `folders` and `profiles` ownership checks use `auth.uid()` at the database. Admin cross-user access requires `is_admin()`.
- Triggers enforce business rules server-side: quotas (`quota_exceeded`, `folder_limit`), immutable `mode`/`type`/`short_code`, valid dynamic destination prefix, plan-gated logo/frame features (`plan_feature_locked`), folder ownership, and disabled-state transitions. See [DATABASE.md](DATABASE.md#3-functions-triggers-and-invariants).
- Effective plan is computed from `subscriptions` rows with `status in ('active','trialing')` and an unexpired period; it cannot be set by the client.
- `check_rate_limit` is executable only by `service_role`; helper functions run as security definer with `set search_path = public` to prevent search-path hijacking.
- Service-role-only functions live in `supabase/functions` and are deployed with the Supabase service key from the platform secret store.

## 5. Redirect and URL safety

Dynamic QR destinations are untrusted user input that could be abused for phishing, open redirects, SSRF-style probing, or script execution.

- **Allowed schemes:** only `http:` and `https:`. `javascript:`, `data:`, `file:`, `vbscript:`, `mailto:`, `tel:` and relative URLs are rejected as redirect targets. Embedded credentials (`user:pass@host`) are rejected.
- **Blocked hosts:** `localhost`, `localhost.localdomain`, `metadata`, `metadata.google.internal`, `instance-data`, `169.254.169.254`, suffixes `.localhost`, `.local`, `.internal`, `.home.arpa`, `.onion`, plus private/loopback/link-local/CGNAT/multicast IPv4 ranges and private/link-local IPv4-mapped IPv6 (e.g. `::1`, `fc00::/7`, `fe80::/10`, `::ffff:127.0.0.1`). URL length is capped at 2,048 characters; control characters are rejected.
- **Defence in depth:** the generator UI validates destinations (`validateDynamicDestination`); the database trigger requires `payload ~* '^https?://'`; the `r` Edge Function re-runs `evaluateRedirect` → `sanitizeRedirectTarget` on every request and **again immediately before issuing the 302**, because a stored value could have been written by an older client, an admin/SQL operation, or a compromised dependency. The static `/r` resolver page also re-validates the JSON destination with `validateRedirectTarget` before offering it to the user.
- **No automatic opening:** web scanner results, resolver pages, mobile scan/history screens, and history items require an explicit user action/confirmation before opening an external URL. Web links opened from the scanner use `window.open(url, '_blank', 'noopener,noreferrer')`; external server-rendered pages escape code/title/body with `escapeHtml` and send `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `noindex`.
- **Short codes:** generated with `crypto.getRandomValues` using rejection sampling over a 62-character alphabet (`generateShortCode`, default length 8, allowed 6–16), giving an unpredictable identifier. The database enforces uniqueness. Edge function code lookup is exact and syntax-checked before use.
- **Non-existent codes:** `report-abuse` always returns `{ ok: true }` for an accepted report so attackers cannot enumerate valid short codes via the reporting endpoint.
- **Open redirects in the app:** post-login `?next=` values pass through `safeNextPath`, which only permits same-site relative paths and rejects protocol-relative or scheme-containing values.

Redirect responses and pages are controlled to prevent stored XSS; SVG generation escapes label/CTA text (`escapeXml`), validates hex colors (`isHexColor`/`normalizeDesign`), and only embeds raster logos matching `^data:image/(png|jpeg|webp);base64,...`.

## 6. Abuse, rate limiting and moderation

- **Short-link flooding / scraping:** `r` checks `platform_settings.scan_rate_limit_per_minute` (default 120/min, admin-editable 10–10000) using the `check_rate_limit` RPC with a bucket of `sha256(ip : RATE_LIMIT_SALT : UTC date)`. The raw IP is never stored. Rate-limited responses are `429` with `Retry-After: 60`. If the rate-limit RPC errors, `r` fails open so redirects remain available — a deliberate availability trade-off.
- **Maintenance mode:** `platform_settings.maintenance_mode = true` makes `r` return `503` with `Retry-After: 120` and makes `create-checkout` refuse (`payments_disabled`).
- **Abuse reports:** public `report-abuse` accepts `phishing | malware | spam | illegal | copyright | other` plus up to 2,000 characters of details, rate-limited to 20 accepted attempts per hour per hashed IP. Reports are stored for admin review. When open reports for the same code reach `platform_settings.abuse_auto_block_threshold` (default 3, range 1–50), the function sets the code to `disabled`, which makes `r` serve `410`. An invalid/over-limit report is rejected; a valid report for an unknown code is stored with `qr_id = null`.
- **Admin moderation:** admins can suspend/reactivate users, disable/re-enable codes, and resolve/dismiss reports; actions require a reason in the UI and are recorded through `log_admin_action` plus table audit triggers. There is no unauthenticated admin API.

## 7. Payments security

- **Server-side gating only:** the web billing UI shows checkout only when `NEXT_PUBLIC_PAYMENTS_ENABLED=true` in the build, Supabase cloud mode is active, and its `create-checkout` call succeeds. `create-checkout` independently checks JWT authenticity, active profile, `platform_settings.payments_enabled`, maintenance mode, plan existence/price and `STRIPE_SECRET_KEY`. A user toggling client flags cannot create a checkout when the server flags are off.
- **No client-side activation:** nothing in the web/admin/mobile code writes `plan_id`, subscription status, or a paid plan. `create-checkout` returns only a Stripe URL. The client never receives Stripe secret keys.
- **Webhook is authoritative and fails closed:** `stripe-webhook` returns `503 webhook_not_configured` unless `STRIPE_WEBHOOK_SECRET` is set. It verifies the raw body HMAC-SHA256 (constant-time comparison, ±300 s timestamp tolerance, multiple `v1` signatures for secret rotation) **before** parsing JSON, and rejects invalid signatures with `400`. Only verified signed events mutate subscriptions/payments.
- **Plan integrity:** `customer.subscription.*` events must resolve an existing profile and a `pro`/`business` plan from trusted metadata or an existing paid row; events without them are ignored rather than inventing a paid plan. `checkout.session.completed` never upgrades a plan by itself. Statuses map unknown/paused/unpaid Stripe statuses to `canceled` (no paid access).
- **Idempotency and replay resistance:** payments upsert on unique `provider_payment_id = 'invoice:<invoice id>'`; a failed-payment event uses `ignoreDuplicates: true` so it cannot overwrite an existing successful payment; subscription rows upsert on unique `user_id`; canceled events only set `canceled`. Timestamp tolerance rejects stale signed requests. If processing throws, `500` lets Stripe retry.
- **Cancellation:** `cancel-subscription` requires the caller's JWT, only acts on the caller's own subscription (`user_id = auth.uid()` from token verification), only for Stripe-managed active/trialing paid subscriptions, and sets `cancel_at_period_end = true` both at Stripe and locally. It never immediately upgrades or refunds.
- **Secrets hygiene:** `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` exist only as Edge Function secrets. `.env.example` contains placeholders only; `.gitignore` excludes `.env*` except `.env.example`, and key/secret files.

## 8. Input validation, uploads and output encoding

- **Validation:** shared Zod schemas (`@qrmaster/validation`) validate auth fields, all 14 QR content shapes, design fields, dynamic QR create/update, folders, abuse reports, plan edits, user suspension and platform settings. UI forms validate before calling the server, and database constraints/triggers re-check critical invariants. Edge Functions validate their own JSON bodies and do not rely on client validation.
- **Logo uploads:** the web design panel accepts only `image/png,image/jpeg,image/webp`, reads files up to 1 MB client-side and converts them to data URLs; the validation schema limits the data URL to 1,500,000 characters and the renderer/validator only accept base64 raster data URLs. SVG logos are not accepted. Logo presence is plan-gated in the database. Mobile does not upload logos.
- **File limits / payloads:** dynamic destinations are limited to valid `http(s)` URLs (≤ 2,048 chars in URL validators), QR payloads to 8,192 characters in the database, QR names to 80 characters, labels/CTA to 60/40 characters, and report details to 2,000 characters.
- **Output encoding:** React escapes rendered text by default; the only `dangerouslySetInnerHTML` uses are the static inline theme/bootstrap script and QR SVG generated by `renderQrSvg` with escaped label text, validated colors and raster-only logos. The `r` HTML pages escape embedded values. No `eval`, `new Function`, `innerHTML` from user input, or unsanitized `srcdoc` exists.
- **Scanner safety:** decoded payloads are classified and URL results are validated with `validateUrl` before becoming `safeUrl`; unsafe URLs are displayed as unsafe and never offered as openable. Wi-Fi/vCard/geo parsing is pure string parsing. Only public `http(s)` links can become clickable targets.

## 9. Privacy

- Scan analytics store coarse User-Agent categories (device, browser, OS), optional country/region from CDN headers when present, referrer **hostname only**, and timestamp. They do not store IP addresses, full referrer URLs, cookies, or cross-site identifiers. No fingerprinting or "unique visitor" inference is done.
- IP addresses are used transiently in Edge Functions only to compute salted SHA-256 rate-limit buckets (`r` daily buckets; `report-abuse` buckets with `RATE_LIMIT_SALT`). If `RATE_LIMIT_SALT` is unset a hard-coded fallback salt is used — set a strong random secret in production.
- Abuse reports may contain a reporter's Supabase user id/e-mail when submitted with a valid bearer token (the public resolver form does not attach one, so those reports are anonymous apart from the optional details text). Admin-visible.
- Account deletion cascades the profile and owned data (QR codes, folders, scans, subscriptions, payments, reports) and logs an audit entry with actor id set to null; report details/audit metadata are retained as described in the migration.
- Plan metadata includes `data_retention_days`, but no scheduled purge job is implemented in this repository; configure retention separately if required.

## 10. Audit logging

- Table-level triggers log admin and service-role mutations on profiles, QR codes, subscriptions, payments, abuse reports, plan configs and platform settings; ordinary user self-service changes are intentionally excluded.
- `log_admin_action` adds semantic actions with operator reasons; the actor is always `auth.uid()` from the database session, never a client-supplied actor id.
- Webhook events, including ignored valid ones, write an audit entry with `result`.
- Audit rows are readable only by active admins via RLS. The audit trigger inserts run inside the same database transaction as the triggering statement; if an audit insert fails, the triggering statement fails as well. This is intentional for tamper-evidence, but it puts audit-table availability on the write path.

## 11. Known limitations and operational guidance

- **No live verification of the backend in this environment.** The SQL migrations have not been applied to a real Supabase project, Edge Functions have not been executed in Deno/Supabase, and Stripe webhook delivery has not been tested live. Pure logic is unit-tested, but production rollout must run the checklist in [DEPLOYMENT.md](DEPLOYMENT.md#5-release-rollback-and-verification) in a staging project first.
- **Public static hosting limitations.** GitHub Pages serves static files only and does not let this repository set custom security headers (CSP, HSTS, X-Frame-Options, Permissions-Policy). If you need them, put a CDN/reverse proxy in front of Pages or host the export elsewhere. The app avoids inline event handlers except the tiny theme bootstrap script and SVG previews.
- **Client-side plan checks are advisory; server triggers are authoritative.** Local mode has no server and is therefore not a paid/security boundary.
- **Rate limiting is best-effort.** `r` fails open on RPC errors; `report-abuse` continues when the rate-limit RPC returns an error object. Supabase Auth and PostgREST have their own platform limits, which should be reviewed in the Supabase dashboard. There is no CAPTCHA.
- **Suspended users with an existing access token** may still read their own rows via PostgREST until the token expires unless the auth user is banned or policies are extended (see §3).
- **Uploaded logos** are validated by pattern and size, not decoded/re-encoded server-side; only raster data URL MIME types are rendered, but browsers still decode the image data. Treat untrusted uploads according to your browser risk tolerance.
- **Dependency supply chain:** dependencies are locked by `pnpm-lock.yaml`; run `pnpm audit` / Dependabot/Renovate in your environment and review before upgrading. No audit result is claimed here.
- **Admin bootstrap is SQL-only** by design; protect service-role and SQL editor access in Supabase as the highest-privilege operator credential.
