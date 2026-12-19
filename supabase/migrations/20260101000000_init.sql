-- QR Master — initial schema, functions, triggers, RLS and seed data.
-- Safe to run on a fresh Supabase project (PostgreSQL 15+).
-- Run with: supabase db push   (or paste into the SQL editor)

create extension if not exists pgcrypto;

-- ============================================================================
-- Tables
-- ============================================================================

create table if not exists public.plan_configs (
  plan_id text primary key check (plan_id in ('free', 'pro', 'business')),
  price_monthly_usd numeric(10, 2) not null default 0 check (price_monthly_usd >= 0),
  price_yearly_usd numeric(10, 2) not null default 0 check (price_yearly_usd >= 0),
  max_static_qr integer not null default 10 check (max_static_qr >= 0),
  max_dynamic_qr integer not null default 0 check (max_dynamic_qr >= 0),
  max_scans_per_month integer not null default 1000 check (max_scans_per_month >= 0),
  max_folders integer not null default 1 check (max_folders >= 0),
  custom_logo boolean not null default false,
  custom_frames boolean not null default false,
  pdf_export boolean not null default false,
  advanced_analytics boolean not null default false,
  team_members integer not null default 1 check (team_members >= 1),
  api_access boolean not null default false,
  data_retention_days integer not null default 30 check (data_retention_days >= 1),
  updated_at timestamptz not null default now()
);

insert into public.plan_configs (
  plan_id, price_monthly_usd, price_yearly_usd, max_static_qr, max_dynamic_qr,
  max_scans_per_month, max_folders, custom_logo, custom_frames, pdf_export,
  advanced_analytics, team_members, api_access, data_retention_days
) values
  ('free', 0, 0, 10, 3, 1000, 2, false, false, false, false, 1, false, 30),
  ('pro', 9, 90, 250, 100, 100000, 25, true, true, true, true, 1, true, 365),
  ('business', 29, 290, 5000, 2000, 1000000, 200, true, true, true, true, 10, true, 1095)
on conflict (plan_id) do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_active_at timestamptz
);

create index if not exists profiles_email_idx on public.profiles (lower(email));
create index if not exists profiles_role_idx on public.profiles (role);

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  maintenance_mode boolean not null default false,
  signups_enabled boolean not null default true,
  payments_enabled boolean not null default false,
  scan_rate_limit_per_minute integer not null default 120 check (scan_rate_limit_per_minute between 10 and 10000),
  abuse_auto_block_threshold integer not null default 3 check (abuse_auto_block_threshold between 1 and 50),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  plan_id text not null references public.plan_configs (plan_id),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text not null default 'manual' check (provider in ('manual', 'stripe')),
  provider_subscription_id text unique,
  provider_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_plan_idx on public.subscriptions (plan_id, status);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 50),
  color text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists folders_user_name_idx on public.folders (user_id, lower(name));

create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null check (type in (
    'url', 'text', 'wifi', 'vcard', 'phone', 'email', 'sms', 'whatsapp',
    'location', 'social', 'event', 'file', 'product', 'payment'
  )),
  mode text not null default 'static' check (mode in ('static', 'dynamic')),
  payload text not null check (char_length(payload) between 1 and 8192),
  content jsonb not null default '{}'::jsonb,
  design jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'paused', 'disabled')),
  short_code text,
  folder_id uuid references public.folders (id) on delete set null,
  favorite boolean not null default false,
  archived boolean not null default false,
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint qr_codes_mode_short_code_check check (
    (mode = 'dynamic' and short_code is not null and short_code ~ '^[A-Za-z0-9]{6,16}$')
    or (mode = 'static' and short_code is null)
  ),
  constraint qr_codes_schedule_check check (
    starts_at is null or expires_at is null or expires_at > starts_at
  )
);

create unique index if not exists qr_codes_short_code_idx on public.qr_codes (short_code) where short_code is not null;
create index if not exists qr_codes_user_created_idx on public.qr_codes (user_id, created_at desc);
create index if not exists qr_codes_user_archived_idx on public.qr_codes (user_id, archived);
create index if not exists qr_codes_folder_idx on public.qr_codes (folder_id);

create table if not exists public.qr_scans (
  id bigserial primary key,
  qr_id uuid not null references public.qr_codes (id) on delete cascade,
  scanned_at timestamptz not null default now(),
  device text not null default 'unknown' check (device in ('mobile', 'tablet', 'desktop', 'unknown')),
  browser text not null default 'unknown',
  os text not null default 'unknown',
  country text,
  region text,
  referrer text
);

