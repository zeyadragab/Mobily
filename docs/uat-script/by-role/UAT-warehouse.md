# UAT — Warehouse (المخزن)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

10 steps, 5 blocking (★)

## D. Warehouse

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ D1 | Sign in as Warehouse. Look at the menu. | Sees products, inventory, online orders, devices, supply, suppliers, purchase orders. No sales, cash, expenses, reports. | ☐ Pass ☐ Fail | |
| D2 | Open the sent purchase order and receive the remaining 4. | Status "تم الاستلام"; stock +4. | ☐ Pass ☐ Fail | |
| D3 | "التوريد والجرد" → "الجرد": start a count, enter one item 2 less than the book, close it. | Shortage recorded; the adjustment needs review; "دفتر النواقص" shows it. | ☐ Pass ☐ Fail | |
| D4 | "التالف": record 1 damaged unit with a reason. | Stock −1; loss recorded. | ☐ Pass ☐ Fail | |
| ★ D5 | Open /sales and /cash directly. | "غير مصرح". | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

