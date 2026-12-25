# One Seller, One Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A store panel with one account per store, no branches, roles, shifts or plans, and a dashboard that shows who has to pay today.

**Architecture:** Migration 0007 copies everything that leaves to the `archive` schema and drops it from the live tables. Services take a `Membership` (one active member per store) and rely on RLS; permission and branch code is deleted. The panel shrinks to six menu entries plus one settings page.

**Tech Stack:** Next.js 16.5, React 19, Drizzle 0.45 + PostgreSQL 18 (forced RLS), Better Auth 1.7, next-intl, Tailwind 4, motion 15, vitest 5.

**Spec:** [docs/archive/superpowers/specs/2026-12-23-one-seller-dashboard-design.md](../specs/2026-12-23-one-seller-dashboard-design.md)

## Global Constraints

- No past sale, payment, agreement, refund, return or contract changes; `terms_snapshot` and `terms_hash` are never written.
- `audit_logs.branch_id` stays (it is part of `audit_row_hash`).
- RLS stays forced on every tenant table; the app role gets no access to `archive`.
- No new dependency. Colours, fonts and cards of D-027 stay.
- Every text in uz and ru with equal keys; Uzbek uses ʻ and ʼ.
- Motion on the dashboard only: readable from the first frame, under 1 s, fades only with reduced motion.
- Synthetic data only; no credential in output, commits or screenshots.

## Review Focus

1. A store with several members (staff, or a second email account): the account that opened it stays the only one, whatever the order of rows → Task 1 migration check.
2. A former staff member with an open session: signed out, no store, no error page → Task 1 (sessions) and Task 2 (`getMembership` returns null for `removed`).
3. An old contract has `branch` in its snapshot, a new one has not: both print and both hashes verify → Task 2.
4. More cash went out than came in today: cash today is negative and is shown as such → Task 3.
5. An agreement with several late instalments, partly paid: one row, the whole amount due up to today, days late from the oldest open item → Task 3.

---

### Task 1: Migration 0007 and schema

**Files:** Modify `db/schema/{tenancy,catalog,sales,ledger,platform,auth}.ts`; create `db/migrations/0007_one_seller.sql` + snapshot.

**Produces:** `tenants` without `status`; `memberships{id,tenantId,userId,status}` with unique index `memberships_one_active (tenant_id) where status = 'active'`; `sales`, `payments`, `agreements`, `refunds`, `saleReturns` without `branchId`/`cashSessionId`; indexes `sales_created_idx`, `payments_received_idx`; no `branches`, `membershipBranches`, `cashSessions`, `cashMovements`, `notifications`, `plans`, `subscriptions`, `platformSettings` exports. `tenants.settings.bhm` holds the platform's value.

- [ ] Change the schema files, run `npm run db:generate -- --name one_seller`.
- [ ] Hand-edit the SQL in this order: `NO FORCE` on tables read or updated; copies in `archive` (branch and cash-session ids per record, staff logins, tenant statuses, membership state); copy `bhm_uzs` into `tenants.settings`; members of a suspended store become `suspended`; all but the opening account (`username is null` first, then oldest) become `removed`; end the sessions of staff logins; drop columns; move the eight tables to `archive` with `REVOKE ALL … FROM nasiya_app`; `FORCE` again.
- [ ] Check on a copy: dump the dev database, restore as `nasiya_copy`, compare counts and sums of every money column, `terms_hash` values and `audit_row_hash` before and after. Expected: identical.
- [ ] Apply to dev.

### Task 2: Services, auth and actions without branches, roles, shifts, plans

**Files:** Delete `server/authz/permissions.ts`, `server/services/{branches,cash,staff,platform}.ts`, `tests/unit/permissions.test.ts`, `tests/integration/{permission-matrix,staff-auth}.test.ts`. Rename `server/services/notifications.ts` → `reminders.ts`. Modify the other services, `server/auth/*`, `app/actions.ts`, `lib/{validation,env,auth-client}.ts`, `tests/helpers.ts`, `tests/integration/*`.

**Produces:**
- `type Membership = { tenant: { id: string; name: string; slug: string }; userId: string }`; `getMembership(userId, slug): Promise<Membership | null>`; `createTenantForOwner({ userId, storeName, slug })`.
- `inTenant(actor: Membership, work)`, `audit(tx, actor, { action, objectType, objectId, diff })`; `requireMember(slug)` is the only page guard.
- `completeSale(actor, { customerId?, type, method?, lines, idempotencyKey, terms? })`, `refundCredit(actor, { customerId, amount, method, reason, idempotencyKey })`.
- `StoreSettings` has `bhm: number` (default 440 000), no `storefront`.

