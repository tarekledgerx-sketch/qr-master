# Database

QR Master uses Supabase PostgreSQL (15+) with Row Level Security on every table. The schema, helper functions, triggers, RLS policies, RPCs and seed rows live in:

1. `supabase/migrations/20260101000000_init.sql` — tables, indexes, helpers, triggers, RLS, grants, rate-limit RPC, default plans/settings.
2. `supabase/migrations/20260101000001_admin_rpc.sql` — `public.log_admin_action(...)` for explicit reason-carrying admin audit entries.

Apply with `supabase db push` after `supabase link --project-ref <ref>` (or paste both files into the SQL editor). The migrations are written to be safe on a fresh project via `if not exists` / `create or replace` / `drop ... if exists`. They depend on the `pgcrypto` extension (created by the first migration).

## 1. Relationship overview

```
auth.users (Supabase managed)
   │ 1:1 on delete cascade (via trigger + FK)
   ▼
public.profiles ──1:1── public.subscriptions ──1:N── public.payments
   │ 1:N                     (user_id)                  (subscription_id set null)
   ├── public.folders ──1:N── public.qr_codes ──1:N── public.qr_scans (cascade)
   │                              │ 1:N
   │                              └── public.abuse_reports (qr_id set null)
   ├── public.payments
   ├── public.abuse_reports (reporter/resolver ids set null)
   └── public.audit_logs (actor/resolver ids set null)

public.plan_configs      — global pricing/limits per plan id
public.platform_settings — single row (id = 1) of runtime switches
public.rate_limit_events — hashed buckets, service-role only
```

`profiles` cascades from `auth.users`; deleting a profile cascades to its subscriptions, folders, QR codes, payments and abuse reports; deleting a folder sets `qr_codes.folder_id` to null; deleting a QR code cascades to its scans and nulls `abuse_reports.qr_id`; deleting a subscription nulls `payments.subscription_id`. Audit rows survive actor deletion with `actor_id = null`.

## 2. Tables

### `public.plan_configs`
Global plan catalog (pricing and limits), keyed by `plan_id`.

| Column | Type / constraint | Seed (free / pro / business) |
| --- | --- | --- |
| `plan_id` | text PK, in `free, pro, business` | — |
| `price_monthly_usd` | numeric(10,2) ≥ 0 | 0 / 9 / 29 |
| `price_yearly_usd` | numeric(10,2) ≥ 0 | 0 / 90 / 290 |
| `max_static_qr` | int ≥ 0 | 10 / 250 / 5000 |
| `max_dynamic_qr` | int ≥ 0 | 3 / 100 / 2000 |
| `max_scans_per_month` | int ≥ 0 | 1000 / 100000 / 1000000 |
| `max_folders` | int ≥ 0 | 2 / 25 / 200 |
| `custom_logo`, `custom_frames`, `pdf_export`, `advanced_analytics`, `api_access` | boolean | false on Free; true on Pro/Business |
| `team_members` | int ≥ 1 | 1 / 1 / 10 |
| `data_retention_days` | int ≥ 1 | 30 / 365 / 1095 |
| `updated_at` | timestamptz | `now()` |

The admin **Plans** page edits `price_monthly_usd`, `max_static_qr`, `max_dynamic_qr` (validated by `planUpdateSchema`; yearly price is stored as 10× monthly). Other flags/limits are schema-managed. `data_retention_days` and `max_scans_per_month` are stored plan metadata; no automated retention/purge or monthly scan-cutoff job is implemented in these migrations.

### `public.profiles`
One row per auth user, created by the `on_auth_user_created` trigger.

| Column | Notes |
| --- | --- |
| `id` | uuid PK → `auth.users(id)` on delete cascade |
| `email` | text, not null |
| `full_name` | text, default `''` |
| `avatar_url` | text nullable |
| `role` | text, default `'user'`, check in `user, admin, super_admin` |
| `status` | text, default `'active'`, check in `active, suspended` |
| `locale` | text, default `'en'`, check in `en, ar` |
| `created_at`, `updated_at` | timestamptz |
| `last_active_at` | timestamptz nullable |

Indexes on `lower(email)` and `role`.

### `public.platform_settings`
Single row (`id = 1`), seeded with defaults.

