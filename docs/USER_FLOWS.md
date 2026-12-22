# User Flows and Page Inventory

> **Changed on 2026-12-23 ([DECISIONS](DECISIONS.md) D-027):** there is one role, seller, with every permission, and no stock keeping. Read other roles (owner, manager, cashier, warehouse) as "seller", and skip the parts about roles, receiving, transfers, balances and low stock.

Requirement IDs refer to [PRD.md](PRD.md). "Fail:" lines are the failure paths that must be handled and tested.

## 1. Owner onboarding (A-2)

1. Landing → "Ro'yxatdan o'tish" → email, password, store name, store slug (suggested from name, editable), first branch name.
2. Server, one transaction: user, tenant, branch, owner membership, default roles, counters, audit event.
3. Verification email sent; owner lands on an onboarding checklist: add staff, add products, set rounding unit and agreement template, optional demo data.

Fail: slug taken → suggest alternatives. Email already registered → generic message ("check your email") to avoid enumeration. Email provider down → account created, banner "verification email not sent, retry".

## 2. Staff invitation (role/branch change)

1. Owner/manager → Staff → Add: name, phone (login), roles, branches, temporary password.
2. Staff signs in and must set a new password.
3. Role or branch change applies on the next request (permissions are read from the database each request). Removing a member revokes their sessions.

Fail: manager tries to grant Owner or a branch they do not manage → 403. Phone already a member of this tenant → error.

## 3. Receiving stock (C-4)

1. Warehouse → Receiving → branch, supplier note, lines: variant, qty, unit cost; for serialized products scan/enter IMEI or serial per unit.
2. Server validates IMEI (Luhn, uniqueness in tenant), creates units, movements, balances.

Fail: duplicate IMEI → line rejected with the existing unit's status and branch. Invalid Luhn → field error.

## 4. Stock transfer (C-5)

Branch A sends (units → `in_transit`) → Branch B receives (units → `in_stock` at B). Partial receipt: missing units stay `in_transit` and appear on an exception list for the manager.

## 5. Cash sale (E-1…E-4)

1. Seller → POS: search/scan → cart → optional customer → "Naqd".
2. Choose method(s), amount tendered; change shown.
3. Server transaction: re-check stock/units, prices, discount limit, permission, open cash session (for cash) → sale `completed`, movements, cash movement, receipt number, audit.

Fail: unit sold seconds earlier by another seller → "this unit is no longer available", cart kept. Discount above limit → asks a manager to approve (manager signs in on the same device for that action only; audited). Network retry → idempotency key returns the first result.

## 6. Installment sale (E-3, F-1…F-8)

1. Seller → POS → cart → customer (required; create with duplicate check) → "Nasiya".
2. Enter markup, down payment, `n`, first due date. Server returns the schedule preview.
3. Disclosure panel: cash price, markup, total, overpayment (amount, %), down payment, schedule — same font size. PQ-294 warnings shown if any; seller ticks "warning explained to customer".
4. Print agreement → customer signs paper → seller marks "customer acknowledged" → agreement `active`.
5. Down payment recorded as the first payment (cashier or seller with permission); receipt and portal QR printed.

Fail: customer leaves before signing → agreement stays `pending_acknowledgement`, units stay reserved until the sale is cancelled. Mode "block" and `n` > 12 → cannot proceed. Down payment > total → validation error.

## 7. Recording a payment (G-1…G-6)

1. Cashier → Payments → find customer/agreement (name, phone, agreement number, scan receipt QR).
2. Screen shows schedule, overdue amount, remaining balance.
3. Enter amount and method → preview allocation (oldest first, credit if excess) → confirm.
4. Receipt with remaining balance.

Fail: no open cash session for cash → prompt to open one. Double click / retry → same payment returned (idempotency). Amount ≤ 0 → validation error.

## 8. Reversal and refund (G-4, G-5, G-7)

Manager → payment → "Bekor qilish (storno)" → reason → confirm → reversal record; schedule statuses recompute. Refund of customer credit → amount ≤ credit balance → refund record and cash movement.

## 9. Return (E-6)

- Cash sale, one line returned: return document, unit back `in_stock` (or `returned_defective`), refund.
- Installment sale returned: agreement cancelled via reversal records; amounts already paid become customer credit, then refunded or kept as credit per manager choice.

## 10. Customer merge (D-3)

Manager opens duplicate pair → side-by-side view → chooses surviving profile → confirm. Agreements, payments, credit and portal tokens move; merged profile tombstoned; audit with both IDs.

## 11. Customer portal (H-1…H-4)

Scan QR on receipt → enter last 4 phone digits → overview: remaining balance, next due date and amount, agreements → schedule → payments and receipts → store contacts.

Fail: wrong digits 5 times → token locked for 15 minutes. Revoked token → "ask the store for a new link". No other customer data is ever reachable by changing IDs.

## 12. Cash session close (G-8)

Cashier → Close session → count cash → system shows expected vs counted → difference with comment → closed; difference notifies manager.

---

## Page inventory and routes

| Route | Audience | Purpose |
|---|---|---|
| `/` , `/pricing` | Public | Marketing, plans |
| `/sign-up`, `/sign-in`, `/reset-password` | Public | Auth |
| `/s/{slug}` , `/s/{slug}/p/{product}` | Public | Store storefront |
| `/p/{token}` | Customer | Portal entry (token + phone check) |
| `/portal` … | Customer | Overview, agreements, schedule, payments |
| `/app/{slug}` | Staff | Overview dashboard |
| `/app/{slug}/pos` | Seller | POS |
| `/app/{slug}/agreements`, `/[id]` | Staff | Installment agreements |
| `/app/{slug}/payments`, `/cash` | Cashier | Payments, cash sessions, reconciliation |
| `/app/{slug}/customers`, `/[id]` | Staff | CRM |
| `/app/{slug}/products`, `/inventory`, `/transfers` | Staff | Catalog, stock |
| `/app/{slug}/reports` | Owner/manager/cashier | Reports, export |
| `/app/{slug}/notifications` | Staff | In-app notifications |
| `/app/{slug}/settings/*` | Owner/manager | Store, branches, staff, roles, templates, rules, billing |
| `/platform/*` | Super admin | Tenants, plans, platform settings |

Navigation shows only sections the member has permissions for. Seller default landing: POS. Cashier default landing: Payments.

## Responsive notes

- Phone (≥ 360 px): bottom navigation for POS / Payments / Customers / More; tables become cards; disclosure panel stacks.
- Tablet: POS uses two columns (search results, cart).
- Desktop: keyboard shortcuts — `/` search, `N` new sale, `T` payment, `M` new customer.
