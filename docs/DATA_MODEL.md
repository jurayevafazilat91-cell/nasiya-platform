# Data Model

Status: proposed, 2026-12-21. PostgreSQL. Names are `snake_case`; IDs are UUID (v7 preferred for index locality — PostgreSQL 18 has `uuidv7()`; Neon's PostgreSQL 18 availability not verified, otherwise generated in the app). Money is `bigint` whole UZS. Every tenant-owned table has `tenant_id uuid not null`, `created_at timestamptz default now()`.

## Conventions

- **Composite keys for isolation:** each tenant table has `unique (tenant_id, id)`; foreign keys between tenant tables are `(tenant_id, x_id) references x (tenant_id, id)`. A row can never point to another tenant's row.
- **RLS:** `enable` + `force row level security`; policy `using (tenant_id = current_setting('app.tenant_id')::uuid) with check (same)`.
- **Append-only tables** (`inventory_movements`, `payments`, `payment_allocations`, `payment_reversals`, `customer_credit_entries`, `audit_logs`): app role has `INSERT, SELECT` only.
- Soft state changes use status columns plus audit; financial facts are never updated or deleted.

## Tenancy and access

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `tenants` | id, slug, name, status (`active`,`suspended`,`demo`), timezone (`Asia/Tashkent`), currency (`UZS`), settings jsonb | `unique(slug)`; slug `^[a-z0-9-]{3,40}$` |
| `branches` | tenant_id, id, name, address, phone, is_active | `unique(tenant_id, name)` |
| Better Auth tables | `user`, `session`, `account`, `verification` | Managed by the library; not tenant-scoped |
| `memberships` | tenant_id, id, user_id, status (`active`,`suspended`,`removed`), must_change_password | `unique(tenant_id, user_id)` |
| `roles` | tenant_id, id, key, name, is_system | `unique(tenant_id, key)` |
| `role_permissions` | tenant_id, role_id, permission text | PK(role_id, permission); permission ∈ code list |
| `membership_roles` | tenant_id, membership_id, role_id | PK |
| `membership_branches` | tenant_id, membership_id, branch_id | PK; none = all branches |
| `counters` | tenant_id, kind (`sale`,`agreement`,`receipt`,`return`,`transfer`), next_value bigint | PK(tenant_id, kind) |

## Customers

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `customers` | tenant_id, id, full_name, phone_e164, phone2_e164, address, notes, merged_into_id, consent jsonb, created_by | index (tenant_id, phone_e164); trigram index on full_name (`pg_trgm`); `merged_into_id` same tenant |
| `customer_merges` | tenant_id, id, from_customer_id, into_customer_id, actor_id, created_at | audit of merges |

## Catalog and inventory

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `categories`, `brands` | tenant_id, id, name | `unique(tenant_id, name)` |
| `products` | tenant_id, id, name, category_id, brand_id, is_serialized, warranty_months, attributes jsonb, is_active | trigram on name |
| `product_variants` | tenant_id, id, product_id, sku, barcode, attributes jsonb (colour, storage), retail_price bigint, cost bigint, is_active | `unique(tenant_id, sku)`; index (tenant_id, barcode); `retail_price >= 0`, `cost >= 0` |
| `product_images` | tenant_id, id, product_id, object_key, position | |
| `inventory_units` | tenant_id, id, variant_id, branch_id, imei1, imei2, serial, status (`in_stock`,`reserved`,`sold`,`in_transit`,`returned`,`defective`,`written_off`), unit_cost bigint | `unique(tenant_id, imei1)` where imei1 not null; same for imei2, serial; Luhn validated in app |
| `inventory_balances` | tenant_id, branch_id, variant_id, on_hand int, reserved int, low_stock_threshold int | PK(tenant_id, branch_id, variant_id); `on_hand >= 0`, `reserved >= 0`, `reserved <= on_hand` |
| `inventory_movements` | tenant_id, id, branch_id, variant_id, unit_id, kind (`receive`,`adjust`,`reserve`,`release`,`sale`,`return`,`transfer_out`,`transfer_in`), qty int (signed), reason, ref_type, ref_id, actor_id | append-only; index (tenant_id, variant_id, created_at) |
| `transfers` | tenant_id, id, number, from_branch_id, to_branch_id, status (`sent`,`received`,`partially_received`,`cancelled`) | |

## Sales

| Table | Key columns | Constraints / indexes |
|---|---|---|
| `sales` | tenant_id, id, number, branch_id, seller_id, customer_id null, type (`cash`,`installment`), status (`draft`,`completed`,`cancelled`,`partially_returned`,`returned`), subtotal, discount_total, total, idempotency_key, completed_at | `unique(tenant_id, number)`; `unique(tenant_id, idempotency_key)`; `total = subtotal - discount_total`; `total >= 0` |
| `sale_items` | tenant_id, id, sale_id, variant_id, unit_id null, qty, unit_price, discount, line_total | `qty > 0`; `line_total = qty*unit_price - discount`; serialized ⇒ qty = 1 and unit_id not null |
| `returns`, `return_items` | tenant_id, id, sale_id, number, reason, refund_amount; items → sale_item, qty, unit_id | qty ≤ sold − already returned (service check under lock) |

## Installment agreements

| Table | Key columns | Constraints |
|---|---|---|
| `agreement_templates` | tenant_id, id, version, locale, body (markdown with placeholders), approved_by, approved_at | `unique(tenant_id, version, locale)`; immutable once approved |
| `installment_agreements` | tenant_id, id, number, sale_id, customer_id, branch_id, status, cash_price, markup, total, down_payment, financed, installments_count, frequency (`monthly`), first_due_date date, rounding_unit, warnings jsonb, terms_snapshot jsonb, terms_hash, template_id, acknowledged_at, acknowledged_by, cancelled_reason | `unique(tenant_id, sale_id)`; `markup >= 0`; `total = cash_price + markup`; `down_payment between 0 and total`; `financed = total - down_payment`; `installments_count between 1 and 60`; `rounding_unit in (1,100,500,1000,5000,10000)` |
| `installment_schedule_items` | tenant_id, id, agreement_id, seq, due_date date, amount | `unique(agreement_id, seq)`; `amount > 0`; deferred constraint trigger: `Σ amount = financed` per agreement |

Schedule items are inserted only at confirmation and never updated. Paid/overdue status is derived (view `schedule_item_status`).

## Payments and cash

| Table | Key columns | Constraints |
|---|---|---|
| `cash_sessions` | tenant_id, id, branch_id, cashier_id, opened_at, opening_float, closed_at, counted_amount, expected_amount, note | one open session per (branch, cashier): partial unique index where closed_at is null |
| `cash_movements` | tenant_id, id, cash_session_id, kind (`sale`,`payment`,`refund`,`payout`,`deposit`), amount (signed), ref_type, ref_id | append-only |
| `payments` | tenant_id, id, number, branch_id, customer_id, agreement_id null, amount, method (`cash`,`card_terminal`,`bank_transfer`,`other`), received_at, cashier_id, cash_session_id null, reference, note, idempotency_key | `amount > 0`; `unique(tenant_id, idempotency_key)`; cash ⇒ cash_session_id not null |
| `payment_allocations` | tenant_id, id, payment_id, schedule_item_id, amount | `amount > 0`; Σ per payment ≤ payment.amount (service check under lock + test) |
| `payment_reversals` | tenant_id, id, payment_id, reason, actor_id | `unique(payment_id)` |
| `customer_credit_entries` | tenant_id, id, customer_id, amount (signed), kind (`overpayment`,`allocation`,`refund`,`reversal`,`return`), ref_type, ref_id | balance = Σ amount ≥ 0 (service check under lock) |
| `refunds` | tenant_id, id, customer_id, amount, method, cash_session_id, approved_by, reason | `amount > 0` |
| `reconciliation_marks` | tenant_id, payment_id, statement_ref, marked_by, marked_at | PK(payment_id) |

### Derived values

- Net paid of a schedule item = Σ allocations of that item whose payment has no reversal.
- Item status at business date `d` (Tashkent): `paid` if net ≥ amount; `partially_paid` if 0 < net < amount and due_date ≥ d; `overdue` if net < amount and due_date < d; `upcoming`/`due` otherwise.
- Agreement remaining = financed − Σ net paid of its items. Agreement `completed` when remaining = 0.

## Portal, notifications, audit, billing

| Table | Key columns | Constraints |
|---|---|---|
| `portal_tokens` | tenant_id, id, customer_id, token_hash, created_by, revoked_at, failed_attempts, locked_until, last_used_at | `unique(token_hash)` |
| `notification_rules` | tenant_id, id, channel, offset_days, template_key, is_active | |
| `notification_outbox` | tenant_id, id, channel, recipient_ref, template_key, payload jsonb (minimal), dedupe_key, status (`pending`,`sent`,`failed`,`cancelled`), attempts, next_attempt_at | `unique(tenant_id, dedupe_key)` |
| `notification_attempts` | outbox_id, attempted_at, outcome, error_code | |
| `in_app_notifications` | tenant_id, id, membership_id, kind, data jsonb, read_at | |
| `audit_logs` | id bigserial, tenant_id null (platform), actor_user_id, actor_kind, branch_id, action, object_type, object_id, diff jsonb, request_id, created_at, prev_hash, hash | append-only; index (tenant_id, created_at), (tenant_id, object_type, object_id) |
| `plans` | id, key, name, limits jsonb, price_uzs bigint null, is_public | platform table |
| `tenant_subscriptions` | tenant_id, plan_id, status, current_period_end, note | |
| `platform_settings` | key, value jsonb, effective_from | e.g. `bhm_uzs` |
| `documents` | tenant_id, id, kind, object_key, mime, size, sha256 | |

## Schedule algorithm

Inputs: `financed F > 0`, `n ≥ 1`, rounding unit `u`, `first_due_date`. Validation rejects `F < n` (every installment must be ≥ 1 UZS). `F = 0` (full down payment) creates no agreement: the sale is completed as paid.

```
if F < n * u: u = 1
base = floor(F / n / u) * u            -- integer arithmetic on bigint
amount[k] = base               for k = 1 .. n-1
amount[n] = F - base * (n - 1)          -- ≥ base, absorbs remainder
due[k]    = add_months_clamped(first_due_date, k - 1)
add_months_clamped(d, m) = date(year/month of d + m, min(day(d), last_day_of_that_month))
```

Example: F = 10,000,000, n = 3, u = 1,000 → 3,333,000; 3,333,000; 3,334,000.

## Payment allocation algorithm

Under `SELECT … FOR UPDATE` on the agreement:

1. Load items ordered by `due_date, seq` with net paid.
2. For each item with outstanding `o = amount − net`: allocate `min(o, remaining)`.
3. Leftover > 0 → `customer_credit_entries(+leftover, 'overpayment')`.
4. Insert payment, allocations, credit, cash movement, audit in the same transaction.

## Index notes

Main read paths: dashboard by tenant+branch+date (`payments(tenant_id, branch_id, received_at)`, `sales(tenant_id, branch_id, completed_at)`); overdue lists (`installment_schedule_items(tenant_id, due_date)`); POS search (trigram on product name, btree on sku/barcode/imei). Verify with `EXPLAIN` on seeded data (10k variants, 50k items) in Phase 9.
