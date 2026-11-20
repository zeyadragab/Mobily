# UAT — Accountant (المحاسب)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

12 steps, 5 blocking (★)

## E. Accountant

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ E1 | Sign in as Accountant. Look at the menu. | Sees sales, expenses, supplier accounts, all transactions, approvals, audit log, reports, employee accounts. | ☐ Pass ☐ Fail | |
| E2 | Open "كل المعاملات" and "سجل العمليات". | They show the actions from sections A–D with names and times. | ☐ Pass ☐ Fail | |
| ★ E3 | "التقارير" → "التقرير الشامل", period "هذا الشهر". | Totals match the gross sales, returns, expenses and commissions you created. | ☐ Pass ☐ Fail | |
| E4 | "حسابات الموردين": check the balance after C6 and C7. | Invoiced − paid = balance shown. | ☐ Pass ☐ Fail | |
| E5 | Try to create a sales invoice. | No creating allowed, or the server refuses. | ☐ Pass ☐ Fail | |
| E6 | "المصروفات": pay the remaining 300 of the electricity bill. | Status becomes paid. | ☐ Pass ☐ Fail | |

## G. Finish the repair and close the day

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| G6 | (Owner) "إدارة الفريق": lock one page (for example التقارير) for the Accountant. Sign in as Accountant. | Accountant sees "المالك قفل هذه الصفحة على حسابك". | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

