-- 0042: advisor findings (Security + Performance), no change in who can see or do what.
--  1. RLS policies call auth.uid() per row; wrapping it as (select auth.uid()) lets Postgres evaluate it once
--     per query. Same result, faster at scale. Rewritten generically so it is idempotent.
--  2. luhn_valid had a mutable search_path.
--  3. rls_auto_enable (a helper that exists on some projects) was executable by anon through /rest/v1/rpc.

do $$
declare r record; q text; wc text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and (coalesce(qual, '') ~ '(?<!SELECT )auth\.uid\(\)' or coalesce(with_check, '') ~ '(?<!SELECT )auth\.uid\(\)')
  loop
    q  := regexp_replace(r.qual,       '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    wc := regexp_replace(r.with_check, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    execute format('alter policy %I on %I.%I%s%s',
      r.policyname, r.schemaname, r.tablename,
      case when q  is not null then format(' using (%s)', q) else '' end,
      case when wc is not null then format(' with check (%s)', wc) else '' end);
  end loop;
end $$;

alter function public.luhn_valid(text) set search_path = public;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