- [ ] Tests first in `operations.test.ts`, `tenancy.test.ts`: `getMembership` is null for a removed member; a second active membership in a store fails with 23505; an agreement whose snapshot has `branch` still verifies with `termsHash`; new snapshots have no `branch`; the `bhm` setting drives the `priceCap` warning.
- [ ] Rewrite the services; `npm run typecheck` is clean for `server/`, `lib/`, `tests/` once Task 4 is in.

### Task 3: Data for the dashboard

**Files:** Modify `server/services/reports.ts`, `lib/dashboard.ts`; test `tests/integration/operations.test.ts`, `tests/unit/dashboard.test.ts`.

**Produces:**
- `dashboard(actor)` → `{ today, salesTotal, salesCount, collected, cash, receivable, overdue, overdueAgreements, pendingAgreements, week }`.
- `dueList(actor, limit = 8)` → `{ total: number, items: { id, number, customerId, customerName, phone, amount: bigint, dueDate: string, days: number, disputed: boolean }[] }`; `days` > 0 late, 0 today, < 0 ahead; window `DUE_AHEAD = 3`.

- [ ] Tests: cash today = cash sales + cash payments − cash returns − cash refunds − cash payments reversed today, also when negative; two late instalments with a part payment give one row with the summed rest and the oldest date; an instalment 3 days ahead is listed, 4 days ahead is not; pending, completed and cancelled agreements are not listed.

### Task 4: Panel: menu, reports, settings, removed pages

**Files:** Delete `app/platform`, `app/pricing`, `app/suspended`, `app/s`, `app/(auth)/sign-in/staff`, `app/(auth)/change-password/page.tsx`, `app/app/[slug]/{cash,notifications}`, `settings/{audit,branches,plan,staff,store}`, `components/staff-table.tsx`, `sales/page.tsx`, `payments/page.tsx`. Modify `layout.tsx`, `reports/page.tsx`, `settings/{page,actions}.tsx`, every page that used `requireAny`/`requirePermission`, `messages/{uz,ru}.json`.

**Produces:** `/app/{slug}/reports?tab=sales|payments|debt&from&to&f`; `/app/{slug}/settings` with store, instalment rules, reminders and password.

- [ ] Reports: tab Savdo = totals, days, products, list of sales; To'lovlar = totals by method, filter chips, list with bank reconciliation; Qarz = totals, ageing, late agreements; CSV buttons below.
- [ ] Prune unused message keys; `messages.test.ts` keeps uz = ru.
- [ ] `npm run typecheck && npm run lint && npm test && npm run build` pass. Commit.

### Task 5: Dashboard

**Files:** Modify `app/app/[slug]/page.tsx`; create `app/app/[slug]/due-list.tsx` (client: rows and the payment form in place).

- [ ] Server page: greeting, four figures, due list, week chart, five operations.
- [ ] `DueList` posts through the existing `recordPaymentAction` (receipt opens after the payment, USER_FLOWS 8); one idempotency key per opened form.

### Task 6: Motion (skill `animate`)

**Files:** Modify `app/globals.css`, `app/app/[slug]/page.tsx`, `due-list.tsx`; create `components/first-visit.tsx` only if needed.

- [ ] First opening per browser session (session cookie read on the server, so no flash): staggered cards, counting figures, growing columns; later: short fade. Form height opens and closes interruptibly. Reduced motion: fades.

### Task 7: Words and documents

- [ ] Landing, footer, top bar, metadata without staff, branches, plans, cash shifts.
- [ ] `docs/DECISIONS.md` D-029; README, ARCHITECTURE, DATA_MODEL, SECURITY, USER_FLOWS, TEST_PLAN, PRD notes, `.env.example`; `graphify update .`.

### Task 8: Verification and release

- [ ] Unit, integration, lint, typecheck, build; code review of the whole diff; fix what it finds.
- [ ] Playwright on the local production build: sign-up, product, customer, cash sale, instalment sale, confirm, payment from the dashboard, reverse, return, reports, CSV, settings, password, customer link, old URLs → 404; desktop and phone, reduced motion.
- [ ] Commit, push, deploy on Render, wait for `live`, repeat the flows on the live site.
