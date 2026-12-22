# Test Plan

> **Changed on 2026-12-23 ([DECISIONS](DECISIONS.md) D-027):** there is one role, seller, with every permission, and no stock keeping. Read other roles (owner, manager, cashier, warehouse) as "seller", and skip the parts about roles, receiving, transfers, balances and low stock.

Status: proposed, 2026-12-21. Requirement IDs from [PRD.md](PRD.md). Algorithms from [DATA_MODEL.md](DATA_MODEL.md).

## Layers

| Layer | Tool | Runs against | When |
|---|---|---|---|
| Unit | Vitest | Pure functions (`lib/money`, `lib/dates`, schedule, allocation, permissions, state machines) | Every commit |
| Integration | Vitest | Real PostgreSQL (local PG 18; CI service container) with migrations + RLS applied, app role | Every commit |
| E2E | Playwright | Running app + seeded database | Every PR; full suite before release |
| Accessibility | Playwright + axe (dependency to be reviewed in Phase 12) / manual keyboard pass | Key pages | Each UI slice |
| Static | `tsc --noEmit`, ESLint, `npm audit` | Repo | Every commit |

No mocks of the database in integration tests. Clock is injected (`adapters/clock`) so date tests are deterministic.

## Financial invariants

Each invariant has at least one integration test that tries to break it.

| # | Invariant | Test idea |
|---|---|---|
| FI-1 | Σ schedule amounts = financed | Property test over random F, n, u; DB trigger rejects tampered insert |
| FI-2 | down payment + financed = total; total = cash price + markup | CHECK constraint violation test |
| FI-3 | Σ allocations of a payment ≤ payment amount | Concurrent allocations on the same payment |
| FI-4 | Item `paid` only if net allocated ≥ amount | Partial then reversal → status back to partially paid/overdue |
| FI-5 | Reversed payments excluded from net collections; reversal row exists | Collections report before/after reversal |
| FI-6 | Overpayment never disappears | Pay more than remaining → credit balance = excess; refund ≤ credit |
| FI-7 | Sale + stock + cash + agreement commit together or not at all | Inject failure after stock update → nothing persisted |
| FI-8 | Same idempotency key → one financial effect | Parallel duplicate requests for sale and payment |
| FI-9 | Cancel/return creates reversals; nothing deleted | Row counts of append-only tables never decrease |
| FI-10 | Tenant and branch boundaries on every read/write | Matrix test: tenant A session × every service function × tenant B IDs → not found / forbidden |

## Edge cases (master prompt 6.4)

| Case | Expected |
|---|---|
| Zero down payment | financed = total; schedule n items |
| Full down payment | F = 0 → no agreement, sale paid |
| n = 1 and n = 12, n = 13 | 13 → warning (or block in block mode) |
| Uneven division | last item absorbs remainder (example in DATA_MODEL) |
| F < n·u | unit falls back to 1 |
| F < n | validation error |
| First due 31 Jan | 28/29 Feb, 31 Mar, 30 Apr … |
| First due 29 Feb 2028 | 29 Mar 2028, 28 Feb 2029 |
| Full, partial, early, late, duplicate, reversed, refunded, excess payment | Status and balances per DATA_MODEL derived rules |
| Payment at wrong branch | Reverse + re-record; both audited; branch reports correct |
| Sale cancellation before / after a payment | Before: allowed; after: requires reversal of payments first |
| Return one item of multi-item sale | Only that unit back in stock; refund amount correct |
| Insufficient stock, reserved stock | Rejected with clear error |
| Concurrent sale of the same unit | Exactly one succeeds |
| Transfer in transit | Unit not sellable at either branch |
| Merge customers with agreements | Agreements and credit move; old profile tombstoned |
| Staff removed / role changed with active session | Next request denied / uses new permissions |
| Retried notification | One message per dedupe key |
| Portal token wrong digits ×5, revoked token | Locked 15 min / "ask the store" |
| Tenant A reads/modifies Tenant B | Not found; RLS also blocks raw SQL with A's context |

## Phase 2: staff, roles, branches (implemented)

| Test file | Covers |
|---|---|
| `tests/integration/permission-matrix.test.ts` | Every system role (owner, manager, seller, cashier, warehouse) and one custom role × reading and changing branches and roles, and adding/managing staff; manager limits (cannot grant Owner, cannot manage owners or themself, a branch manager only adds and manages staff inside their branches); custom role grants only within its own permissions; owners cannot reset another owner's email account; audit rows; ids of another tenant return "not found" for branches, roles and memberships |
| `tests/integration/staff-auth.test.ts` | Staff sign-in by store + phone through the `/api/auth` handler: success audited, rate limit 3 per 10 s per IP (then 429), one 401 for unknown store/phone or wrong password; failed `/change-password` keeps `must_change_password`, a successful one clears it; public sign-up and `/update-user` cannot set a username; `/is-username-available` is disabled |
| `tests/unit/permissions.test.ts` | `coversScope`, `canManageMember`, `canAssign`, custom permissions in `permissionsFor` |
| `tests/unit/messages.test.ts` | uz and ru have the same keys; every permission is named; Uzbek text uses ʻ and ʼ |

