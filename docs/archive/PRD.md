# Product Requirements (MVP)

> **Changed on 2026-12-23 ([DECISIONS](../DECISIONS.md) D-027, D-029):** a store has one seller who can do everything. There are no roles, staff accounts, branches, cash shifts, stock keeping, storefront, plans or platform administration. Requirements about those parts are history; read every remaining role as "seller".

Status: Phase 0 draft for owner approval, 2026-12-21. Scope source: master prompt Section 4. Decisions: [DECISIONS.md](../DECISIONS.md). Flows: [USER_FLOWS.md](../USER_FLOWS.md). Data: [DATA_MODEL.md](../DATA_MODEL.md).

Requirement IDs (`A-1`, `F-3`, …) are referenced by tests in [TEST_PLAN.md](../TEST_PLAN.md).

## 1. Roles and permissions

A user has one **membership** per tenant. A membership has one or more **roles** and zero or more **branch scopes** (none = all branches). Roles are bundles of code-defined permissions; tenants can create custom roles from the same permissions.

| Permission | Owner | Manager | Seller | Cashier | Warehouse |
|---|:-:|:-:|:-:|:-:|:-:|
| `store.settings`, `billing.manage` | ✓ | | | | |
| `staff.manage` | ✓ | ✓ (own branches, not owners) | | | |
| `product.manage` | ✓ | ✓ | | | |
| `cost.view` (purchase cost, margin) | ✓ | ✓ | | | |
| `inventory.receive/adjust/transfer` | ✓ | ✓ | | | ✓ |
| `customer.create/edit` | ✓ | ✓ | ✓ | ✓ | |
| `customer.merge` | ✓ | ✓ | | | |
| `sale.create` | ✓ | ✓ | ✓ | | |
| `sale.discount` (above tenant limit) | ✓ | ✓ | | | |
| `sale.cancel`, `sale.return` | ✓ | ✓ | | | |
| `agreement.create` | ✓ | ✓ | ✓ | | |
| `agreement.confirm` | ✓ | ✓ | ✓ | | |
| `agreement.cancel` | ✓ | ✓ | | | |
| `payment.record` | ✓ | ✓ | | ✓ | |
| `payment.reverse`, `refund.issue` | ✓ | ✓ | | | |
| `cash_session.open/close` | ✓ | ✓ | | ✓ | |
| `report.view` | ✓ | ✓ | | ✓ (cash only) | |
| `export.data` | ✓ | | | | |
| `audit.view` | ✓ | | | | |

Platform Super Admin is separate (`/platform`), manages tenants/plans, and **cannot** read tenant customer, sale or payment records.

Phase 2 implementation notes (DECISIONS D-018, D-019): branches and custom roles are changed with `store.settings` (owner); `staff.manage` holders read them to assign them. Staff accounts are per store (store + phone + password). A page the member may not open returns 404.

## 2. Functional requirements

### A. Public website and onboarding
- **A-1** Landing page and plan comparison (plan data from the database).
- **A-2** Owner sign-up (email + password, email verification) creates tenant, slug, first branch, owner membership and default roles in one transaction.
- **A-3** Sign-in, sign-out, password recovery (email). Rate-limited; no account enumeration in responses.
- **A-4** Demo tenant with synthetic data, visibly marked "DEMO", resettable.

### B. Dashboard
- **B-1** Cards: cash collected today, sales today (by type), outstanding installment balance, due today, due in next 7 days, overdue (amount and count), low-stock count.
- **B-2** Branch and date filters; branch-scoped users see only their branches.
- **B-3** Every metric has a one-line definition (tooltip). Revenue, cash collected, outstanding balance and gross margin are never mixed.

### C. Catalog and inventory
- **C-1** Categories, brands, products, variants (SKU unique per tenant, barcode, retail price, purchase cost, active flag, images).
- **C-2** Optional attributes per product: model, colour, storage, warranty months; `is_serialized` products track individual units.
- **C-3** Unit identifiers: IMEI (15 digits, Luhn check), second IMEI, serial number. IMEI unique per tenant.
- **C-4** Stock per branch changes only through movements: receive, adjust (with reason), reserve, release, sale, return, transfer out/in.
- **C-5** Transfer between branches has two steps (sent, received); units in transit are not sellable.
- **C-6** Low-stock threshold per variant per branch.

### D. Customers
- **D-1** Profile: full name, primary phone, optional second phone, optional address, notes (staff-only), communication consent per channel.
- **D-2** Duplicate warning on create/edit (same phone; similar name + phone suffix). No automatic merge.
- **D-3** Merge by `customer.merge` holder: agreements, payments and credit move to the surviving profile; the merged profile becomes a tombstone; audited.
- **D-4** No passport scans, ID numbers or biometric data by default.
- **D-5** Phone numbers are masked in lists for roles without `customer.edit`.