create index if not exists qr_scans_qr_time_idx on public.qr_scans (qr_id, scanned_at desc);
create index if not exists qr_scans_time_idx on public.qr_scans (scanned_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  amount_usd numeric(10, 2) not null default 0 check (amount_usd >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  status text not null default 'pending' check (status in ('succeeded', 'pending', 'failed', 'refunded')),
  provider text not null default 'manual' check (provider in ('manual', 'stripe')),
  provider_payment_id text unique,
  description text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists payments_user_time_idx on public.payments (user_id, created_at desc);

create table if not exists public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  qr_id uuid references public.qr_codes (id) on delete set null,
  short_code text,
  reporter_id uuid references public.profiles (id) on delete set null,
  reporter_email text,
  reason text not null check (reason in ('phishing', 'malware', 'spam', 'illegal', 'copyright', 'other')),
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);

create index if not exists abuse_reports_status_idx on public.abuse_reports (status, created_at desc);
create index if not exists abuse_reports_short_code_idx on public.abuse_reports (short_code);
create index if not exists abuse_reports_qr_idx on public.abuse_reports (qr_id);

create table if not exists public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_time_idx on public.audit_logs (created_at desc);

-- Short-lived hashed buckets used by Edge Functions for rate limiting.
create table if not exists public.rate_limit_events (
  id bigserial primary key,
  bucket text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limit_bucket_time_idx on public.rate_limit_events (bucket, created_at desc);

-- ============================================================================
-- Helper functions
-- ============================================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'super_admin') and status = 'active'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and status = 'active'
  );
$$;

-- Effective plan for a user: an active/trialing subscription inside its paid
-- window, otherwise the free plan. Security definer so it can be used in
-- triggers and policies without exposing other users' billing rows.
create or replace function public.current_plan_id(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select s.plan_id
      from public.subscriptions s
      where s.user_id = p_user_id
        and s.status in ('active', 'trialing')
        and (s.current_period_end is null or s.current_period_end > now())
      order by (s.plan_id <> 'free') desc, s.current_period_end desc nulls last
      limit 1
    ),
    'free'
  );
$$;

-- ============================================================================
-- Auth trigger: create profile + free subscription for every new user
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  settings public.platform_settings%rowtype;
begin
  select * into settings from public.platform_settings where id = 1;
  if found and settings.signups_enabled = false then
    raise exception 'signups_disabled' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, email, full_name, locale)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', left(coalesce(new.email, ''), 80)),
    case when new.raw_user_meta_data ->> 'locale' = 'ar' then 'ar' else 'en' end
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan_id, status, provider)
  values (new.id, 'free', 'active', 'manual')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Profile protection: users may edit name/avatar/locale, never role/status
-- ============================================================================

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service-role / SQL editor context has no auth.uid() and full access.
  if auth.uid() is null then
    return new;
  end if;

  if not public.is_admin() then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'forbidden_profile_update' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Admins cannot demote, suspend or delete a super admin.
  if old.role = 'super_admin' and not public.is_super_admin() then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.email is distinct from old.email then
      raise exception 'forbidden_profile_update' using errcode = '42501';
    end if;
  end if;

  -- Only a super admin may grant or revoke the admin / super_admin roles.
  if not public.is_super_admin() and new.role is distinct from old.role then
    raise exception 'forbidden_role_change' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- Folder limit trigger
-- ============================================================================

create or replace function public.enforce_folder_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  effective_plan text;
  folder_limit integer;
  used integer;
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    return new;
  end if;

  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  effective_plan := public.current_plan_id(new.user_id);
  select max_folders into folder_limit from public.plan_configs where plan_id = effective_plan;

  select count(*) into used from public.folders where user_id = new.user_id;
  if used >= coalesce(folder_limit, 0) then
    raise exception 'folder_limit' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists folders_enforce_limits on public.folders;
create trigger folders_enforce_limits
  before insert or update on public.folders
  for each row execute function public.enforce_folder_limits();

-- ============================================================================
-- QR code limits, short-code immutability and plan-gated design features
-- ============================================================================

