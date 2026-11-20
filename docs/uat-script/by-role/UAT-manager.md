# UAT — Manager (المدير)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

15 steps, 6 blocking (★)

## C. Manager — buying and approvals

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ C1 | Sign in as Manager. Open /audit and /transactions. | "غير مصرح" for both (owner and accountant only). | ☐ Pass ☐ Fail | |
| ★ C2 | "طلبات الشراء" → "+ طلبية جديدة": supplier TEST مورد, charger, qty 10, cost 200. Press "اعتماد". | Status "بانتظار موافقة المالك". A manager cannot approve their own order. | ☐ Pass ☐ Fail | |
| C3 | Try to send the order to the supplier. | Not possible before approval. | ☐ Pass ☐ Fail | |
| C5 | (Manager) open the order → "تأكيد الإرسال للمورد", then receive 6 of 10. | Status "استلام جزئي", 6 of 10 received, remaining 4; stock +6. | ☐ Pass ☐ Fail | |
| C6 | "التوريد والجرد" → "توريد جديد": supplier, invoice number, item qty 5 cost 700, pay 1,000 cash, confirm. | Stock +5, supplier invoice 3,500, supplier balance 2,500. | ☐ Pass ☐ Fail | |
| ★ C7 | "حسابات الموردين": open the supplier → "+ دفعة" (500). | The payment dialog OPENS and saves; balance falls to 2,000. This was the bug fixed in the latest build. | ☐ Pass ☐ Fail | |
| C8 | On the same screen press "+ فاتورة مورد". | The invoice dialog opens. | ☐ Pass ☐ Fail | |
| C9 | "المصروفات" → "+ مصروف جديد": electricity 500, due date in the past. Then pay 200. | Paid 200, remaining 300, status overdue. | ☐ Pass ☐ Fail | |
| C10 | Create an expense above 5,000. | Goes to owner approval; does not post until approved. | ☐ Pass ☐ Fail | |
| C11 | Open "إدارة الفريق" and "الإعدادات". | Both open (manager allowed). | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

