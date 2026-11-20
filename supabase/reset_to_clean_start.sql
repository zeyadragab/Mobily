-- RESET TO A CLEAN START. Deletes ALL business records (demo, TEST and real): products, stock, sales, returns,
-- customers, suppliers, purchase orders, expenses, repairs, installments, wallets, employees, shifts, drawer
-- movements, notifications, tasks, campaigns, devices, trade-ins.
--
-- KEEPS: users, profiles, roles, page locks, manager PINs, branch, drawers (balance returns to 0 because it is
-- computed from movements), categories and fields, units, repair brands, expense categories, bill services,
-- approval policies, app and store settings, repair templates and the AUDIT LOG (it is append-only by design).
--
-- IRREVERSIBLE. Take a backup first (Dashboard > Database > Backups). Run only on the project you mean to wipe.
-- The whole script is one transaction: if anything fails, nothing changes.

begin;

-- Skip row triggers (audit/guard triggers) so the wipe does not write thousands of audit rows or get blocked.
set local session_replication_role = replica;

truncate table
  account_movements, approval_requests, attendance_records, bill_operations, cash_sessions, customer_kyc,
  customer_ledger, customers, damaged_items, device_events, devices, drawer_movements, employee_accounts,
  employee_ledger, expense_payments, expenses, held_baskets, inout_entries, installment_collections,
  installment_plans, installments, money_accounts, notification_reads, notifications, offer_items, offers,
  online_order_lines, online_orders, order_attempts, override_tokens, products, variants, variant_costs,
  purchase_order_lines, purchase_orders, repair_events, repair_order_parts, repair_orders, repair_part_movements,
  repair_part_requests, repair_parts, repair_payments, sale_requests, sales_invoice_lines, sales_invoices,
  sales_payments, sales_refunds, sales_return_lines, sales_returns, shift_alerts, shortage_book, stock_count_lines,
  stock_count_scans, stock_counts, stock_movements, stock_reservations, supplier_contacts, supplier_invoices,
  supplier_payments, suppliers, supply_requests, tasks, tax_reminders, trade_in_sellers, trade_ins, uncoded_sales,
  wa_campaign_recipients, wa_campaigns, wallet_operations, rate_limits, security_events
  restart identity;

-- Document numbers start again at 1 (INV-000001, PO-00001, RET-000001, RP-1, ...).
alter sequence invoice_seq restart with 1;
alter sequence po_seq restart with 1;
alter sequence return_seq restart with 1;
alter sequence customer_seq restart with 1;
alter sequence shift_seq restart with 1;
alter sequence wallet_op_seq restart with 1;
alter sequence bill_op_seq restart with 1;
alter sequence inout_seq restart with 1;
alter sequence installment_plan_seq restart with 1;
alter sequence installment_collection_seq restart with 1;
alter sequence trade_in_seq restart with 1;
alter sequence repair_orders_order_number_seq restart with 1;
alter sequence web_order_seq restart with 1000;
alter sequence barcode_seq restart with 1;

-- Proof before commit: business tables must be empty, configuration and people must be untouched.
do $$
declare busy int; kept_users int; kept_policies int;
begin
  select (select count(*) from products) + (select count(*) from variants) + (select count(*) from sales_invoices)
       + (select count(*) from customers) + (select count(*) from suppliers) + (select count(*) from stock_movements)
       + (select count(*) from drawer_movements) + (select count(*) from cash_sessions) into busy;
  select count(*) into kept_users from public.user_roles;
  select count(*) into kept_policies from public.approval_policies;
  if busy <> 0 then raise exception 'wipe incomplete (% rows left)', busy; end if;
  if kept_users = 0 then raise exception 'user roles were removed - aborting'; end if;
  if kept_policies = 0 then raise exception 'approval policies were removed - aborting'; end if;
  raise notice 'clean start OK: users kept=% policies kept=%', kept_users, kept_policies;
end $$;

commit;