create or replace function public.enforce_qr_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  effective_plan text;
  plan_row public.plan_configs%rowtype;
  used integer;
  limit_value integer;
  logo_present boolean;
  frame_value text;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and new.user_id is distinct from auth.uid() then
      raise exception 'forbidden' using errcode = '42501';
    end if;

    if new.mode = 'dynamic' and (new.short_code is null or new.short_code !~ '^[A-Za-z0-9]{6,16}$') then
      raise exception 'invalid_short_code' using errcode = '22023';
    end if;
    if new.mode = 'dynamic' and new.payload !~* '^https?://' then
      raise exception 'unsafe_destination' using errcode = '22023';
    end if;
    if new.mode = 'static' and new.short_code is not null then
      raise exception 'invalid_short_code' using errcode = '22023';
    end if;
  else
    if auth.uid() is not null and new.user_id is distinct from old.user_id then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if new.mode is distinct from old.mode then
      raise exception 'mode_immutable' using errcode = '22023';
    end if;
    if new.type is distinct from old.type then
      raise exception 'type_immutable' using errcode = '22023';
    end if;
    if new.short_code is distinct from old.short_code then
      raise exception 'short_code_immutable' using errcode = '22023';
    end if;
    -- Only admins / service role can disable a code or re-enable a disabled one.
    if auth.uid() is not null and not public.is_admin() then
      if old.status = 'disabled' and new.status is distinct from 'disabled' then
        raise exception 'code_disabled_by_admin' using errcode = '42501';
      end if;
      if new.status = 'disabled' and old.status is distinct from 'disabled' then
        raise exception 'forbidden' using errcode = '42501';
      end if;
    end if;
  end if;

  effective_plan := public.current_plan_id(new.user_id);
  select * into plan_row from public.plan_configs where plan_id = effective_plan;
  if not found then
    raise exception 'plan_not_configured' using errcode = 'P0001';
  end if;

  -- Quota checks on insert and on un-archive.
  if tg_op = 'INSERT' or (old.archived = true and new.archived = false) then
    if new.archived = false then
      if new.mode = 'static' then
        limit_value := plan_row.max_static_qr;
      else
        limit_value := plan_row.max_dynamic_qr;
      end if;

      select count(*) into used
      from public.qr_codes
      where user_id = new.user_id
        and mode = new.mode
        and archived = false
        and (tg_op = 'INSERT' or id <> new.id);

      if used >= limit_value then
        raise exception 'quota_exceeded' using errcode = 'P0001';
      end if;
    end if;
  end if;

  -- Plan-gated design features are enforced server-side.
  logo_present := coalesce(nullif(new.design ->> 'logoDataUrl', ''), null) is not null;
  frame_value := coalesce(new.design ->> 'frame', 'none');

  if not plan_row.custom_logo and logo_present then
    raise exception 'plan_feature_locked' using errcode = '42501';
  end if;
  if not plan_row.custom_frames and frame_value <> 'none' then
    raise exception 'plan_feature_locked' using errcode = '42501';
  end if;

  if new.folder_id is not null then
    if not exists (
      select 1 from public.folders f where f.id = new.folder_id and f.user_id = new.user_id
    ) then
      raise exception 'invalid_folder' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists qr_codes_enforce_limits on public.qr_codes;
create trigger qr_codes_enforce_limits
  before insert or update on public.qr_codes
  for each row execute function public.enforce_qr_limits();

drop trigger if exists qr_codes_touch_updated_at on public.qr_codes;
create trigger qr_codes_touch_updated_at
  before update on public.qr_codes
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- Updated-at triggers
-- ============================================================================

drop trigger if exists subscriptions_touch_updated_at on public.subscriptions;
create trigger subscriptions_touch_updated_at
  before update on public.subscriptions
  for each row execute function public.touch_updated_at();

drop trigger if exists plan_configs_touch_updated_at on public.plan_configs;
create trigger plan_configs_touch_updated_at
  before update on public.plan_configs
  for each row execute function public.touch_updated_at();

drop trigger if exists platform_settings_touch_updated_at on public.platform_settings;
create trigger platform_settings_touch_updated_at
  before update on public.platform_settings
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- Audit logging for admin and service-role mutations
-- ============================================================================

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  row_data jsonb;
  target text;
  summary jsonb := '{}'::jsonb;
  table_name text := tg_table_name;
begin
  -- Log admin actions and backend (service-role) mutations only; ordinary user
  -- activity is intentionally not written to the admin audit trail.
  if auth.uid() is not null and not public.is_admin() then
    return null;
  end if;

  actor := (select id from public.profiles where id = auth.uid());
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target := coalesce(row_data ->> 'id', row_data ->> 'plan_id', row_data ->> 'short_code');

  if table_name = 'qr_codes' then
    summary := jsonb_build_object('status', row_data ->> 'status', 'name', row_data ->> 'name', 'mode', row_data ->> 'mode');
  elsif table_name = 'profiles' then
    summary := jsonb_build_object('role', row_data ->> 'role', 'status', row_data ->> 'status', 'email', row_data ->> 'email');
  elsif table_name = 'subscriptions' then
    summary := jsonb_build_object('plan_id', row_data ->> 'plan_id', 'status', row_data ->> 'status', 'provider', row_data ->> 'provider');
  elsif table_name = 'payments' then
    summary := jsonb_build_object('amount_usd', row_data ->> 'amount_usd', 'status', row_data ->> 'status', 'provider', row_data ->> 'provider');
  elsif table_name = 'abuse_reports' then
    summary := jsonb_build_object('status', row_data ->> 'status', 'reason', row_data ->> 'reason', 'short_code', row_data ->> 'short_code');
  elsif table_name = 'plan_configs' then
    summary := jsonb_build_object(
      'price_monthly_usd', row_data ->> 'price_monthly_usd',
      'max_static_qr', row_data ->> 'max_static_qr',
      'max_dynamic_qr', row_data ->> 'max_dynamic_qr'
    );
  elsif table_name = 'platform_settings' then
    summary := jsonb_build_object(
      'maintenance_mode', row_data ->> 'maintenance_mode',
      'signups_enabled', row_data ->> 'signups_enabled',
      'scan_rate_limit_per_minute', row_data ->> 'scan_rate_limit_per_minute'
    );
  end if;

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (actor, table_name || '.' || lower(tg_op), table_name, target, summary);

  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'qr_codes', 'subscriptions', 'payments', 'abuse_reports', 'plan_configs', 'platform_settings'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
      t || '_audit', t
    );
  end loop;