| Column | Default / check |
| --- | --- |
| `id` | integer PK, `check (id = 1)` |
| `maintenance_mode` | boolean, default false — `r` returns 503 and checkout is refused while true |
| `signups_enabled` | boolean, default true — `handle_new_user` raises `signups_disabled` when false |
| `payments_enabled` | boolean, default false — `create-checkout` refuses unless true |
| `scan_rate_limit_per_minute` | integer, default 120, check 10–10000 |
| `abuse_auto_block_threshold` | integer, default 3, check 1–50 — `report-abuse` disables a code when open reports reach this count |
| `updated_at`, `updated_by` | timestamptz / uuid → profiles set null |

The admin console can edit `maintenance_mode`, `signups_enabled` and `scan_rate_limit_per_minute`; `payments_enabled` and `abuse_auto_block_threshold` are displayed read-only and changed via SQL.

### `public.subscriptions`
One row per user (`user_id` unique), created as Free at signup.

| Column | Notes |
| --- | --- |
| `id` | uuid PK default `gen_random_uuid()` |
| `user_id` | uuid unique → profiles on delete cascade |
| `plan_id` | text → `plan_configs(plan_id)` |
| `status` | check in `active, trialing, past_due, canceled, incomplete` |
| `current_period_start` | timestamptz default `now()` |
| `current_period_end` | timestamptz nullable |
| `cancel_at_period_end` | boolean default false |
| `provider` | check in `manual, stripe` |
| `provider_subscription_id` | text unique nullable (Stripe subscription id) |
| `provider_customer_id` | text nullable (Stripe customer id) |
| `created_at`, `updated_at` | timestamptz |

Effective plans are derived, never stored redundantly: `public.current_plan_id(user_id)` returns the `plan_id` of an `active` or `trialing` subscription whose `current_period_end` is null or in the future (preferring non-free), otherwise `'free'`. Only `stripe-webhook` (service role) changes paid subscription rows.

### `public.folders`
| Column | Notes |
| --- | --- |
| `id` | uuid PK |
| `user_id` | uuid → profiles cascade |
| `name` | text, length 1–50 |
| `color` | text, default `#6366f1`, check `^#[0-9a-fA-F]{6}$` |
| `created_at` | timestamptz |

Unique index on `(user_id, lower(name))`.

### `public.qr_codes`
| Column | Notes |
| --- | --- |
| `id` | uuid PK |
| `user_id` | uuid → profiles cascade |
| `name` | text, length 1–80 |
| `type` | text check in the 14 content types |
| `mode` | text, default `'static'`, check `static, dynamic` |
| `payload` | text, length 1–8192 (the encoded QR content / dynamic destination URL) |
| `content` | jsonb default `{}` (structured input snapshot) |
| `design` | jsonb default `{}` (colors, styles, logo, frame, label/CTA text, size, ECC) |
| `status` | text, default `'active'`, check `active, paused, disabled` |
| `short_code` | text nullable; unique partial index where not null |
| `folder_id` | uuid → folders on delete set null |
| `favorite`, `archived` | boolean default false |
| `starts_at`, `expires_at` | timestamptz nullable; `expires_at > starts_at` when both set |
| `created_at`, `updated_at` | timestamptz |

Composite check `qr_codes_mode_short_code_check`: dynamic rows must have `short_code ~ '^[A-Za-z0-9]{6,16}$'`; static rows must have `short_code is null`. Indexes: unique short code (partial), `(user_id, created_at desc)`, `(user_id, archived)`, `(folder_id)`.

### `public.qr_scans`
Inserted only by the `r` Edge Function (service role). No client insert policy exists.

| Column | Notes |
| --- | --- |
| `id` | bigserial PK |
| `qr_id` | uuid → qr_codes on delete cascade |
| `scanned_at` | timestamptz default `now()` |
| `device` | check in `mobile, tablet, desktop, unknown` |
| `browser`, `os` | coarse text labels, default `unknown` |
| `country`, `region` | approximate text or null (from CDN headers when present) |
| `referrer` | referrer host or null |

Indexes on `(qr_id, scanned_at desc)` and `(scanned_at desc)`. No IP address, user id, cookie or precise location is stored with a scan.

### `public.payments`
Inserted/updated only by `stripe-webhook` (service role; no client write policy).

| Column | Notes |
| --- | --- |
| `id` | uuid PK |
| `user_id` | uuid → profiles cascade |
| `subscription_id` | uuid → subscriptions on delete set null |
| `amount_usd` | numeric(10,2) ≥ 0 |
| `currency` | text length 3 (e.g. USD) |
| `status` | check in `succeeded, pending, failed, refunded` |
| `provider` | check in `manual, stripe` |
| `provider_payment_id` | text unique nullable — webhook uses `invoice:<stripe_invoice_id>` for idempotency |
| `description` | text default `''` |
| `created_at` | timestamptz |

