-- 0049: owner-controlled AI assistant access and a per-user daily limit.
--  * ai_config (one row): which roles SEE the assistant chat, which roles may use the AI (Gemini) part,
--    and how many AI answers each person gets per 24h. The owner always keeps both.
--  * ai_usage: one counter per person. The 24h window starts at their first AI answer and the counter
--    resets once 24h have passed (fixed window, so "resets within 24h" is exact and easy to show).
-- Only AI (Gemini) answers count. Offline answers from the system's own help are free and unlimited.
create table if not exists public.ai_config (
  id boolean primary key default true check (id),
  assistant_roles text[] not null default array['owner','manager','cashier','warehouse','accountant','web_admin','technician'],
  ai_roles text[] not null default array['owner','manager'],
  daily_limit int not null default 20 check (daily_limit between 1 and 500),
  updated_at timestamptz not null default now()
);
insert into public.ai_config (id) values (true) on conflict do nothing;
alter table public.ai_config enable row level security;
revoke all on public.ai_config from public, anon, authenticated;

create table if not exists public.ai_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null default now(),
  used int not null default 0
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;

-- Edge function only (service role): count one AI answer, or refuse when the person is at the limit.
create or replace function public.ai_consume(p_user uuid)
returns table(ok boolean, n_used int, n_limit int, reset_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_limit int; v_start timestamptz; v_used int;
begin
  select c.daily_limit into v_limit from public.ai_config c where c.id;
  insert into public.ai_usage as u (user_id, window_start, used) values (p_user, now(), 0)
    on conflict (user_id) do update
      set window_start = case when u.window_start <= now() - interval '24 hours' then now() else u.window_start end,
          used = case when u.window_start <= now() - interval '24 hours' then 0 else u.used end;
  select u.window_start, u.used into v_start, v_used from public.ai_usage u where u.user_id = p_user for update;
  if v_used >= v_limit then
    return query select false, v_used, v_limit, v_start + interval '24 hours';
    return;
  end if;
  update public.ai_usage u set used = u.used + 1 where u.user_id = p_user;
  return query select true, v_used + 1, v_limit, v_start + interval '24 hours';
end $$;

-- Gemini failed after we counted: give the answer back so an outage does not eat the person's quota.
create or replace function public.ai_refund(p_user uuid)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set used = greatest(used - 1, 0) where user_id = p_user $$;

revoke all on function public.ai_consume(uuid) from public, anon, authenticated;
revoke all on function public.ai_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_consume(uuid) to service_role;
grant execute on function public.ai_refund(uuid) to service_role;

-- What the signed-in person may do right now (the app uses this to show or hide the chat and show the quota).
create or replace function public.ai_my_access()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.ai_config; v_roles text[]; v_used int := 0; v_start timestamptz;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  select array_agg(ur.role::text) into v_roles from public.user_roles ur
    join public.profiles p on p.id = ur.user_id where ur.user_id = auth.uid() and p.is_active;
  if v_roles is null then return jsonb_build_object('assistant', false, 'ai', false); end if;
  select * into c from public.ai_config where id;
  select u.used, u.window_start into v_used, v_start from public.ai_usage u where u.user_id = auth.uid();
  if v_start is null or v_start <= now() - interval '24 hours' then v_used := 0; v_start := null; end if;
  return jsonb_build_object(
    'assistant', 'owner' = any(v_roles) or v_roles && c.assistant_roles,
    'ai', 'owner' = any(v_roles) or v_roles && c.ai_roles,
    'limit', c.daily_limit, 'used', v_used,
    'resets_at', case when v_start is null then null else v_start + interval '24 hours' end);
end $$;

-- Owner only: read the settings plus who used how much in the current window.
create or replace function public.ai_config_get()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.ai_config;
begin
  if not public.has_role('owner') then raise exception 'not allowed'; end if;
  select * into c from public.ai_config where id;
  return jsonb_build_object(
    'assistant_roles', c.assistant_roles, 'ai_roles', c.ai_roles, 'daily_limit', c.daily_limit,
    'usage', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.full_name, 'used', u.used, 'resets_at', u.window_start + interval '24 hours')
                       order by u.used desc)
        from public.ai_usage u join public.profiles p on p.id = u.user_id
       where u.window_start > now() - interval '24 hours' and u.used > 0), '[]'::jsonb));
end $$;

create or replace function public.ai_config_set(p_assistant_roles text[], p_ai_roles text[], p_daily_limit int)
returns void language plpgsql security definer set search_path = public as $$
declare v_valid text[] := array['owner','manager','cashier','warehouse','accountant','web_admin','technician'];
begin
  if not public.has_role('owner') then raise exception 'not allowed'; end if;
  perform public.enforce_rate_limit('ai_config', 30, 60);
  if p_assistant_roles is null or p_ai_roles is null or p_daily_limit is null then raise exception 'invalid settings'; end if;
  if not (p_assistant_roles <@ v_valid and p_ai_roles <@ v_valid) then raise exception 'invalid settings'; end if;
  if p_daily_limit < 1 or p_daily_limit > 500 then raise exception 'invalid settings'; end if;
  update public.ai_config set
    assistant_roles = (select array_agg(distinct r) from unnest(p_assistant_roles || array['owner']) r),
    ai_roles = (select array_agg(distinct r) from unnest(p_ai_roles || array['owner']) r),
    daily_limit = p_daily_limit, updated_at = now()
  where id;
end $$;

revoke all on function public.ai_my_access() from public, anon;
revoke all on function public.ai_config_get() from public, anon;
revoke all on function public.ai_config_set(text[], text[], int) from public, anon;
grant execute on function public.ai_my_access() to authenticated;
grant execute on function public.ai_config_get() to authenticated;
grant execute on function public.ai_config_set(text[], text[], int) to authenticated;
