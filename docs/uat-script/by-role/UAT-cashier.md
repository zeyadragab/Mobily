# UAT — Cashier (الكاشير)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

24 steps, 10 blocking (★)

## B. Cashier — daily selling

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

## G. Finish the repair and close the day

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| G1 | (Cashier) "الصيانة": mark the customer approved, repaired, link the customer, take payment, deliver. | Money lands in the repairs drawer; ticket delivered. | ☐ Pass ☐ Fail | |
| ★ G5 | Try any sale now. | Blocked: "لا يمكن تسجيل أي بيع قبل بدء وردية". | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

