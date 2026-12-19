-- Admin settings expansion: brand colors stored in platform_settings, a public
-- branding RPC for the static web app, and an audited admin RPC that lets an
-- administrator switch a user's (including their own) plan for testing.

alter table public.platform_settings
  add column if not exists brand_primary text not null default '#6366f1'
    check (brand_primary ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists brand_accent text not null default '#8b5cf6'
    check (brand_accent ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists brand_gradient_from text not null default '#6366f1'
    check (brand_gradient_from ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists brand_gradient_to text not null default '#d946ef'
    check (brand_gradient_to ~ '^#[0-9a-fA-F]{6}$');

-- Public, read-only branding for the unauthenticated web app. Exposes only the
-- color tokens, never operational settings such as moderation thresholds.
create or replace function public.get_public_branding()
returns table (
  brand_primary text,
  brand_accent text,
  brand_gradient_from text,
  brand_gradient_to text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(s.brand_primary, '#6366f1'),
    coalesce(s.brand_accent, '#8b5cf6'),
    coalesce(s.brand_gradient_from, '#6366f1'),
    coalesce(s.brand_gradient_to, '#d946ef')
  from public.platform_settings s
  where s.id = 1
  union all
  select '#6366f1', '#8b5cf6', '#6366f1', '#d946ef'
  where not exists (select 1 from public.platform_settings where id = 1);
$$;

revoke all on function public.get_public_branding() from public;
grant execute on function public.get_public_branding() to anon, authenticated, service_role;

-- Admin-only plan assignment (used by the admin console to test paid plans).
-- Subscriptions have no client update policy; this RPC is the audited path.
create or replace function public.admin_set_user_plan(
  p_user_id uuid,
  p_plan_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_plan_id not in ('free', 'pro', 'business') then
    raise exception 'invalid_plan' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  -- Only a super admin may change another super admin's plan.
  if exists (select 1 from public.profiles where id = p_user_id and role = 'super_admin')
    and not exists (select 1 from public.profiles where id = v_actor and role = 'super_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.subscriptions (
    user_id,
    plan_id,
    status,
    current_period_start,
    current_period_end,
    cancel_at_period_end,
    provider
  ) values (
    p_user_id,
    p_plan_id,
    'active',
    now(),
    null,
    false,
    'manual'
  )
  on conflict (user_id) do update
    set plan_id = excluded.plan_id,
        status = 'active',
        current_period_start = excluded.current_period_start,
        current_period_end = null,
        cancel_at_period_end = false,
        provider = 'manual',
        updated_at = now();

  perform public.log_admin_action(
    'admin.user.set_plan',
    'subscriptions',
    p_user_id::text,
    jsonb_build_object('plan_id', p_plan_id)
  );
end;
$$;

revoke all on function public.admin_set_user_plan(uuid, text) from public, anon;
grant execute on function public.admin_set_user_plan(uuid, text) to authenticated;

notify pgrst, 'reload schema';
