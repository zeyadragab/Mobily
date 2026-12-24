-- Repairs: owner/manager get a notification when a part purchase request opens, and the store can choose
-- to skip the separate "testing" step (repair goes straight to "ready for delivery").
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('low_stock','shift_difference','installment_overdue','tax_due','supplier_overdue','task_due','repair_part_request'));

insert into public.app_settings(key, value) values ('repair_skip_testing', 0) on conflict (key) do nothing;

create or replace function public.repair_part_request_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text; v_dev text; v_no int;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    select p.name into v_name from public.repair_parts p where p.id = new.part_id;
    select o.device_model, o.order_number into v_dev, v_no from public.repair_orders o where o.id = new.order_id;
    insert into public.notifications(kind, severity, title, body, link, audience, dedupe_key)
    values ('repair_part_request', 'warn', 'طلب شراء قطعة غيار: ' || coalesce(v_name, ''),
            'لجهاز ' || coalesce(v_dev, '') || ' (RP-' || coalesce(v_no::text, '') || ') × ' || new.qty::text,
            '/maintenance', array['owner','manager']::public.app_role[], 'repair_part:' || new.id::text)
    on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    update public.notifications set resolved_at = clock_timestamp()
     where dedupe_key = 'repair_part:' || new.id::text and resolved_at is null;
  end if;
  return new;
end $$;
revoke all on function public.repair_part_request_notify() from public, anon, authenticated;
create trigger repair_part_request_notify after insert or update of status on public.repair_part_requests
  for each row execute function public.repair_part_request_notify();