Phase 2 adds no new tenant table (it uses `branches`, `roles`, `role_permissions`, `memberships`, `membership_roles`, `membership_branches` from Phase 1, which `rls.test.ts` already isolates); the cross-tenant cases above exercise them through the services.

## Phases 3–11: operations (implemented)

| Test file | Covers |
|---|---|
| `tests/unit/finance.test.ts` | Money parsing and integer percentages; Tashkent business day and month-end clamping (31 Jan, 29 Feb); schedule sums to the financed amount, remainder on the last item, unit fallback, F < n refused; zero, partial and full down payment; PQ-294 warnings at 12/13 months, 250 BHM, 50 % annualized markup; oldest-first allocation, overpayment to credit, item status; IMEI Luhn |
| `tests/integration/operations.test.ts` | IMEI check digit and duplicates; one sale per idempotency key; parallel sales never oversell; a serialized unit sells once; discount limit; whole-line returns; schedule with item 0; payments only after confirmation with warnings explained; allocation and credit; reversal with compensating rows; credit refund and overpay refusal; ledger tables reject UPDATE/DELETE; cancellation only while unpaid; payment idempotency; daily notifications and consented reminders once per day; cash close with difference; customer merge; reports equal the ledger, CSV export escapes formulas and needs `export.data`; plan limits; another tenant's and another branch's agreements are invisible; portal phone check, lockout and revoke; storefront only when enabled |
| `tests/integration/permission-matrix.test.ts` | Its tenant is on the unlimited plan so it tests permissions, not plan limits |

Manual browser run (2026-12-22, `npm run dev`, synthetic store): sign-up → products (IMEI and plain) → receive 3 IMEIs and 20 units → customer → open till → cash sale → installment sale found by IMEI with schedule preview and PQ-294 warning → confirmation refused without acknowledgement, then accepted → payment of 1 000 000 split 866 000 / 134 000 → reports, CSV, audit chain (intact), plan usage → storefront on → portal link, wrong digits refused, right digits show the schedule → till closed 10 000 short → owner notified. Russian locale and a 375 px viewport checked on the agreement, contract and POS pages.

## E2E journeys

1. Owner sign-up → onboarding → add branch, seller, cashier.
2. Receive serialized products (IMEI) → cash sale → receipt.
3. Installment sale with disclosure → acknowledgement → down payment.
4. Partial payment → reversal → re-record.
5. Customer portal via token.
6. Seller cannot see costs or reverse payments.
7. Tenant isolation: two tenants in two browser contexts.
8. Mobile viewport (375 px) for POS and portal.

## Verification report template

Filled from real runs only. `Not run` is never replaced with `Pass`.

| Check | Command/tool | Result | Evidence or limitation |
|---|---|---|---|
| Type check | `npm run typecheck` | Not run | |
| Lint | `npm run lint` | Not run | |
| Unit + integration tests | `npm test` (Vitest runs `tests/unit` and `tests/integration` against `nasiya_test`) | Not run | |
| E2E tests | `npm run test:e2e` | Not run | |
| Build | `npm run build` | Not run | |
| Security review | review skill + manual | Not run | |
| Data-residency review | Counsel | Unresolved | G1 |

### Verification report — 2026-12-22, Phases 3–11 (uncommitted work on `platform/foundation`)

| Check | Command/tool | Result | Evidence or limitation |
|---|---|---|---|
| Type check | `npx tsc --noEmit` (= `npm run typecheck`) | Pass | No errors after the last change |
| Lint | `npm run lint` | Pass | 0 errors, 0 warnings |
| Unit + integration tests | `npm test` | Pass | 149/149 in 12 files, against local PostgreSQL 18 (`nasiya_test`, migrations 0000–0005) |
| E2E tests | — | Not run | No Playwright suite yet (D-012); the manual browser run above covers journeys 1–5 and 8 |
| Build | `npm run build` | Pass | Next.js 16.5.3 (Turbopack) |
| Migrations | `npm run db:migrate` | Pass | 0003–0005 applied to the local dev database; not applied to the Render demo |
| Security review | Two review agents (security, money logic) + manual check of every finding | Pass with deferrals | 1 high, 1 medium and the confirmed lows fixed (D-026); deferred items and `npm audit` listed there |
| Data-residency review | Counsel | Unresolved | G1 |
