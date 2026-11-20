# UAT — Technician (الفني)

https://mobily-eta.vercel.app · 1.0 · 20 Nov 2026

10 steps, 5 blocking (★)

## F. Technician

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ F1 | Sign in as Technician. Look at the menu. | Only الرئيسية, لوحة الصيانة, الحضور والانصراف. | ☐ Pass ☐ Fail | |
| F2 | Open the repair RP-n from B14 → "استلمت الجهاز وبدأت الفحص". | Status "جاري الفحص". | ☐ Pass ☐ Fail | |
| F3 | Add diagnosis, one part, labor 100 → "حفظ وإرسال للكاشير". | Total for the customer = parts + labor; waits for the cashier. | ☐ Pass ☐ Fail | |
| F4 | "الحضور والانصراف": check in, later check out. | Times saved; late/early computed from the 10:00–22:00 shift. | ☐ Pass ☐ Fail | |
| ★ F5 | Open /sales directly. | "غير مصرح". | ☐ Pass ☐ Fail | |

## H. Security checks (any role)

| ID | Do this | Expected | Result | Notes |
|---|---|---|---|---|
| ★ H1 | On the login page type a wrong password 3 times. | An error each time; no account detail leaked. | ☐ Pass ☐ Fail | |
| H2 | Leave a signed-in page idle for the screen-lock time (default 10 minutes). | The screen locks; unlocking needs the password. | ☐ Pass ☐ Fail | |
| ★ H3 | After signing out press the browser Back button. | No pages are visible; the login page shows. | ☐ Pass ☐ Fail | |
| ★ H4 | Open https://mobily-eta.vercel.app/.env and /.git/config. | The app page or a 404, never file contents. | ☐ Pass ☐ Fail | |
| H5 | Leave a required field empty on any form and save. | The message is in Arabic ("من فضلك املأ هذا الحقل"). | ☐ Pass ☐ Fail | |