### E. POS and sales
- **E-1** Search by name, SKU, barcode, IMEI/serial.
- **E-2** Cart: quantities (serialized items always qty 1 with a chosen unit), line discount, cart discount; discounts above a tenant limit need `sale.discount`.
- **E-3** Two completion paths: cash sale (payment methods: cash, card terminal, bank transfer — recorded manually) and installment sale (goes to F).
- **E-4** Completion re-validates stock, prices, permissions and branch on the server and commits sale, stock movements, cash movement and (if any) agreement in one transaction.
- **E-5** States: `draft → completed → (partially_returned | returned)`; `draft → cancelled`; `completed → cancelled` by `sale.cancel` via reversal records; if installment payments were already received, they must be reversed (or turned into customer credit) first.
- **E-6** Returns of individual lines create a return document, stock movement back in, and a refund or agreement adjustment.
- **E-7** Each sale gets a per-tenant sequential number.

### F. Installment agreements
- **F-1** Created from a completed installment sale. Inputs: cash price (sale total), markup amount (≥ 0), down payment (0 … total), number of installments `n`, frequency (monthly in MVP), first due date.
- **F-2** Server computes schedule ([DATA_MODEL.md](../DATA_MODEL.md#schedule-algorithm)); `Σ installments = financed`; `down payment + financed = total`. A down payment equal to the total creates no agreement (the sale is simply paid); financed amounts below `n` UZS are rejected.
- **F-3** Before confirmation the screen and the printed agreement show, in the same font size: cash price, markup, total, overpayment (amount and %), down payment, schedule (dates and amounts).
- **F-4** PQ-294 checks, configurable per tenant, default **warning**: `n` > 12 months; price > 250 × BHM (BHM value in platform settings); annualized markup above threshold (default 50%). Warnings require explicit acknowledgement and are audited.
- **F-5** Early repayment (full or partial) is always allowed with no penalty.
- **F-6** States: `draft → pending_acknowledgement → active → completed`; `active → overdue` (derived), `active/overdue → disputed`, `draft/pending → cancelled`, `active → cancelled` only through sale return/cancellation with reversal records.
- **F-7** On confirmation the exact terms are stored as an immutable snapshot with a hash and the template version. Financial terms of a confirmed agreement are never changed; a correction is cancel-and-replace.
- **F-8** Agreement document generated from an owner-approved template (print stylesheet / browser PDF). It does not claim to be an electronic signature.

### G. Payments and receipts
- **G-1** Record full or partial payment: amount, method, branch, cashier, received-at, reference, note. Requires an idempotency key.
- **G-2** Cash payments require an open cash session of the cashier at that branch.
- **G-3** Allocation: oldest unpaid installment first. Excess becomes customer credit.
- **G-4** Customer credit can be allocated to an agreement or refunded (`refund.issue`).
- **G-5** Reversal by `payment.reverse` with a reason; creates a reversal record; allocations of that payment stop counting.
- **G-6** Receipt (print / view) with number, items or agreement, amount, remaining balance, cashier; labelled "not a fiscal receipt".
- **G-7** Payment recorded at the wrong branch: reverse and re-record at the correct branch (both audited).
- **G-8** Cash session: open with float, close with counted amount; expected vs counted difference is stored.
- **G-9** Reconciliation view: recorded bank/card payments by date and method, with a "matched to statement" flag set manually.

### H. Customer portal
- **H-1** Access per [D-005](../DECISIONS.md#d-005--customer-portal-access-2026-12-21-approved--q4).
- **H-2** Shows store info, confirmed agreements, total/paid/remaining, schedule with status (upcoming, due, paid, partially paid, overdue, reversed, disputed), payments and receipts.
- **H-3** Never shows staff notes, other customers, cost prices or internal labels.
- **H-4** Staff can revoke and re-issue the link.

### Storefront
- **S-1** Optional public catalog at `/s/{slug}`: products, photos, cash price, and for installment offers: markup, total and monthly amount in the same font size.
- **S-2** Contact buttons (phone, Telegram link). No online ordering in MVP.

### I. Notifications
- **I-1** In-app notifications for staff: due today, overdue, low stock, cash-session difference.
- **I-2** Customer reminder rules (e.g. 3 days before, on due date) stored per tenant; delivered only via enabled adapters and only with consent.
- **I-3** Outbox with retries and dedupe key; a failure never changes payments or agreements.
- **I-4** Telegram adapter exists behind a feature flag; off until R4 is closed.

### J. Reports and export
- **J-1** Sales, collections (cash basis), receivables (outstanding), overdue aging (1–7, 8–30, 31+ days), inventory value (at cost), cashier sessions, staff, branch, product.
- **J-2** Each report states its basis (sales / cash / outstanding).
- **J-3** CSV export, `export.data` only, audited. Excel/PDF later.
- **J-4** PQ-294 monitor: quarterly sales turnover and installment share per tenant, with a notice at the thresholds.

### K. Settings and audit
- **K-1** Store profile, branches, staff, roles, numbering prefixes, rounding unit, discount limit, PQ-294 rule mode (warn/block), reminder rules, agreement templates (versioned).
- **K-2** Audit log for actions listed in [SECURITY.md](../SECURITY.md#audit).

### Platform admin
- **P-1** Tenants list (name, plan, status, usage counts), suspend/reactivate.
- **P-2** Plans and limits; manual subscription status in MVP.
- **P-3** Platform settings: BHM value with effective date.

## 3. Non-functional requirements

| Area | Requirement |
|---|---|
| Correctness | Financial invariants in [TEST_PLAN.md](../TEST_PLAN.md#financial-invariants) are automated and must pass |
| Security | Tenant isolation enforced in DB (RLS + composite FKs) and server; see [SECURITY.md](../SECURITY.md) |
| Performance | POS search < 300 ms p95 for 10k variants; sale completion < 1 s p95 (server) |
| Availability | Best effort in pilot; nightly backups; documented restore |
| Accessibility | WCAG 2.2 AA target: labels, keyboard, focus, contrast ≥ 4.5:1 |
| Responsiveness | Usable at 360 px, tablet, laptop |
| i18n | All UI strings in `uz-Latn` and `ru`; numbers grouped with spaces; dates `DD.MM.YYYY` |
| Privacy | Data minimization; synthetic data only until gate G1 |
| Observability | Structured logs without personal data; error tracking without request bodies |

## 4. MVP out of scope

Payment gateways, SMS, e-signature, fiscal integration, credit bureau, identity verification, AI, offline queue, native apps, marketplace, loyalty, supplier procurement, repair/warranty claims, multi-currency.

## 5. Release acceptance (MVP)

1. A new owner can sign up, add a branch, a seller and a cashier, add products with IMEI units, sell for cash, sell on installment, record a partial payment, print a receipt and open the customer portal — in a browser, end to end.
2. All tests in [TEST_PLAN.md](../TEST_PLAN.md) pass, with the results table filled from real runs.
3. Gates G1–G4 in [RISKS_AND_OPEN_QUESTIONS.md](../RISKS_AND_OPEN_QUESTIONS.md) are closed before real customer data.

## 6. Delivery roadmap

Approved in planning (2026-12-21). Each phase is a vertical slice: UI + server + migration + permissions + tests.

| # | Phase | Acceptance | Status |
|---|---|---|---|
| 0 | Docs | signed off | Done (`968665a`) |
| 1 | Foundation (tenancy, RLS, auth, audit chain) | tenant isolation and audit chain tests pass | Done (`7dc7395`) |
| 2 | Staff, roles, branches, invitations | tests per the permission matrix pass | Implemented, not yet committed |
| 3 | Catalog and inventory (IMEI units, receive, transfer, adjust) | no oversell in two parallel sales; stock changes only via movements | |
| 4 | Customer CRM, duplicate detection, merge | merging customers with active agreements is audited | |
| 5 | POS, cash sale, cash shift | sale + stock + cash atomic; idempotency test | |
| 6 | Installment agreement, schedule, PQ-294 safeguards, printable contract | all master prompt §6.3 invariants and §6.4 edge cases tested | |
| 7 | Payments, allocation, receipts, reversal, credit, reconciliation | duplicate, overpayment, reversal and early-payment tests | |
| 8 | Customer portal and mini catalog | foreign token or ID returns 404; price, markup and total in the same font | |
| 9 | Dashboard, reports, CSV export | every metric checked against an SQL test | |
| 10 | In-app notifications, outbox, Telegram adapter behind a flag | a retry sends no duplicate message | |
| 11 | Platform admin, plans, limits | a clear message when a limit is exceeded | |
| 12 | Hardening (a11y, security review, backup restore, full e2e), then Gate B | §12 table filled with real results | |

Later: Payme/Click, local SMS/OTP, E-IMZO, fiscal integration, offline PWA, AI, credit bureau.
