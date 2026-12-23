# One seller, one dashboard — design (2026-12-23, approved by the owner)

## Why

The owner wants a store panel that a seller understands at a glance: no branches, no roles, no staff
management, few windows, and everything the store can do in the seller's hands. The start page should
answer the question the seller has every morning: *who has to pay me today?*

Owner's answers (2026-12-23): dashboard = "Today's work"; one account per store; no cash shifts; of the
pages outside the panel only the customer's link stays.

## Goals

- Menu of six entries plus settings, instead of ten plus five settings pages.
- Dashboard with today's four figures, the list of who has to pay, the week's sales, latest operations.
- Branches, staff accounts, permissions, cash shifts, plans and platform administration are gone from
  code and from the live tables, not hidden.
- Motion on the dashboard that helps the eye and never delays work.

## Non-goals

- New look: colours, fonts and cards stay (D-027).
- Stock keeping, SMS or Telegram delivery, a staff app.

## Anti-goals (a failure even if it works)

- Losing or changing a past sale, payment, agreement or contract.
- Weakening the isolation between stores (RLS stays as it is).
- Animations a seller has to wait for, many times a day.

## Approaches considered

1. **Remove completely, archive the data (chosen).** Columns and tables leave the live schema and are
   copied to the PostgreSQL schema `archive` (as D-027 did for roles and stock). Most work now, least
   code afterwards; every service gets simpler.
2. Hide the screens only. Quick, but every query keeps joining branches and checking permissions
   nobody can lack; the architecture would not improve.
3. Rewrite the panel from zero. Throws away tested money logic for no gain.

## Pages

| Menu | Holds | Replaces |
|---|---|---|
| Bosh sahifa | dashboard | overview, notifications |
| Sotuv | point of sale | pos |
| Nasiya | agreements, their payments and contract | agreements |
| Mijozlar | customers, customer card, customer link | customers |
| Mahsulotlar | catalogue | products |
| Hisobot | tabs Savdo, To'lovlar, Qarz; CSV | reports, sales list, payments list |
| Sozlamalar (bottom) | one page: store, instalment rules, reminders, password | settings index, store |

Detail pages stay: sale receipt, payment receipt, agreement, contract, customer, product.

Removed: branches, staff, staff sign-in, cash, notifications, plan, audit log page, PQ-294 tab,
`/platform`, `/pricing`, `/suspended`, storefront `/s/{slug}`.

- The audit log is still written for every action and still hash-chained; only its page goes.
- PQ-294 warnings stay in the point of sale, on the agreement and in the CSV; only the count tab goes.
- The BHM value the platform admin used to set becomes a store setting (default 440 000, today's value).

## Dashboard

1. Greeting, date, "Yangi sotuv".
2. Four figures, each opening the list behind it: today's sales (with the change since yesterday),
   collected today, cash today, overdue debt (with the total debt as caption).
   Cash today = cash sales + cash instalment payments − cash returns − cash refunds − cash payments
   reversed today.
3. **Kimdan pul olish kerak.** One row per agreement with money due up to three days ahead: most
   overdue first, then today, then the coming days. Name, phone (tap to call), amount, "3 kun kech" /
   "bugun" / "ertaga", and "To'lov", which opens the payment form in place with the amount filled in.
   The amount is everything due up to today, or the next instalment if nothing is due yet. Eight rows,
   then a link to all. Agreements waiting for confirmation are named above the list, because they take
   no payments yet. When nobody owes anything: a calm "all paid" state.
4. Week of sales, and the five latest operations.

## Motion

Dashboard only; the other store pages stay instant.

- First opening in a browser session: cards enter one after another, figures count up, columns grow.
  Everything is readable from the first frame and finished in under a second.
- Later openings in the same session: a short fade, because the page is opened dozens of times a day.
- Payment form: opens from its row and can be interrupted. Buttons respond to the press.
- Reduced motion: no movement, only fades. No new dependency.

## Data (migration 0007, one transaction)

- `archive` receives copies of: `branches`, `membership_branches`, `cash_sessions`, `cash_movements`,
  `in_app_notifications`, `plans`, `tenant_subscriptions`, `platform_settings`, the branch and
  cash-session ids of every sale, payment, agreement, refund and return, staff logins, tenant status.
- Then the columns `branch_id`, `cash_session_id`, `username`, `must_change_password`, `tenants.status`
  leave the live tables. `audit_logs.branch_id` stays: it is part of the hash chain.
- Memberships: the account that opened the store stays; staff memberships become `removed` and their
  sessions end. A unique index allows one active membership per store.
- Terms snapshots and hashes of past contracts are not touched; an old contract still prints its branch.

## Code

- `server/authz/permissions.ts`, `ensure`, `requirePermission`, `requireAny` go. Access is one rule:
  an active member of this store (`requireMember`), backed by RLS.
- Services `branches`, `cash`, `staff`, `platform` go; the rest lose branch scope and till calls.
- Messages (uz, ru), landing page, README and decisions follow.

## Checks before release

Unit and integration tests; the migration run on a copy of the development database with sums of every
money column compared before and after; Playwright through the main flows on a local production build,
desktop and phone; then push, deploy, and the same flows on the live site.

## Left to the builder

Component structure, exact durations and curves, wording of new messages, order of work.
