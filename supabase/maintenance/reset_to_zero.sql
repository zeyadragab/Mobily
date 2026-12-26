-- =====================================================================
-- RESET TO ZERO  -  run ONCE, by the owner, in Supabase > SQL Editor
-- Project: Phone-store (fjwotlokopcpcmqsddsl)
--
-- WHAT IT DELETES (test / trial data only)
--   * all repair orders, events, payments, part movements
--   * all sales invoices, lines, payments, returns, refunds, sale requests
--   * all shifts (cash_sessions), drawer movements, shift alerts
--   * customer ledger + customers (incl. the inactive TEST customer)
--   * stock movements, all products / variants / costs (iphone 17 pro max, TEST items)
--   * notifications, and the categories: TEST - سماعات / phone 16 / iphone 17 pro max
--   * invoice / return / shift / customer / repair / barcode counters restart at 1
--
-- WHAT IT KEEPS
--   * audit_log and security_events (never touched: the history that the reset happened)
--   * users, roles, page permissions, settings, branches, drawers, money account
--   * units, repair brands, bill services, expense categories, approval policies
--   * spare-parts catalogue (repair_parts), remaining categories
--   * receipts / invoice / label templates (they live in the app code)
--
-- HOW IT STAYS SAFE
--   * everything runs in ONE transaction: any error = nothing changes
--   * a full copy of every wiped table is saved first in schema  reset_backup
--   * the three append-only locks are lifted ONLY for these three tables
--     (drawer_movements, customer_ledger, repair_payments) and put back
--     before COMMIT. The audit log lock is never lifted.
--
-- Review the SELECT at the end. To abort instead of saving, replace the last
-- line COMMIT; with ROLLBACK;
-- =====================================================================

begin;

-- 1) Backup of everything about to be removed -------------------------
create schema if not exists reset_backup;
do $$
declare t text;
begin
  foreach t in array array[
    'repair_events','repair_part_movements','repair_order_parts','repair_part_requests',
    'repair_payments','repair_orders','sales_refunds','sales_return_lines','sales_returns',
    'sale_requests','sales_payments','sales_invoice_lines','sales_invoices','shift_alerts',
    'drawer_movements','customer_ledger','cash_sessions','stock_movements','variant_costs',
    'variants','products','customers','categories','notifications','notification_reads']
  loop
    execute format('drop table if exists reset_backup.%I', t);
    execute format('create table reset_backup.%I as select * from public.%I', t, t);
  end loop;
end $$;

-- 2) Lift the three append-only locks (this transaction only) -----------
alter table public.drawer_movements disable trigger drawer_movements_append_only;
alter table public.customer_ledger  disable trigger customer_ledger_append_only;
alter table public.repair_payments  disable trigger repair_payments_append_only;

-- 3) Maintenance --------------------------------------------------------
delete from public.repair_events;
delete from public.repair_part_movements;
delete from public.repair_order_parts;
delete from public.repair_part_requests;
delete from public.repair_payments;
delete from public.repair_orders;

-- 4) Sales --------------------------------------------------------------
delete from public.sales_refunds;
delete from public.sales_return_lines;
delete from public.sales_returns;
delete from public.sale_requests;
delete from public.sales_payments;
delete from public.sales_invoice_lines;
delete from public.sales_invoices;

-- 5) Shifts, drawers, customer ledger, customers --------------------------
delete from public.shift_alerts;
delete from public.drawer_movements;
delete from public.customer_ledger;
delete from public.cash_sessions;
delete from public.customers;

-- 6) Stock, products ------------------------------------------------------
delete from public.stock_movements;
delete from public.products;           -- variants + variant_costs go with it (cascade)
delete from public.categories
 where name in ('TEST - سماعات', 'phone 16', 'iphone 17 pro max');

-- 7) Notifications ----------------------------------------------------------
delete from public.notification_reads;
delete from public.notifications;

-- 8) Put the locks back --------------------------------------------------------
alter table public.drawer_movements enable trigger drawer_movements_append_only;
alter table public.customer_ledger  enable trigger customer_ledger_append_only;
alter table public.repair_payments  enable trigger repair_payments_append_only;

-- 9) Restart numbering (next invoice = INV-000001, next repair = RP-1, ...) --
select setval('public.invoice_seq', 1, false);
select setval('public.return_seq', 1, false);
select setval('public.shift_seq', 1, false);
select setval('public.customer_seq', 1, false);
select setval('public.barcode_seq', 1, false);
select setval('public.repair_orders_order_number_seq', 1, false);

-- 10) Check: every number below should be 0 (categories = 4) -------------------
select
  (select count(*) from public.sales_invoices)   as invoices,
  (select count(*) from public.repair_orders)    as repairs,
  (select count(*) from public.cash_sessions)    as shifts,
  (select count(*) from public.drawer_movements) as drawer_moves,
  (select count(*) from public.customers)        as customers,
  (select count(*) from public.products)         as products,
  (select count(*) from public.stock_movements)  as stock_moves,
  (select count(*) from public.categories)       as categories_left,
  (select count(*) from pg_trigger
    where tgname in ('drawer_movements_append_only','customer_ledger_append_only','repair_payments_append_only')
      and tgenabled = 'D')                       as locks_still_off;   -- must be 0

commit;
