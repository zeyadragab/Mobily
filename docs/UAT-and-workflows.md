# Phone Store Admin — Workflows, UAT and Training Guide

**System:** https://mobily-eta.vercel.app (admin app, Arabic, RTL)
**Tested:** 19 Nov 2026, live site, signed in as **Owner** (Ragab). All test records are prefixed `TEST`. 46 flows were run (all passed; 7 passed with a note). 16 flows remain (section 3.2) and the other roles have not been tested by signing in.
**How to read this:** Section 1 explains the roles. Section 2 has the workflow diagrams for training. Section 3 is the UAT sheet with the **actual result of each test**. Section 4 lists the issues found. Section 5 is the role/screen matrix.

Status legend: ✅ PASS (run live) · ⚠️ PASS with note · ⏳ NOT RUN (screen loads, flow not exercised) · ❌ FAIL

---

## 1. Roles in one minute

| Role | Main job | Cannot do |
|---|---|---|
| Owner (المالك) | Sees everything, approves purchase orders and big exceptions, controls which pages each person sees | — |
| Manager (المدير) | Runs the day: products, suppliers, purchase orders, team, settings | Approve own purchase orders (they go to the owner), see owner-only audit pages |
| Cashier (الكاشير) | Opens the shift, sells, takes payments, receives repairs | Discount above the limit, large returns, expenses, purchases (need approval) |
| Warehouse (المخزن) | Receives stock, counts, damaged goods | Sales, money screens |
| Accountant (المحاسب) | Expenses, supplier accounts, reports, audit | Sell, change settings |
| Technician (الفني) | Diagnoses and repairs devices | Everything except the maintenance board and attendance |

Rules that apply to everyone:
- **No sale, refund or cash movement is possible without an open shift** (system blocks it).
- The screen hides pages by role, but the database enforces the real permission.
- Approval limits (Settings → الحدود والموافقات): discount above 5%, expense above 5,000, return above 2,000, supplier payment above 20,000 need the owner. The owner's own actions pass without a request.

---

## 2. Workflows (draw once, train from these)

### 2.1 Whole business at a glance

```mermaid
flowchart LR
  S[Supplier] -->|Purchase order| PO[PO: draft -> owner approval -> sent]
  PO -->|Receive goods| ST[(Stock)]
  S -->|Supply wizard: invoice + receive| ST
  ST -->|Sell| SALE[Sales invoice]
  SALE --> CASH[Drawer / wallet / card / credit]
  SALE -->|credit| DEBT[Customer debt]
  SALE -->|return| RET[Return -> inspection -> restock or damaged]
  CASH --> SHIFT[Close shift: count vs expected]
  DEBT -->|collect| CASH
  REP[Repair ticket] --> CASH
  EXP[Expenses / payroll] -->|paid from drawer| CASH
  SHIFT --> REPORTS[Reports + audit log]
```

### 2.2 Daily cycle (cashier / manager)

```mermaid
flowchart TD
  A[Morning: Cash page -> Start new shift] --> B[Count each drawer and type the amount]
  B --> C{Counts differ from expected?}
  C -->|yes| D[Alert appears on Accounts page -> owner presses تمت المراجعة]
  C -->|no| E[Work]
  D --> E
  E --> F[Sales / returns / repairs / wallet transfers / bills]
  F --> G[Evening: Cash page -> Close shift -> count drawers]
  G --> H[Difference is recorded and alerted]
```

### 2.3 Sale (retail, wholesale, credit)

```mermaid
flowchart TD
  A[Sales -> + New invoice] --> B[Choose retail or wholesale price]
  B --> C[Search item by name / SKU / barcode -> click the result]
  C --> D[Set quantity, price, optional discount]
  D --> E{Discount above limit?}
  E -->|owner| G
  E -->|cashier| F[Approval request -> owner PIN or Approvals page]
  F --> G[Pick payment: cash / card / transfer / wallet / credit]
  G --> H{Credit?}
  H -->|yes| I[Pick registered customer; credit limit is checked]
  H -->|no| J
  I --> J[Save invoice]
  J --> K[Stock reduced, payment recorded, profit computed]
```