### `public.abuse_reports`
Inserted by the `report-abuse` Edge Function; read/updated by admins.

| Column | Notes |
| --- | --- |
| `id` | uuid PK |
| `qr_id` | uuid nullable → qr_codes on delete set null |
| `short_code` | text nullable |
| `reporter_id` | uuid nullable → profiles set null |
| `reporter_email` | text nullable |
| `reason` | check in `phishing, malware, spam, illegal, copyright, other` |
| `details` | text, length ≤ 2000 |
| `status` | check in `open, reviewing, resolved, dismissed`, default `open` |
| `created_at`, `resolved_at` | timestamptz |
| `resolved_by` | uuid nullable → profiles set null |

### `public.audit_logs`
Written by triggers and `log_admin_action`. Readable only by active admins.

| Column | Notes |
| --- | --- |
| `id` | bigserial PK |
| `actor_id` | uuid nullable → profiles set null (null for service-role/system actions) |
| `action` | text (e.g. `qr_codes.update`, `profiles.suspend`, `stripe.invoice.paid`) |
| `target_type` | text |
| `target_id` | text nullable |
| `metadata` | jsonb default `{}` |
| `created_at` | timestamptz default `now()` |

### `public.rate_limit_events`
Service-role-only hashed rate-limit buckets: `id bigserial`, `bucket text`, `created_at timestamptz`. RLS is enabled with no policies; RPC `check_rate_limit` is executable only by `service_role`.

## 3. Functions, triggers and invariants

### Auth and profile creation
- **`handle_new_user()`** (trigger `on_auth_user_created` after insert on `auth.users`): rejects if `platform_settings.signups_enabled = false`; inserts a `profiles` row (email, `full_name` from metadata or email prefix, locale `ar` if metadata locale is `ar`); inserts a Free `subscriptions` row (`provider = manual`). Both inserts are `on conflict do nothing`.
- **`protect_profile_fields()`** (before update on `profiles`):
  - If `auth.uid() is null` (SQL editor, service role), allow (bootstrap path).
  - Non-admins cannot change `role`, `status`, `email`, or `id` → `forbidden_profile_update` (42501).
  - Non-super-admins cannot modify `role`, `status` or `email` of an existing `super_admin`.
  - Only a `super_admin` can change any `role` (`forbidden_role_change`). This means regular admins can suspend/reactivate regular users but cannot grant/revoke admin roles.

### Plan-limit and immutability triggers
- **`enforce_folder_limits()`** (before insert/update on `folders`): prevents moving a folder to another user; on insert blocks if the owner's effective plan `max_folders` is reached or exceeded (`folder_limit` error). Updates (rename/color) are not blocked by quota.
- **`enforce_qr_limits()`** (before insert/update on `qr_codes`):
  - Insert: authenticated callers may only insert for themselves; dynamic rows require a valid short code and `payload ~* '^https?://'`; static rows must not have a short code.
  - Update: `user_id`, `mode`, `type` and `short_code` are immutable for authenticated callers (`short_code_immutable`, `mode_immutable`, `type_immutable`); non-admins cannot set `status = 'disabled'` or move away from `disabled`.
  - Quota check on insert or when un-archiving (`archived true → false`): counts the owner's non-archived codes of the same mode against `max_static_qr` / `max_dynamic_qr` from `plan_configs` for `public.current_plan_id(user_id)`, raising `quota_exceeded`.
  - Plan-gated design: if `design->>'logoDataUrl'` is non-empty and the plan lacks `custom_logo`, or `coalesce(design->>'frame','none') <> 'none'` and the plan lacks `custom_frames`, raises `plan_feature_locked` (42501).
  - `folder_id` must reference a folder owned by the same user (`invalid_folder`).
- **`touch_updated_at()`** updates `updated_at` on profiles, qr_codes, subscriptions, plan_configs and platform_settings.

These triggers run as `security definer` with `search_path = public`; they are the server-side source of truth. The UI repeats the same checks for immediate feedback, but a modified client cannot bypass them.

### Audit logging
- **`audit_row_change()`** is attached as an after insert/update/delete trigger (`<table>_audit`) on `profiles`, `qr_codes`, `subscriptions`, `payments`, `abuse_reports`, `plan_configs`, `platform_settings`.
  - Ordinary authenticated user activity is intentionally not logged (`auth.uid() not null and not is_admin()` returns early).
  - Admin actions and service-role actions (no `auth.uid()`) are logged with `action = '<table>.<insert|update|delete>'`, `actor_id = auth.uid()` (null for service role), target and a compact metadata summary.
