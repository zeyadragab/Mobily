-- 0046: owner tools for database size, full backup export and restore.
-- All functions are owner-only (checked inside, SECURITY DEFINER) and never touch auth.users.

-- ---------- tables left out of a backup (secrets / throw-away) ----------
create or replace function public._backup_excluded()
returns text[] language sql immutable as $$
  select array['rate_limits','manager_pins','override_tokens','order_attempts']::text[]
$$;

-- ---------- tables the restore never writes (history stays as it is) ----------
create or replace function public._restore_skipped()
returns text[] language sql immutable as $$
  select array['audit_log','security_events']::text[]
$$;

-- ---------- 1) storage status ----------
create or replace function public.get_storage_status()
returns jsonb language plpgsql security definer set search_path = public, storage as $$
declare
  v_db bigint; v_obj bigint := 0; v_lim numeric; v_last numeric; v_tables jsonb;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  v_db := pg_database_size(current_database());
  begin
    select coalesce(sum((metadata->>'size')::bigint), 0) into v_obj from storage.objects;
  exception when others then v_obj := 0;
  end;
  select value into v_lim from public.app_settings where key = 'db_limit_mb';
  select value into v_last from public.app_settings where key = 'last_backup_at';
  select coalesce(jsonb_agg(t order by t.bytes desc), '[]'::jsonb) into v_tables from (
    select s.relname::text as name,
           pg_total_relation_size(s.relid) as bytes,
           s.n_live_tup::bigint as rows
    from pg_stat_user_tables s
    where s.schemaname = 'public'
    order by pg_total_relation_size(s.relid) desc
    limit 8
  ) t;
  return jsonb_build_object(
    'db_bytes', v_db,
    'files_bytes', v_obj,
    'limit_mb', coalesce(v_lim, 500),
    'limit_is_default', v_lim is null,
    'last_backup_epoch', v_last,
    'top_tables', v_tables
  );
end $$;

-- ---------- 2) backup export (read-only, paged by the app) ----------
create or replace function public.backup_manifest()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_tables jsonb := '[]'::jsonb; r record; n bigint; v_seq jsonb;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  for r in
    select c.relname::text as name from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relkind = 'r' and c.relname <> all (public._backup_excluded())
    order by c.relname
  loop
    execute format('select count(*) from public.%I', r.name) into n;
    v_tables := v_tables || jsonb_build_object('name', r.name, 'rows', n);
  end loop;
  select coalesce(jsonb_object_agg(sequencename, last_value), '{}'::jsonb) into v_seq
  from pg_sequences where schemaname = 'public';
  return jsonb_build_object('format', 'phonestore-backup', 'version', 1,
    'exported_at', now(), 'tables', v_tables, 'sequences', v_seq);
end $$;

create or replace function public.backup_chunk(p_table text, p_offset int, p_limit int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  if not exists (
    select 1 from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relkind = 'r' and c.relname = p_table
      and c.relname <> all (public._backup_excluded())
  ) then raise exception 'unknown table %', p_table; end if;
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select * from public.%I order by ctid offset %s limit %s) x',
    p_table, greatest(p_offset, 0), least(greatest(p_limit, 1), 2000)) into v;
  return v;
end $$;

create or replace function public.backup_mark_done()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  insert into public.app_settings(key, value) values ('last_backup_at', extract(epoch from now()))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- ---------- 3) restore (one transaction; refuses if live business data exists) ----------
create or replace function public.restore_backup(p jsonb, p_confirm text)
returns jsonb language plpgsql security definer set search_path = public
set statement_timeout = '300s' as $$
declare
  v_pending text[] := '{}'; v_all text[]; t text; cols text; n bigint; pass int := 0;
  v_done jsonb := '{}'::jsonb; k text; v text; q text; v_before bigint;
begin
  if not public.has_role('owner') then raise exception 'owner only' using errcode = '42501'; end if;
  if p_confirm is distinct from 'RESTORE' then raise exception 'confirmation text must be RESTORE'; end if;
  if coalesce(p->>'format', '') <> 'phonestore-backup' or coalesce((p->>'version')::int, 0) <> 1 then
    raise exception 'not a Phone Store backup file (format/version mismatch)';
  end if;
  if (select count(*) from public.sales_invoices) + (select count(*) from public.repair_orders)
   + (select count(*) from public.products) + (select count(*) from public.customers)
   + (select count(*) from public.cash_sessions) + (select count(*) from public.stock_movements) > 0 then
    raise exception 'the system already has sales/products/customers/repairs data; restore is only allowed into an empty system';
  end if;

  -- tables present both in the file and in the database, minus the skipped ones
  select array_agg(c.relname::text) into v_all
  from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and c.relkind = 'r'
    and c.relname <> all (public._backup_excluded())
    and c.relname <> all (public._restore_skipped())
    and (p->'data') ? c.relname::text;
  if v_all is null then raise exception 'the file contains no restorable tables'; end if;
  v_pending := v_all;

  -- the insert gates (open-shift check, rate limit, audit per row) must not fire for restored rows
  foreach t in array v_all loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;

  while array_length(v_pending, 1) > 0 loop
    pass := pass + 1;
    if pass > 15 then
      raise exception 'could not order tables by dependencies; still pending: %', v_pending;
    end if;
    foreach t in array v_pending loop
      select string_agg(quote_ident(column_name), ',' order by ordinal_position) into cols
      from information_schema.columns
      where table_schema = 'public' and table_name = t and is_generated = 'NEVER';
      begin
        execute format(
          'insert into public.%1$I (%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) on conflict do nothing',
          t, cols) using (p->'data')->t;
        get diagnostics n = row_count;
        v_done := v_done || jsonb_build_object(t, n);
        v_pending := array_remove(v_pending, t);
      exception when foreign_key_violation then
        null;  -- parent rows not there yet; retry on the next pass
      end;
    end loop;
  end loop;

  foreach t in array v_all loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;

  -- keep numbering going after the highest restored value
  for k, v in select key, value from jsonb_each_text(coalesce(p->'sequences', '{}'::jsonb)) loop
    if v is not null and v <> 'null' and k !~ '(audit_log|security_events)' then
      begin
        select coalesce(last_value, 0) into v_before from pg_sequences where schemaname = 'public' and sequencename = k;
        if v::bigint > coalesce(v_before, 0) then
          perform setval(format('public.%I', k)::regclass, v::bigint, true);
        end if;
      exception when others then null;
      end;
    end if;
  end loop;

  insert into public.audit_log(actor_id, entity, entity_id, action, reason, after)
  values (auth.uid(), 'backup', null, 'restore', 'restore from backup file',
          jsonb_build_object('exported_at', p->>'exported_at', 'rows', v_done));
  return jsonb_build_object('restored', v_done);
end $$;

revoke all on function public.get_storage_status() from public, anon;
revoke all on function public.backup_manifest() from public, anon;
revoke all on function public.backup_chunk(text, int, int) from public, anon;
revoke all on function public.backup_mark_done() from public, anon;
revoke all on function public.restore_backup(jsonb, text) from public, anon;
grant execute on function public.get_storage_status() to authenticated;
grant execute on function public.backup_manifest() to authenticated;
grant execute on function public.backup_chunk(text, int, int) to authenticated;
grant execute on function public.backup_mark_done() to authenticated;
grant execute on function public.restore_backup(jsonb, text) to authenticated;
