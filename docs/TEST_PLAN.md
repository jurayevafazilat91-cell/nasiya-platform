# Test Plan

> **Changed on 2026-12-23 ([DECISIONS](DECISIONS.md) D-027, D-029):** a store has one seller who can do everything. There are no roles, staff accounts, branches, cash shifts, stock keeping, storefront, plans or platform administration. Requirements and edge cases about those parts are history.

Status: proposed, 2026-12-21. Requirement IDs from [PRD.md](archive/PRD.md). Algorithms from [DATA_MODEL.md](DATA_MODEL.md).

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

## Test files

| Test file | Covers |
|---|---|
| `tests/integration/tenancy.test.ts` | Sign-up creates tenant, slug and membership or nothing; taken slug; one active seller per store, a removed one gets nothing; another tenant and an unknown slug look the same |
| `tests/integration/rls.test.ts` | Rows of the current tenant only, none without a context, no insert, update or reference across tenants, no leak through pooled connections |
| `tests/integration/audit.test.ts` | Append-only, hash chain per tenant, tampering shows |
| `tests/integration/auth.test.ts` | Sign-up, audited sign-ins, rate limit 3 per 10 s |
| `tests/integration/pin.test.ts` | The cabinet's code: no page without it, 15 idle minutes, guesses in parallel, change, emailed link; every page and action asks for it |
| `tests/integration/operations.test.ts` | Product search; IMEI check; a device sold before needs a confirmation; the quarter's turnover and instalment share; one sale and one payment per idempotency key; discount limit; returns; schedule with item 0; payments only after confirmation; allocation, credit, reversal, refund; immutable ledger; cancellation only while unpaid; consented reminders once; customer merge, also at the same moment as a payment, reversal, refund or cancellation; a deleted customer returns with a reopened debt; reports equal the ledger, returned goods off the cash sales, CSV escapes formulas and shows no debt on cancelled agreements; the BHM of the day, read-only for stores; another store's agreements invisible; customer link: phone check, lockout, revoke; start page: empty store, cash in and out, who has to pay |
| `tests/integration/telegram.test.ts` | Bot: encrypted token, foreign and wrong bots refused, webhook secret, signed links that end with a disconnection, "Qarzim", a receipt passed on to the seller (whose, how many a day, no programs), a recorded or reversed payment told once; job: one reminder in the right chat, retry with the sum that is left, paid or stale reminders cancelled, blocked chat and withdrawn token forgotten, one list a day |
| `tests/unit/*.test.ts` | Money, dates, schedule, PQ-294, allocation, IMEI (`finance`); form parsing (`validation`); greeting, day change, chart axis (`dashboard`); same keys and letters in uz and ru (`messages`); the landing page's story adds up (`story`) |

## E2E journeys

1. Sign-up → empty start page → add products.
2. Cash sale with IMEI → receipt → return.
3. Installment sale with disclosure → confirmation → down payment.
4. Payment from the start page and from the agreement → reversal.
5. Customer link: refused without the right digits.
6. Tenant isolation: another store's address → 404.
7. Phone viewport (390 px) and Russian.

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

### Verification report — 2026-12-23, one seller and the new start page (D-029)

| Check | Command/tool | Result | Evidence or limitation |
|---|---|---|---|
| Type check | `npx tsc --noEmit` | Pass | No errors |
| Lint | `npm run lint` | Pass | 0 errors, 0 warnings |
| Unit + integration tests | `npx vitest run` | Pass | 97/97 in 10 files, local PostgreSQL 18, migrations 0000–0007 |
| Build | `npx next build` | Pass | Next.js 16.5.3 |
| Migration 0007 | Run on a restored copy of the dev database | Pass | Money sums, contract hashes and the audit chain are the same before and after |
| E2E journeys 1–7 | Playwright script on a local production build | Pass | Run by hand; no Playwright suite in the repository yet (D-012) |
| Motion | Playwright, animation events | Pass | First opening ends after 0.87 s, later ones are one 0.15 s fade; reduced motion moves nothing |
| Accessibility | axe-core (WCAG 2.2 A and AA rules), 18 pages, desktop and phone | Pass | Automatic rules only; no screen-reader test |
| Data-residency review | Counsel | Unresolved | G1 |
