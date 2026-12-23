-- Custom-alias short links: a memorable word or phrase that redirects to a
-- destination URL. Aliases share the `r` Edge Function namespace with dynamic
-- QR codes, so an alias can never collide with an existing QR short code and
-- short codes cannot later be inserted equal to an existing alias.

create table if not exists public.short_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null,
  destination text not null,
  title text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint short_links_slug_length_check check (char_length(slug) between 2 and 40),
  constraint short_links_destination_length_check check (char_length(destination) between 1 and 2048),
  constraint short_links_title_length_check check (char_length(title) <= 80),
  constraint short_links_status_check check (status in ('active', 'disabled'))
);

create unique index if not exists short_links_slug_idx on public.short_links (slug);
create index if not exists short_links_user_created_idx on public.short_links (user_id, created_at desc);

alter table public.short_links enable row level security;

drop policy if exists short_links_select on public.short_links;
create policy short_links_select on public.short_links
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists short_links_insert_own on public.short_links;
create policy short_links_insert_own on public.short_links
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists short_links_update_own on public.short_links;
create policy short_links_update_own on public.short_links
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists short_links_delete_own on public.short_links;
create policy short_links_delete_own on public.short_links
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.short_links to authenticated;
grant all on public.short_links to service_role;

create or replace function public.enforce_short_link_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and new.user_id is distinct from auth.uid() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    if auth.uid() is not null and new.user_id is distinct from old.user_id then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if new.slug is distinct from old.slug then
      raise exception 'slug_immutable' using errcode = '22023';
    end if;
    if new.created_at is distinct from old.created_at then
      new.created_at := old.created_at;
    end if;
    -- Only admins / the service role may disable or re-enable a short link.
    if auth.uid() is not null and not public.is_admin() then
      if old.status = 'disabled' and new.status is distinct from 'disabled' then
        raise exception 'link_disabled_by_admin' using errcode = '42501';
      end if;
      if new.status = 'disabled' and old.status is distinct from 'disabled' then
        raise exception 'forbidden' using errcode = '42501';
      end if;
    end if;
  end if;

  new.title := btrim(coalesce(new.title, ''));
  new.destination := btrim(new.destination);

  if new.slug is distinct from lower(new.slug)
     or char_length(new.slug) < 2
     or char_length(new.slug) > 40
     or new.slug !~ '^[[:alnum:]][[:alnum:]-]*[[:alnum:]]$'
     or new.slug ~ '--' then
    raise exception 'invalid_link_slug' using errcode = '22023';
  end if;

  if new.destination !~* '^https?://'
     or new.destination ~ '[[:space:][:cntrl:]]'
     or char_length(new.destination) > 2048 then
    raise exception 'unsafe_destination' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.qr_codes q
      where q.short_code is not null and lower(q.short_code) = new.slug
    ) then
      raise exception 'slug_taken' using errcode = '23505';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists short_links_enforce_rules on public.short_links;
create trigger short_links_enforce_rules
  before insert or update on public.short_links
  for each row execute function public.enforce_short_link_rules();

drop trigger if exists short_links_touch_updated_at on public.short_links;
create trigger short_links_touch_updated_at
  before update on public.short_links
  for each row execute function public.touch_updated_at();

-- Keep the shared /r/<token> namespace unambiguous: a new dynamic QR code may
-- not take a short code that is already a custom short-link alias.
create or replace function public.enforce_qr_short_code_unique()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.mode = 'dynamic'
     and new.short_code is not null
     and exists (
       select 1 from public.short_links l
       where l.slug = lower(new.short_code)
     ) then
    raise exception 'short_code_taken' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists qr_codes_prevent_short_link_collision on public.qr_codes;
create trigger qr_codes_prevent_short_link_collision
  before insert or update of short_code on public.qr_codes
  for each row execute function public.enforce_qr_short_code_unique();

notify pgrst, 'reload schema';