- **`log_admin_action(p_action, p_target_type, p_target_id, p_metadata)`** (in the second migration): callable by authenticated users, requires `is_admin()` (raises `forbidden` otherwise), validates action/target lengths, and inserts an audit row with `actor_id = auth.uid()` and caller-provided metadata (e.g. suspension/disable reason). Admin UI actions call this RPC alongside the update.

### Helpers
- `is_admin()` *(stable, security definer)* — true when `auth.uid()` is an `admin` or `super_admin` with `status = 'active'`.
- `is_super_admin()` — same for `super_admin`.
- `current_plan_id(p_user_id uuid)` *(stable, security definer)* — effective plan as described above.

### Rate limiting RPC
`check_rate_limit(p_bucket text, p_limit integer default 120, p_window_seconds integer default 60) returns boolean` (security definer):

1. Deletes expired rows for the bucket (older than `now() - window`).
2. Counts rows in the window; returns `false` if `used >= p_limit`.
3. Otherwise inserts a row and returns `true`; with 1% probability deletes rows older than one day.

`execute` is revoked from `public, anon, authenticated` and granted only to `service_role`. Buckets are computed by Edge Functions as SHA-256 of `ip:salt:YYYY-MM-DD` (salt = `RATE_LIMIT_SALT` or a fallback), so raw IPs are not stored. Expiry is based on row age, not window-key changes; this is approximate but bounded.

## 4. Row Level Security and grants

RLS is enabled on all 11 tables. `anon` has no table privileges except `select` on `plan_configs`. `authenticated` receives table-level grants broadly, but RLS policies allow only the following:

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `profiles` | own row or admin | none via API (trigger only) | own row (`using`/`with check` own id; trigger restricts columns); admin can update any | none via API (account deletion via Edge Function) |
| `plan_configs` | `anon`, `authenticated` (all rows) | none | admins (`is_admin()`) | none |
| `platform_settings` | admins only | none | admins only | none |
| `subscriptions` | own rows or admins | none | none | none |
| `payments` | own rows or admins | none | none | none |
| `folders` | own rows or admins | own rows (`user_id = auth.uid()`) | own rows | own rows or admins |
| `qr_codes` | own rows or admins | own rows | own rows or admins | own rows or admins |
| `qr_scans` | owner of the referenced code, or admins | none | none | none |
| `abuse_reports` | admins | none | admins | none |
| `audit_logs` | admins | none | none | none |
| `rate_limit_events` | none (service role bypasses RLS) | none | none | none |

`service_role` has `all` on all public tables and bypasses RLS; it is used only inside Edge Functions. `anon` gets only `plan_configs` select. Sequence usage is granted for authenticated/service_role. The security-definer helper functions are executable by `authenticated` as needed by policies; `check_rate_limit` is service-role only.

Because admins are also `authenticated` users, their cross-user reads/writes depend on `is_admin()` returning true from their own active profile row. Suspending an admin immediately removes those privileges.

## 5. Bootstrapping the first admin

There is no way to self-assign an admin role through the API (RLS + trigger forbid it). After signing up normally, promote the account in the Supabase SQL editor (which runs with no `auth.uid()`):

```sql
update public.profiles
set role = 'super_admin'
where email = 'you@example.com';
```

Later role changes for other admins must also be done in SQL or by an existing `super_admin` directly (the admin console intentionally only suspends/reactivates and edits plans/settings/reports).

## 6. Operational notes

- **Schema reload:** both migrations end with `notify pgrst, 'reload schema'`.
- **Deleting an account:** `delete-account` logs `account.delete` then calls `auth.admin.deleteUser`, which cascades data via foreign keys. `audit_logs.actor_id` becomes null but the rows remain.
- **Suspending a user:** sets `profiles.status = 'suspended'`. The web app reads the profile on sign-in and on session load and immediately signs out suspended accounts; `create-checkout` also refuses them. Ownership RLS clauses are keyed only on `user_id = auth.uid()`, so a suspended user holding a still-valid access token could technically still call PostgREST for their own rows. For hard API-level lockout, also ban the user in Supabase Auth or extend the ownership policies with an active-profile check.
- **Changing plans:** edit `plan_configs` via admin Plans or SQL; limits apply to future inserts/un-archives immediately. Existing rows above a lowered limit remain but new ones are blocked.
- **Backups and PITR** are Supabase project settings, not managed by this repository.