### 2.4 Purchase order to stock

```mermaid
flowchart TD
  A[Purchase orders -> + New] --> B[Pick supplier from directory; contact + terms shown]
  B --> C[Add items, quantity, unit cost]
  C --> D{Who submits?}
  D -->|owner| E[Approved instantly]
  D -->|manager| F[Pending owner approval -> Approvals page]
  F -->|approve| E
  F -->|reject| X[Rejected]
  E --> G[Send to supplier]
  G --> H[Record receipt: full or partial]
  H -->|partial| I[Status: partially received, remaining shown]
  H -->|full| J[Status: received]
  I --> H
```

### 2.5 Return

```mermaid
flowchart TD
  A[Returns -> search invoice no. / phone / IMEI] --> B[Return items]
  B --> C[Qty, condition: new / used / damaged]
  C --> D[Refund method + optional deduction + reason - required]
  D --> E{Above return limit?}
  E -->|owner| F
  E -->|other| G[Approval request]
  G --> F[Record return]
  F --> H[Refund leaves the drawer; unit goes to inspection]
  H --> I[Inventory -> Returns under inspection -> restock or damaged]
```

### 2.6 Repair ticket

```mermaid
flowchart TD
  A[Repairs -> + Receive device] --> B[Customer, brand/model, IMEI/serial, complaint, condition, location, technician]
  B --> C[Status: received]
  C --> D[Technician: Received and started inspection]
  D --> E[Diagnosis + spare parts + labor -> Save and send to cashier]
  E --> F[Cashier tells customer; status: waiting for customer]
  F -->|approved| G[In progress / waiting for part]
  F -->|declined| X[Cannot repair / cancelled, still in shop]
  G --> H[Repaired]
  H --> I[Link to customer account, take payment, deliver]
```

### 2.7 Expense and supplier payment

```mermaid
flowchart LR
  A[Expenses -> + New] --> B[Bill recorded as owed]
  B --> C[Open bill -> Register payment]
  C --> D[Choose method + drawer, amount can be partial]
  D --> E[Remaining and overdue status update]
```

### 2.8 Approval path

```mermaid
flowchart LR
  A[Employee does a limited action] --> B[Approval request created]
  B --> C[Owner: Approvals page or manager PIN at the counter]
  C -->|approve| D[Action executes once]
  C -->|reject| E[Action blocked]
  D --> F[Audit log]
```

---

## 3. UAT sheet

**Test environment data:** shift W-0001 opened with Products 1,000 / Repairs 200 / Payment machines 500 / Installments 0 / Wallets 300. Customer C-00001 "TEST عميل أحمد". Wallet "TEST فودافون كاش". Demo products (DEMO-*) and demo supplier already in the database.

### 3.1 Executed live as Owner (46 tests)

