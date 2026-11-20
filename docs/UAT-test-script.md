# Phone Store Admin — UAT Test Script

https://mobily-eta.vercel.app · version 1.0 · 20 Nov 2026

74 steps, 27 blocking (★).

## Before you start

1. The latest build is deployed. Check: sign in as Owner. If store details are empty you must see an orange bar "بيانات المتجر ناقصة". If you do not see it, the new build is not live yet. Stop.
2. A database backup was taken (Supabase → Database → Backups) and migration 0042 is applied.
3. Six logins exist and you know each password: Owner, Manager, Cashier, Warehouse, Accountant, Technician. Warehouse and Accountant must be created first.
4. Use a separate browser window per role, or sign out between roles.
5. Every record you create starts with the word TEST so it can be removed afterwards.
6. Write the record numbers you create (INV-, PO-, RET-, RP-) in the Notes column. Later steps refer to them.
7. PASS means the Expected result happened exactly. If anything differs, mark FAIL, write what you saw, and take a screenshot. Do not continue a section after a FAIL in a blocking (★) step.

> Steps B5, B7, B10, B17, C1–C3, C10, D2–D5, E5, F2–F3, G1, G6–G7 follow the design and the code. The developer has not run them yet. If reality differs, mark FAIL and write what you saw; we then decide whether the script or the system is wrong.

## A. Owner — set up the store

*Who: Owner*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ A1 | Sign in as Owner. | Dashboard opens. Menu shows all groups (التشغيل اليومي, المتجر, المشتريات, الرقابة, الإدارة). | ☐ Pass ☐ Fail | |
| ★ A2 | Open "الإعدادات" → "بيانات المتجر". Fill name, phone, address. Press "حفظ". Reload the page. | Saved. The orange warning bar is gone on every page. | ☐ Pass ☐ Fail | |
| A3 | Open "الإعدادات" → "الحدود والموافقات". Read the limits. | Defaults: discount 5%, return 2,000, expense 5,000, supplier payment 20,000. Write down any that differ. | ☐ Pass ☐ Fail | |
| ★ A4 | "الورديات والأدراج" → "بدء وردية جديدة". Type counts: products 1000, repairs 200, payment machines 500, installments 0, wallets 300. Confirm. | Shift W-000x opens; header shows "الوردية مفتوحة"; the drawers show the typed amounts. | ☐ Pass ☐ Fail | |
| A5 | "الأرصدة والحسابات": look at the alerts created by A4. | Surplus alerts ("زيادة") for each counted drawer, because the first shift expected 0. Normal on day one. | ☐ Pass ☐ Fail | |
| A6 | "العملاء والديون" → "+ عميل جديد": name "TEST عميل 1", phone 01099990001, credit limit 5000. | Saved as C-0000x. A wrong phone shows "رقم الهاتف غير صحيح". | ☐ Pass ☐ Fail | |
| A7 | "الأرصدة والحسابات" → "+ حساب جديد": wallet "TEST فودافون كاش", number, daily limit 60000, monthly 200000. | Wallet card appears. | ☐ Pass ☐ Fail | |
| A8 | "الموردون" → "+ إضافة مورد": name "TEST مورد", phone 01011112222, payment terms. | Appears in the list as active. | ☐ Pass ☐ Fail | |
| A9 | "المنتجات" → open a phone product → set "التتبع" = IMEI → save. | Saves. (If a demo product rejects the image link, clear the image field.) | ☐ Pass ☐ Fail | |
| ★ A10 | "الأجهزة (IMEI)" → "+ تسجيل أجهزة": pick the phone, mode "ربط السيريال بوحدات موجودة", leave cost EMPTY, add IMEI 490154203237518, press register. | Refused with "اكتب تكلفة الجهاز الواحد". Cost is now required. | ☐ Pass ☐ Fail | |
| A11 | Same form, cost 8000, IMEIs 490154203237518 and 356938035643809. | 2 devices "بالمخزون" with cost 8,000. | ☐ Pass ☐ Fail | |
| A12 | "العروض والباقات" → "+ عرض جديد": "TEST خصم 10%", percent 10, category شواحن وكابلات. | Offer shows as active. | ☐ Pass ☐ Fail | |
| A13 | "إدارة الفريق": confirm the 6 users and their roles. | Owner, Manager, Cashier, Warehouse, Accountant, Technician all listed. | ☐ Pass ☐ Fail | |

