# UAT — Owner (المالك)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

29 steps, 11 blocking (★)

## A. Owner — set up the store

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

## C. Manager — buying and approvals

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ C4 | (Owner) "الموافقات": approve the order. | Status "تمت الموافقة". | ☐ Pass ☐ Fail | |

## G. Finish the repair and close the day

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ G2 | (Owner) "الموافقات": see pending items from B5, B10, C10; approve one, reject one. | The approved action executes once; the rejected one stays blocked. Both are logged. | ☐ Pass ☐ Fail | |
| ★ G3 | (Owner) "الورديات والأدراج" → "إغلاق الوردية": count every drawer; make the products drawer 10 short; add a note. | Shift closes; history shows difference −10; a "عجز" alert appears. | ☐ Pass ☐ Fail | |
| G4 | (Owner) "الأرصدة والحسابات" → "تمت المراجعة" on a difference. | A note is mandatory; the open-alert count drops by one. | ☐ Pass ☐ Fail | |
| G6 | (Owner) "إدارة الفريق": lock one page (for example التقارير) for the Accountant. Sign in as Accountant. | Accountant sees "المالك قفل هذه الصفحة على حسابك". | ☐ Pass ☐ Fail | |
| G7 | (Owner) "الأمان": set the approval PIN (6–8 digits). Enter a wrong PIN 5 times when a cashier asks for approval. | Locks for 15 minutes after 5 wrong tries. | ☐ Pass ☐ Fail | |
| G8 | (Owner) "التنبيهات والمهام": create an urgent task for the Cashier with a reminder. | Appears in open tasks; the cashier sees it. | ☐ Pass ☐ Fail | |
| G9 | (Owner) "حملات واتساب": create a campaign for customers with debt; open the send list. | WhatsApp chats open one by one; you press send yourself. | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

## I. After testing — leave production clean

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| I1 | List every TEST record created (customers, supplier, wallet, products edited, devices, invoices). | Written list kept with the signed script. | ☐ Pass ☐ Fail | |
| ★ I2 | Review `supabase/seed_demo_cleanup.sql` with the developer, then run it on production. | Demo products, demo supplier and TEST records removed; reports start from zero. | ☐ Pass ☐ Fail | |
| I3 | Sign out of all roles. | The login page shows. | ☐ Pass ☐ Fail | |

