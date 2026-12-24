-- 0047: owner-only, filtered deletion of audit_log rows.
-- * UPDATE stays impossible. DELETE is allowed ONLY inside audit_purge() (owner-checked).
-- * Every purge writes a permanent 'purge' row (who, when, filters, how many) that can never be purged.

create or replace function public.audit_log_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE'
     and current_setting('app.audit_purge', true) = '1'
     and old.action <> 'purge' then
    return old;
  end if;
  raise exception 'audit_log is append-only';
end $$;

drop trigger if exists audit_log_no_update on public.audit_log;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_guard();

create or replace function public.audit_purge_preview(
  p_from timestamptz, p_to timestamptz, p_entity text, p_action text)
returns bigint language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  select count(*) into n from public.audit_log
  where action <> 'purge'
    and (p_from is null or occurred_at >= p_from)
    and (p_to is null or occurred_at < p_to)
    and (coalesce(p_entity, '') = '' or entity = p_entity)
    and (coalesce(p_action, '') = '' or action = p_action);
  return n;
end $$;

create or replace function public.audit_purge(
  p_from timestamptz, p_to timestamptz, p_entity text, p_action text, p_confirm text)
returns bigint language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'confirmation text must be DELETE'; end if;
  if p_from is null and p_to is null and coalesce(p_entity, '') = '' and coalesce(p_action, '') = '' then
    raise exception 'choose at least one filter (date range, entity or action)';
  end if;
  perform set_config('app.audit_purge', '1', true);
  delete from public.audit_log
  where action <> 'purge'
    and (p_from is null or occurred_at >= p_from)
    and (p_to is null or occurred_at < p_to)
    and (coalesce(p_entity, '') = '' or entity = p_entity)
    and (coalesce(p_action, '') = '' or action = p_action);
  get diagnostics n = row_count;
  perform set_config('app.audit_purge', '0', true);
  insert into public.audit_log(actor_id, entity, entity_id, action, reason, after)
  values (auth.uid(), 'audit_log', null, 'purge', 'owner deleted audit rows',
          jsonb_build_object('deleted', n, 'from', p_from, 'to', p_to, 'entity', p_entity, 'action', p_action));
  return n;
end $$;

revoke all on function public.audit_purge_preview(timestamptz, timestamptz, text, text) from public, anon;
revoke all on function public.audit_purge(timestamptz, timestamptz, text, text, text) from public, anon;
grant execute on function public.audit_purge_preview(timestamptz, timestamptz, text, text) to authenticated;
grant execute on function public.audit_purge(timestamptz, timestamptz, text, text, text) to authenticated;