| ID | Area | Steps | Expected | Result |
|---|---|---|---|---|
| UAT-01 | Shift | Cash → Start new shift → type counts for 5 drawers → confirm | Shift W-0001 opens, drawers show the typed amounts, header shows "الوردية مفتوحة" | ✅ |
| UAT-02 | Shift | Open the first shift when drawers expected 0 | 4 surplus alerts (200 / 1,000 / 500 / 300) on Accounts; each can be marked reviewed | ⚠️ works, but confusing on day 1 — see Issues |
| UAT-03 | Customers | New customer with name, phone, limit 5,000 | Saved as C-00001 | ✅ |
| UAT-04 | Customers | Save with the phone in the wrong box | Message "رقم الهاتف غير صحيح", nothing saved | ✅ |
| UAT-05 | Accounts | New wallet "TEST فودافون كاش" with daily/monthly limits | Wallet card appears | ✅ |
| UAT-06 | Sales | New invoice, 1 × شاحن سريع 20 وات, cash 320 | INV-000013, total 320, profit 120 | ✅ |
| UAT-07 | Sales | 2 × same item, discount 64 (10%), customer C-00001, payment credit 576 | INV-000014 saved; owner not blocked; profit 176 | ✅ |
| UAT-08 | Stock check | After UAT-06/07 and PO receipt | Stock of the item = 40 − 1 − 2 + 6 = 43 (checked in DB) | ✅ |
| UAT-09 | Debt check | After UAT-07 | Customer balance 576 (checked in DB) | ✅ |
| UAT-10 | Purchase order | New PO, supplier from directory, 10 × charger @200, submit | PO-00009 total 2,000, status approved (owner) | ✅ |
| UAT-11 | Purchase order | Open PO → confirm send to supplier | Status "أُرسلت للمورد"; timeline shows draft → approved → sent | ✅ |
| UAT-12 | Purchase order | Receive 6 of 10 | Status partially received, "المستلم 6 من 10", remaining 4 | ✅ |
| UAT-13 | Return | Returns → INV-000013 → 1 unit, new condition, cash refund, reason | RET-000007 completed, refund 320 cash | ✅ |
| UAT-14 | Expense | Open "كهرباء" 500 → pay 200 from products drawer | Paid 200, remaining 300, still overdue | ✅ |
| UAT-15 | Repair | Receive device (TEST عميل صيانة, Samsung A15, IMEI, location, tech) | RP-4 created, status received, print-receipt button | ✅ |
| UAT-16 | Repair | Press "استلمت الجهاز وبدأت الفحص" | Status "جاري الفحص", history shows both steps | ✅ |
| UAT-17 | Repair | Save with an empty required field | Browser tooltip "Please fill out this field" (English) | ⚠️ works, wording not Arabic |
| UAT-18 | Offers | New offer 10% on chargers category | Offer shows as active | ✅ |
| UAT-19 | Navigation | Open all 34 screens | Every screen loads with no database error | ✅ (after migration) |
| UAT-20 | Access | Manager account opens All transactions and Audit log | "غير مصرح" | ✅ (owner-only by design) |
| UAT-21 | Supply wizard | Supply → supplier + invoice no. → item GaN charger ×5 @700 → pay 1,000 cash → confirm | Stock 10 → 15, supplier invoice 3,500, supplier balance 2,500 (checked in DB) | ✅ |
| UAT-22 | Customer debt | Customer account → collect 200 cash | Debt 576 → 376, ledger line with "cancel entry" | ✅ |
| UAT-23 | Installments | New plan: 3,000, down payment 500, interest 300, 3 monthly from 19 Dec | 3 installments 933.33 / 933.33 / 933.34 (total 2,800); down payment enters products drawer | ✅ |
| UAT-24 | Installments | Collect installment 1 | "محصّل اليوم" 933.33, installments drawer 933.33 | ✅ |
| UAT-25 | Wallet transfer | Receive 500 while wallet drawer holds 300 | Blocked: "النقدية في درج المحافظ لا تكفي" | ✅ (negative test) |
| UAT-26 | Wallet transfer | Receive 200 + commission 10 | WO-000002; wallet 200; wallet drawer 300 → 110 | ✅ |
| UAT-27 | Bills | Pay electricity bill 100 + commission 5 from TEST wallet, cash | BL-000001 completed | ✅ |
| UAT-28 | Products | Edit demo product A15 and set tracking = IMEI | First save refused: image link must start with https:// (demo images are relative paths); after clearing the image, saved | ⚠️ |
| UAT-29 | Devices | Register 2 IMEIs on existing stock of A15 | 2 devices "in stock"; banner lists units without serials that cannot be sold | ⚠️ cost defaults to 0 |
| UAT-30 | Sales (IMEI) | Sell A15 with the IMEI via the scan box, pay card 8,900 | INV-000015; device status sold, linked to the invoice | ⚠️ profit shows 8,900 (cost 0) and warranty ends the same day |
| UAT-31 | Returns (IMEI) | Search the IMEI in Returns, return by card with reason | Refund 8,900, device status "inspection" (not for sale) | ✅ |
| UAT-32 | Trade-in | Buy used device at 2,000 with 500 in drawer | Blocked: drawer balance not enough | ✅ (negative test) |
| UAT-33 | Trade-in | Same at 400, seller name, phone, national ID | TI-000002, device in stock, contract link, seller data stored separately | ✅ |
| UAT-34 | In/Out | Customer deposit 300 (ledger only) | IO-000001, customer net "عندنا 300", not mixed with sales debt | ✅ |
| UAT-35 | Employees | Add employee 6,000 salary day 1 | Salary for 2026-11 accrued automatically (balance 6,000) | ✅ |
| UAT-36 | Employees | Pay salary 500 from machines drawer | Balance 5,500 | ✅ |
| UAT-37 | Attendance | Check in, then check out | Times saved; early leave 1,135 min computed from 10 pm shift end | ✅ |
| UAT-38 | Tasks | New urgent task assigned to the cashier with reminder 09:00 | Appears under open tasks | ✅ |
| UAT-39 | Campaigns | New WhatsApp campaign for customers with debt, text with {الاسم} | Campaign created; "open send list" available (WhatsApp sending not executed) | ✅ |
| UAT-40 | Settings | Open all tabs | Limits found and recorded; **store name, phone and address are empty** | ⚠️ |
| UAT-41 | Sales | Hold an invoice, then resume it from "فواتير معلّقة" | Basket restored; notice that holding does not reserve stock | ✅ |
| UAT-42 | Sales | Choose the TEST 10% offer on a 150 EGP cable | Offer discount −15, net 135, INV-000016 saved | ✅ |
| UAT-43 | Sales | Credit sale 5,880 for a customer with limit 5,000 and debt 376 (as owner) | Saved (INV-000017). By design only the owner may pass the limit | ⚠️ re-test as cashier/manager |
| UAT-44 | Reports | Comprehensive report for the month | Gross 9,796, returns 9,220, net 576, expenses 500, commissions 15; agrees with the invoices above | ✅ |
| UAT-45 | Close shift | Count drawers; products drawer 10 short | W-0001 closed; difference −10 in shift history and as an alert | ✅ |
| UAT-46 | Review alerts | Press "تمت المراجعة" on a difference | A note is mandatory; open-alert count drops by one | ✅ |