## B. Cashier — daily selling

*Who: Cashier*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ B1 | Sign in as Cashier. Look at the menu. | Sees sales, offers, repairs, customers, cash, accounts, returns, wallet, bills, trade-in, installments. Does NOT see expenses, purchase orders, suppliers, reports, settings, audit. | ☐ Pass ☐ Fail | |
| ★ B2 | Open the address /reports directly in the browser. | "غير مصرح" or redirect. No data shown. | ☐ Pass ☐ Fail | |
| ★ B3 | "المبيعات" → "+ فاتورة جديدة": one 20W charger, cash, full amount. Save. | Invoice completed, stock −1. | ☐ Pass ☐ Fail | |
| B4 | New invoice with a charger; choose the offer "TEST خصم 10%". | Line shows "خصم العرض" of 10%; net is 90% of the price. | ☐ Pass ☐ Fail | |
| ★ B5 | New invoice, type a manual discount above 5%. Try to save. | Blocked: needs approval or PIN. The invoice is NOT saved until a manager/owner approves. | ☐ Pass ☐ Fail | |
| B6 | New invoice, add an item, press "تعليق الفاتورة". Open "فواتير معلّقة" → "استكمال". | Held list shows 1; resume restores the items. Notice says holding does not reserve stock. | ☐ Pass ☐ Fail | |
| ★ B7 | Credit sale ("آجل") for TEST عميل 1 above his limit (for example 6,000). | Blocked "credit limit exceeded". The owner may pass this limit; a cashier may not. | ☐ Pass ☐ Fail | |
| B8 | Credit sale for TEST عميل 1 below the limit (for example 500). | Saved; customer debt is 500. | ☐ Pass ☐ Fail | |
| ★ B9 | Sell the IMEI phone: add it, type the IMEI 490154203237518 in the serial box, press "إضافة", pay by card. | Saved; the device status becomes sold. | ☐ Pass ☐ Fail | |
| B10 | "مرتجعات العملاء": search the IMEI → "إرجاع أصناف", tick the device, enter a reason, refund by card. | Above the return limit it needs approval; otherwise completed. The device goes to "تحت الفحص". | ☐ Pass ☐ Fail | |
| B11 | "العملاء والديون" → open TEST عميل 1 → "تحصيل دفعة" 200 cash. | Debt falls by 200; a ledger line appears. | ☐ Pass ☐ Fail | |
| B12 | "إرسال واستقبال": receive 200 on the TEST wallet with commission 10. | Operation WO- saved. If the wallet drawer holds less cash than the amount the system refuses. | ☐ Pass ☐ Fail | |
| B13 | "فواتير وخدمات": pay an electricity bill 100 + commission 5 from the TEST wallet. | BL- saved. | ☐ Pass ☐ Fail | |
| B14 | "الصيانة" → "+ استلام جهاز": customer, brand, IMEI, complaint, condition, location, technician. Save. | RP-n created with status "تم الاستلام"; print receipt available. | ☐ Pass ☐ Fail | |
| B15 | "الأقساط" → "+ خطة تقسيط": 3,000, down payment 500, interest 300, 3 monthly. | Installments 933.33 / 933.33 / 933.34; the down payment goes to the products drawer. | ☐ Pass ☐ Fail | |
| B16 | Collect installment 1. | Installment paid; "محصّل اليوم" updates. | ☐ Pass ☐ Fail | |
| B17 | "المستعمل والتبديل": try to buy a used device above the cashier limit (5,000). | Refused or sent for approval. | ☐ Pass ☐ Fail | |

