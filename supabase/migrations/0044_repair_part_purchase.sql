-- Repairs: the technician says whether a device needs spare parts at all, and a request for a part the
-- store has to buy carries the vendor, the price we pay and whether it is already paid. It lands in the
-- owner's/manager's "part requests" tab; approving it requires the vendor and price to be filled in.
alter table public.repair_orders add column needs_parts boolean;  -- null = not decided yet (old orders)
alter table public.repair_part_requests
  add column vendor_name text check (char_length(vendor_name) <= 120),
  add column unit_cost numeric(14,2) check (unit_cost >= 0),
  add column is_paid boolean not null default false,
  add column purchase_noted_by uuid references public.profiles(id),
  add column purchase_noted_at timestamptz;

create or replace function public.submit_repair_quote(p_id uuid, p_revision int, p_quote jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  o public.repair_orders;
  v_diag text := nullif(trim(p_quote->>'diagnosis'), '');
  v_labor numeric(14,2) := coalesce(nullif(p_quote->>'labor_cost', '')::numeric, 0);
  v_item jsonb; v_part public.repair_parts; v_qty int; v_cost numeric(14,2) := 0;
  v_seen uuid[] := '{}'; v_needs boolean := nullif(p_quote->>'needs_parts', '')::boolean; v_count int := 0; v_requests int; v_actor text; l record;
begin
  select * into o from public.repair_orders where id = p_id for update;
  if not found or not (public.has_role_in_branch('owner', o.branch_id)
    or public.has_role_in_branch('manager', o.branch_id) or public.has_role_in_branch('technician', o.branch_id)) then
    raise exception 'not allowed';
  end if;
  if o.revision is distinct from p_revision then raise exception 'repair has changed'; end if;
  if o.status not in ('diagnosing', 'awaiting_approval') then raise exception 'invalid repair status transition'; end if;
  if v_diag is null or char_length(v_diag) > 1500 then raise exception 'diagnosis required'; end if;
  if v_labor < 0 then raise exception 'invalid cost'; end if;

  -- a re-quote undoes any earlier stock use and withdraws requests nobody has answered yet
  for l in select * from public.repair_order_parts where order_id = p_id and consumed_at is not null loop
    insert into public.repair_part_movements (part_id, branch_id, qty, reason, order_id, note)
    values (l.part_id, o.branch_id, l.qty, 'adjustment', p_id, 'RP-' || o.order_number || ' re-quote');
  end loop;
  update public.repair_part_requests set status = 'cancelled' where order_id = p_id and status = 'pending';
  delete from public.repair_order_parts where order_id = p_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_quote->'parts', '[]'::jsonb)) loop
    select * into v_part from public.repair_parts where id = (v_item->>'part_id')::uuid and is_active;
    if not found then raise exception 'part unavailable'; end if;
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception 'invalid quantity'; end if;
    if v_part.id = any(v_seen) then raise exception 'duplicate part'; end if;
    v_seen := v_seen || v_part.id;
    insert into public.repair_order_parts (order_id, part_id, qty, unit_price) values (p_id, v_part.id, v_qty, v_part.unit_price);
    v_cost := v_cost + v_qty * v_part.unit_price;
    v_count := v_count + 1;
  end loop;
  if v_needs is true and v_count = 0 then raise exception 'parts required'; end if;
  if v_needs is false and v_count > 0 then raise exception 'parts not needed'; end if;
  v_needs := coalesce(v_needs, v_count > 0);

  select full_name into v_actor from public.profiles where id = auth.uid();
  update public.repair_orders set diagnosis = v_diag, labor_cost = v_labor, parts_cost = v_cost,
    quoted_at = clock_timestamp(), quoted_by = auth.uid(), customer_informed_at = null, customer_informed_by = null,
    customer_decision = null, status = 'awaiting_approval', technician = coalesce(technician, nullif(v_actor, '')),
    revision = revision + 1, needs_parts = v_needs
  where id = p_id;

  v_requests := public.repair_sync_requests(p_id);
  perform public.repair_log(p_id, 'تم التشخيص والتسعير. الإجمالي ' || (v_labor + v_cost)::text || ' جنيه'
    || case when v_requests > 0 then ' · اتفتح ' || v_requests::text || ' طلب قطع للمدير لنقص المخزون' else '' end);
  return v_requests;
end $$;

create or replace function public.decide_repair_part_request(p_request uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.repair_part_requests; v_name text; v_note text := nullif(trim(p_note), '');
begin
  if p_decision not in ('approved', 'rejected') then raise exception 'invalid decision'; end if;
  select * into r from public.repair_part_requests where id = p_request for update;
  if not found or not (public.has_role_in_branch('owner', r.branch_id) or public.has_role_in_branch('manager', r.branch_id)) then
    raise exception 'not allowed';
  end if;
  if r.status <> 'pending' then raise exception 'request is not pending'; end if;
  if r.requested_by = auth.uid() then raise exception 'requester cannot approve own request'; end if;
  if p_decision = 'rejected' and v_note is null then raise exception 'reason required'; end if;
  if p_decision = 'approved' and (r.vendor_name is null or r.unit_cost is null) then raise exception 'vendor and cost required'; end if;
  update public.repair_part_requests set status = p_decision::public.repair_part_request_status,
    decided_by = auth.uid(), decided_at = clock_timestamp(), decision_note = v_note where id = p_request;
  select name into v_name from public.repair_parts where id = r.part_id;
  perform public.repair_log(r.order_id, case when p_decision = 'approved' then 'المدير وافق على طلب القطعة ' else 'المدير رفض طلب القطعة ' end
    || v_name || ' × ' || r.qty::text || coalesce(' · ' || v_note, ''));
end $$;


create function public.set_repair_part_purchase(p_request uuid, p_vendor text, p_unit_cost numeric, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r public.repair_part_requests; v_vendor text := nullif(trim(p_vendor), ''); v_name text; v_boss boolean;
begin
  select * into r from public.repair_part_requests where id = p_request for update;
  if not found then raise exception 'not allowed'; end if;
  v_boss := public.has_role_in_branch('owner', r.branch_id) or public.has_role_in_branch('manager', r.branch_id);
  if not (v_boss or public.has_role_in_branch('technician', r.branch_id)) then raise exception 'not allowed'; end if;
  if r.status not in ('pending', 'approved') and not (v_boss and r.status = 'received') then
    raise exception 'request is closed';
  end if;
  if r.status <> 'pending' and not v_boss then raise exception 'not allowed'; end if;
  if v_vendor is not null and char_length(v_vendor) > 120 then raise exception 'invalid vendor'; end if;
  if p_unit_cost is not null and p_unit_cost < 0 then raise exception 'invalid cost'; end if;
  update public.repair_part_requests set vendor_name = v_vendor, unit_cost = p_unit_cost,
    is_paid = coalesce(p_paid, false), purchase_noted_by = auth.uid(), purchase_noted_at = clock_timestamp()
  where id = p_request;
  select name into v_name from public.repair_parts where id = r.part_id;
  perform public.repair_log(r.order_id, 'بيانات شراء القطعة ' || v_name || ' · المورد: ' || coalesce(v_vendor, '—')
    || ' · السعر: ' || coalesce(p_unit_cost::text, '—') || ' · ' || case when coalesce(p_paid, false) then 'مدفوعة' else 'لم تُدفع' end);
end $$;
revoke all on function public.set_repair_part_purchase(uuid, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.set_repair_part_purchase(uuid, text, numeric, boolean) to authenticated;