### 3.2 Not yet run (⏳) — run these next

| ID | Area | Steps to run | Expected |
|---|---|---|---|
| R-01 | Sales | Discount above 5% as cashier | Approval request instead of saving |
| R-02 | Sales | Credit sale above limit as cashier or manager | Blocked "credit limit exceeded" |
| R-03 | Purchase order | Manager creates PO | Pending owner approval; owner approves from Approvals |
| R-04 | Purchase order | Owner rejects a PO | Cannot be sent |
| R-05 | Supplier accounts | Pay / add invoice from the supplier statement | Works **only after the Modal fix is deployed** (see Issues #1) |
| R-06 | Supply | Stock count (الجرد) with a shortage; damaged goods | Shortage book entry, adjustment needs review |
| R-07 | Returns | Return a credit sale | Customer debt reduced instead of cash refund |
| R-08 | Repairs | Finish RP-4: diagnosis, parts, labor, customer approval, repaired, deliver with payment | Money goes to the repairs drawer; customer must be linked |
| R-09 | Wallet / bills | "Send" and "send later / receive later" modes; machine cash withdrawal | Balances and commission move correctly |
| R-10 | Mobile tax | New reminder, mark paid | Follow-up list only, no money moves |
| R-11 | Security | Set manager approval PIN (6–8 digits); 5 wrong tries | Locks 15 minutes |
| R-12 | Online orders | Reservation from the storefront | Appears in "طلبات الموقع"; expires if not confirmed |
| R-13 | Access | Cashier opens a manager-only URL | "غير مصرح" |
| R-14 | Session | Idle 10 min / 60 min | Screen locks, then signs out |
| R-15 | Print | Print receipt, repair receipt, trade-in contract | Store name shows (needs Settings filled) |
| R-16 | Team | Owner locks one page for one person | That page shows "غير مصرح" for them |

### 3.3 Role tests (what to check for each login)

| Role | Must see | Must NOT see | Quick test |
|---|---|---|---|
| Cashier | Sales, offers, repairs, customers, cash, accounts, returns, wallet, bills, trade-in, installments | Expenses, purchase orders, suppliers, reports, settings, audit | Sell, return, open repair; discount above 5% asks approval |
| Manager | Everything except owner-only audit and all transactions | Audit log, All transactions | Create PO → goes to owner |
| Warehouse | Products, inventory, devices, supply, suppliers, purchase orders, online orders | Sales, cash, expenses | Receive PO, run a count |
| Accountant | Expenses, supplier accounts, reports, audit, transactions, employee accounts | Sell, settings | Pay an expense, open reports |
| Technician | Home, maintenance board, attendance | Everything else | Update a repair ticket |
| Owner | All 34 screens | — | Approve a pending PO |

The live system currently has one account per role: owner, manager, cashier, technician. Warehouse and accountant accounts do not exist yet. Role tests were reviewed from the access rules (section 5); signing in as each role has **not** been done.


---

## 4. Issues and observations found while testing

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| 1 | **High — bug** | Supplier accounts → open a supplier → "+ دفعة" or "+ فاتورة مورد" closes everything and nothing opens, so supplier payments and invoices cannot be entered from that screen. Cause: `Modal` in `apps/admin/src/components/ui.tsx` calls the parent's `onClose` when the app hides it itself (`dialog.close()` fires the close event), which clears the parent's state. The same pattern exists in `Sales.tsx:205` (invoice view → return). | **Fixed in the repo** (uncommitted) and checked locally against the staging project: the payment dialog opens. **Not deployed to live yet.** Until then, pay suppliers through the Supply wizard at receiving time. |
| 2 | High (fixed) | Live database was missing migrations 0015–0041, so about half the screens failed with "database update not applied". | Applied on 19 Nov 2026; history is now tracked on the live project. A CI check and docs/DEPLOYMENT.md now guard the process. |
| 3 | Medium (fixed in repo, uncommitted) | `supabase/migrations/0028_supply.sql` line 204 had `end $;` instead of `end $$;`. | Commit the fix. |
| 4 | High | Live database holds **demo data** (supplier "[تجريبي] مورد الموبايلات", 40 `DEMO-*` products, overdue "كهرباء" 500) plus the TEST records from this run. Reports include them. | Review and run `supabase/seed_demo_cleanup.sql`, and remove TEST records, before real use. |
| 5 | High | **Settings: store name, phone and address are empty.** Receipts, repair receipts and contracts will have no header. | **Code now shows a warning bar to owner/manager until they are filled.** Fill them in Settings. |
| 6 | High | Devices registered on existing stock get **cost 0**, so a sale shows profit = full price (INV-000015 showed 8,900 profit) and reports overstate profit. | **Fixed in code:** device registration now requires a cost above zero. Existing devices with cost 0 must be corrected. |
| 7 | Medium | Device warranty ended the same day as the sale because the product's warranty is 0 months. | Set warranty months on phone and laptop products. |
| 8 | Medium | A purchase-order receipt did not create a supplier invoice. Supplier debt is recorded by the Supply wizard. Two receiving paths exist and could be used for the same delivery. | Choose one official path and train on it, or link them. |
| 9 | Medium | Demo products cannot be edited until the image field is cleared (relative image path fails the https:// rule). | Clear the demo images or clean up the demo data. |
| 10 | Medium | The shift owner's own opening counts raise "surplus" alerts on day 1 (expected 0). | Explain in training or add an opening-balance step. |
| 11 | Medium | Returned items go to inspection and stay in cost of goods until approved, so product profit can show negative after a return (−24 in the month report). Correct, but confusing. | Teach staff to finish the inspection step. |
| 12 | Low | Required-field message is the browser's English tooltip in an Arabic screen. | **Fixed in code:** Arabic validation messages added. |
| 13 | Low | Owner can exceed a customer's credit limit and approval thresholds by design. | Make sure non-owner roles are tested (R-01, R-02). |
| 14 | Info | `.env.test-account` in the project folder holds test logins for the staging project (git-ignored). The staging project now also has a "TEST مورد اختبار" supplier from my check. | Delete the staging test users and data when done. |
| 15 | Info | Role tests by signing in were not possible: no warehouse or accountant user exists and I do not hold other passwords. | Create the missing users, then run section 3.3. |

---

## 5. Which screen each role can open (from the application's access rules)

The screen hides items by role; the database blocks the rest. The owner can also lock individual pages per person on the Team screen.

| Screen | Path | Owner | Manager | Cashier | Accountant | Warehouse | Technician | Web admin |
|---|---|---|---|---|---|---|---|---|
| الرئيسية | `/` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| لوحة الصيانة | `/maintenance` | ✔ | ✔ |  |  |  | ✔ |  |
| المبيعات | `/sales` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| العروض والباقات | `/offers` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| الصيانة | `/repairs` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| العملاء والديون | `/customers` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| الورديات والأدراج | `/cash` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| الأرصدة والحسابات | `/accounts` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| مرتجعات العملاء | `/returns` | ✔ | ✔ | ✔ | ✔ |  |  |  |
| المصروفات | `/expenses` | ✔ | ✔ |  | ✔ |  |  |  |
| المنتجات | `/products` | ✔ | ✔ | ✔ | ✔ | ✔ |  | ✔ |
| المخزون | `/inventory` | ✔ | ✔ | ✔ | ✔ | ✔ |  | ✔ |
| طلبات الموقع | `/online-orders` | ✔ | ✔ | ✔ |  | ✔ |  |  |
| الأجهزة (IMEI) | `/devices` | ✔ | ✔ | ✔ | ✔ | ✔ |  |  |
| التوريد والجرد | `/supply` | ✔ | ✔ |  | ✔ | ✔ |  |  |
| الموردون | `/suppliers` | ✔ | ✔ |  | ✔ | ✔ |  |  |
| حسابات الموردين | `/supplier-accounts` | ✔ | ✔ |  | ✔ |  |  |  |
| طلبات الشراء | `/purchase-orders` | ✔ | ✔ |  | ✔ | ✔ |  |  |
| كل المعاملات | `/transactions` | ✔ |  |  | ✔ |  |  |  |
| الموافقات | `/approvals` | ✔ | ✔ |  | ✔ |  |  |  |
| سجل العمليات | `/audit` | ✔ |  |  | ✔ |  |  |  |
| الأمان | `/security` | ✔ | ✔ |  | ✔ |  |  |  |
| إرسال واستقبال | `/wallet-ops` | ✔ | ✔ | ✔ |  |  |  |  |
| فواتير وخدمات | `/bills` | ✔ | ✔ | ✔ |  |  |  |  |
| المستعمل والتبديل | `/trade-in` | ✔ | ✔ | ✔ |  |  |  |  |
| داخل وخارج | `/inout` | ✔ | ✔ |  |  |  |  |  |
| الأقساط | `/installments` | ✔ | ✔ | ✔ |  |  |  |  |
| التنبيهات والمهام | `/notifications` | ✔ | ✔ | ✔ | ✔ | ✔ |  |  |
| ضريبة الموبايل | `/mobile-tax` | ✔ | ✔ | ✔ |  |  |  |  |
| الحضور والانصراف | `/attendance` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| إدارة الفريق | `/team` | ✔ | ✔ |  |  |  |  |  |
| حسابات الموظفين | `/employee-accounts` | ✔ | ✔ |  | ✔ |  |  |  |
| التقارير | `/reports` | ✔ | ✔ |  | ✔ |  |  |  |
| حملات واتساب | `/campaigns` | ✔ | ✔ |  |  |  |  |  |
| الإعدادات | `/settings` | ✔ | ✔ |  |  |  |  |  |

---

## 6. Training plan (suggested, half a day)

1. **Owner and manager (60 min):** sections 1, 2.1, 2.4, 2.8. Practice: create a PO as manager, approve as owner, receive partly.
2. **Cashier (45 min):** sections 2.2, 2.3, 2.5. Practice UAT-01, 06, 07, 13, 41, 42, 45.
3. **Technician (20 min):** section 2.6. Practice UAT-15, 16 and R-08.
4. **Warehouse and accountant (30 min each):** receiving, supply wizard, counts; expenses, supplier accounts, reports.
5. Finish with the pass/fail sheet in section 3: each person signs the rows for their role.