## C. Manager — buying and approvals

*Who: Manager (one step by Owner)*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ C1 | Sign in as Manager. Open /audit and /transactions. | "غير مصرح" for both (owner and accountant only). | ☐ Pass ☐ Fail | |
| ★ C2 | "طلبات الشراء" → "+ طلبية جديدة": supplier TEST مورد, charger, qty 10, cost 200. Press "اعتماد". | Status "بانتظار موافقة المالك". A manager cannot approve their own order. | ☐ Pass ☐ Fail | |
| C3 | Try to send the order to the supplier. | Not possible before approval. | ☐ Pass ☐ Fail | |
| ★ C4 | (Owner) "الموافقات": approve the order. | Status "تمت الموافقة". | ☐ Pass ☐ Fail | |
| C5 | (Manager) open the order → "تأكيد الإرسال للمورد", then receive 6 of 10. | Status "استلام جزئي", 6 of 10 received, remaining 4; stock +6. | ☐ Pass ☐ Fail | |
| C6 | "التوريد والجرد" → "توريد جديد": supplier, invoice number, item qty 5 cost 700, pay 1,000 cash, confirm. | Stock +5, supplier invoice 3,500, supplier balance 2,500. | ☐ Pass ☐ Fail | |
| ★ C7 | "حسابات الموردين": open the supplier → "+ دفعة" (500). | The payment dialog OPENS and saves; balance falls to 2,000. This was the bug fixed in the latest build. | ☐ Pass ☐ Fail | |
| C8 | On the same screen press "+ فاتورة مورد". | The invoice dialog opens. | ☐ Pass ☐ Fail | |
| C9 | "المصروفات" → "+ مصروف جديد": electricity 500, due date in the past. Then pay 200. | Paid 200, remaining 300, status overdue. | ☐ Pass ☐ Fail | |
| C10 | Create an expense above 5,000. | Goes to owner approval; does not post until approved. | ☐ Pass ☐ Fail | |
| C11 | Open "إدارة الفريق" and "الإعدادات". | Both open (manager allowed). | ☐ Pass ☐ Fail | |

## D. Warehouse

*Who: Warehouse*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ D1 | Sign in as Warehouse. Look at the menu. | Sees products, inventory, online orders, devices, supply, suppliers, purchase orders. No sales, cash, expenses, reports. | ☐ Pass ☐ Fail | |
| D2 | Open the sent purchase order and receive the remaining 4. | Status "تم الاستلام"; stock +4. | ☐ Pass ☐ Fail | |
| D3 | "التوريد والجرد" → "الجرد": start a count, enter one item 2 less than the book, close it. | Shortage recorded; the adjustment needs review; "دفتر النواقص" shows it. | ☐ Pass ☐ Fail | |
| D4 | "التالف": record 1 damaged unit with a reason. | Stock −1; loss recorded. | ☐ Pass ☐ Fail | |
| ★ D5 | Open /sales and /cash directly. | "غير مصرح". | ☐ Pass ☐ Fail | |

## E. Accountant

*Who: Accountant*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ E1 | Sign in as Accountant. Look at the menu. | Sees sales, expenses, supplier accounts, all transactions, approvals, audit log, reports, employee accounts. | ☐ Pass ☐ Fail | |
| E2 | Open "كل المعاملات" and "سجل العمليات". | They show the actions from sections A–D with names and times. | ☐ Pass ☐ Fail | |
| ★ E3 | "التقارير" → "التقرير الشامل", period "هذا الشهر". | Totals match the gross sales, returns, expenses and commissions you created. | ☐ Pass ☐ Fail | |
| E4 | "حسابات الموردين": check the balance after C6 and C7. | Invoiced − paid = balance shown. | ☐ Pass ☐ Fail | |
| E5 | Try to create a sales invoice. | No creating allowed, or the server refuses. | ☐ Pass ☐ Fail | |
| E6 | "المصروفات": pay the remaining 300 of the electricity bill. | Status becomes paid. | ☐ Pass ☐ Fail | |