end;
$$;

-- ============================================================================
-- Rate limiting RPC (service role only)
-- ============================================================================

create or replace function public.check_rate_limit(
  p_bucket text,
  p_limit integer default 120,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  delete from public.rate_limit_events
  where bucket = p_bucket
    and created_at < now() - make_interval(secs => p_window_seconds);

  select count(*) into used
  from public.rate_limit_events
  where bucket = p_bucket
    and created_at >= now() - make_interval(secs => p_window_seconds);

  if used >= p_limit then
    return false;
  end if;

  insert into public.rate_limit_events (bucket) values (p_bucket);

  -- Opportunistic cleanup of stale buckets.
  if random() < 0.01 then
    delete from public.rate_limit_events where created_at < now() - interval '1 day';
  end if;

  return true;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- ============================================================================
-- Row Level Security
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.plan_configs enable row level security;
alter table public.platform_settings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.folders enable row level security;
alter table public.qr_codes enable row level security;
alter table public.qr_scans enable row level security;
alter table public.payments enable row level security;
alter table public.abuse_reports enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limit_events enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- plan_configs (pricing is public, writes are admin-only)
drop policy if exists plan_configs_select on public.plan_configs;
create policy plan_configs_select on public.plan_configs
  for select to anon, authenticated
  using (true);

drop policy if exists plan_configs_update_admin on public.plan_configs;
create policy plan_configs_update_admin on public.plan_configs
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- platform_settings (admin-only)
drop policy if exists platform_settings_admin on public.platform_settings;
create policy platform_settings_admin on public.platform_settings
  for select to authenticated
  using (public.is_admin());

drop policy if exists platform_settings_update_admin on public.platform_settings;
create policy platform_settings_update_admin on public.platform_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- subscriptions (read-only for owner and admins)
drop policy if exists subscriptions_select on public.subscriptions;
create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- payments (read-only for owner and admins)
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- folders
drop policy if exists folders_select on public.folders;
create policy folders_select on public.folders
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists folders_insert_own on public.folders;
create policy folders_insert_own on public.folders
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists folders_update_own on public.folders;
create policy folders_update_own on public.folders
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists folders_delete_own on public.folders;
create policy folders_delete_own on public.folders
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- qr_codes
drop policy if exists qr_codes_select on public.qr_codes;
create policy qr_codes_select on public.qr_codes
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists qr_codes_insert_own on public.qr_codes;
create policy qr_codes_insert_own on public.qr_codes
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists qr_codes_update on public.qr_codes;
create policy qr_codes_update on public.qr_codes
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists qr_codes_delete on public.qr_codes;
create policy qr_codes_delete on public.qr_codes
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- qr_scans (owner of the code or admin; writes only through the redirect Edge Function)
drop policy if exists qr_scans_select on public.qr_scans;
create policy qr_scans_select on public.qr_scans
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.qr_codes c
      where c.id = qr_scans.qr_id and c.user_id = auth.uid()
    )
  );

-- abuse_reports (admins only; the public report form uses an Edge Function)
drop policy if exists abuse_reports_select_admin on public.abuse_reports;
create policy abuse_reports_select_admin on public.abuse_reports
  for select to authenticated
  using (public.is_admin());

drop policy if exists abuse_reports_update_admin on public.abuse_reports;
create policy abuse_reports_update_admin on public.abuse_reports
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- audit_logs (admins only; written by triggers)
drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using (public.is_admin());

-- rate_limit_events: no policies. Only the service role (which bypasses RLS)
-- reaches it through the check_rate_limit RPC.

-- ============================================================================
-- Privileges
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant select on public.plan_configs to anon, authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.folders,
  public.qr_codes,
  public.subscriptions,
  public.payments,
  public.qr_scans,
  public.abuse_reports,
  public.audit_logs,
  public.platform_settings,
  public.plan_configs
to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.current_plan_id(uuid) to authenticated, service_role;

-- Ask PostgREST to reload its schema cache.
notify pgrst, 'reload schema';
