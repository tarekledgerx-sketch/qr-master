-- Explicit, reason-carrying audit entries for privileged admin console actions.
-- Table mutations are already captured by the `*_audit` triggers; this RPC adds
-- the semantic action name and operator-supplied metadata (e.g. suspend reason)
-- with the actor taken from the authenticated session, never from the client.

create or replace function public.log_admin_action(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_action is null or char_length(p_action) < 3 or char_length(p_action) > 100 then
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if p_target_type is null or char_length(p_target_type) < 2 or char_length(p_target_type) > 64 then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (
    auth.uid(),
    left(p_action, 100),
    left(p_target_type, 64),
    left(coalesce(p_target_id, ''), 200),
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant execute on function public.log_admin_action(text, text, text, jsonb) to authenticated;

-- Let administrators update any folder (e.g. moderation cleanup) is NOT needed;
-- folders already permit admins to delete. No additional policies are required.

notify pgrst, 'reload schema';