## F. Technician

*Who: Technician*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ F1 | Sign in as Technician. Look at the menu. | Only الرئيسية, لوحة الصيانة, الحضور والانصراف. | ☐ Pass ☐ Fail | |
| F2 | Open the repair RP-n from B14 → "استلمت الجهاز وبدأت الفحص". | Status "جاري الفحص". | ☐ Pass ☐ Fail | |
| F3 | Add diagnosis, one part, labor 100 → "حفظ وإرسال للكاشير". | Total for the customer = parts + labor; waits for the cashier. | ☐ Pass ☐ Fail | |
| F4 | "الحضور والانصراف": check in, later check out. | Times saved; late/early computed from the 10:00–22:00 shift. | ☐ Pass ☐ Fail | |
| ★ F5 | Open /sales directly. | "غير مصرح". | ☐ Pass ☐ Fail | |

## G. Finish the repair and close the day

*Who: Cashier, then Owner*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| G1 | (Cashier) "الصيانة": mark the customer approved, repaired, link the customer, take payment, deliver. | Money lands in the repairs drawer; ticket delivered. | ☐ Pass ☐ Fail | |
| ★ G2 | (Owner) "الموافقات": see pending items from B5, B10, C10; approve one, reject one. | The approved action executes once; the rejected one stays blocked. Both are logged. | ☐ Pass ☐ Fail | |
| ★ G3 | (Owner) "الورديات والأدراج" → "إغلاق الوردية": count every drawer; make the products drawer 10 short; add a note. | Shift closes; history shows difference −10; a "عجز" alert appears. | ☐ Pass ☐ Fail | |
| G4 | (Owner) "الأرصدة والحسابات" → "تمت المراجعة" on a difference. | A note is mandatory; the open-alert count drops by one. | ☐ Pass ☐ Fail | |
| ★ G5 | Try any sale now. | Blocked: "لا يمكن تسجيل أي بيع قبل بدء وردية". | ☐ Pass ☐ Fail | |
| G6 | (Owner) "إدارة الفريق": lock one page (for example التقارير) for the Accountant. Sign in as Accountant. | Accountant sees "المالك قفل هذه الصفحة على حسابك". | ☐ Pass ☐ Fail | |
| G7 | (Owner) "الأمان": set the approval PIN (6–8 digits). Enter a wrong PIN 5 times when a cashier asks for approval. | Locks for 15 minutes after 5 wrong tries. | ☐ Pass ☐ Fail | |
| G8 | (Owner) "التنبيهات والمهام": create an urgent task for the Cashier with a reminder. | Appears in open tasks; the cashier sees it. | ☐ Pass ☐ Fail | |
| G9 | (Owner) "حملات واتساب": create a campaign for customers with debt; open the send list. | WhatsApp chats open one by one; you press send yourself. | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

*Who: Any*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

## I. After testing — leave production clean

*Who: Owner*

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| I1 | List every TEST record created (customers, supplier, wallet, products edited, devices, invoices). | Written list kept with the signed script. | ☐ Pass ☐ Fail | |
| ★ I2 | Review `supabase/seed_demo_cleanup.sql` with the developer, then run it on production. | Demo products, demo supplier and TEST records removed; reports start from zero. | ☐ Pass ☐ Fail | |
| I3 | Sign out of all roles. | The login page shows. | ☐ Pass ☐ Fail | |

## Sign-off

- Tester name and role: ______________________
- Date and build (commit): ______________________
- Totals: steps / passed / failed / not run: ______________________
- Open failures (ID and short description): ______________________
- Decision:  ☐ Accepted   ☐ Accepted with conditions   ☐ Rejected: ______________________
- Owner signature: ______________________
- Developer signature: ______________________
