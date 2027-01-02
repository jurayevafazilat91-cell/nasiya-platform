# Decision Log

Each entry: date, decision, alternatives considered, reason, status.
Status values: `Approved` (owner approved), `Default` (from the master prompt, Section 1), `Pending` (needs owner or legal input).

Source of truth for product scope: [`archive/master-prompt.md`](archive/master-prompt.md) (the original brief; later decisions replace it).

---

## D-001 — Product model and boundaries (2026-12-21, Default)

- Multi-tenant B2B SaaS for independent electronics/appliance retailers in Uzbekistan.
- Each tenant may publish its own mini-storefront (catalog) and customer portal. No central marketplace.
- The platform records retailer-managed installment sales. It is not a lender and makes no credit decision, score or eligibility recommendation.
- Responsive web only; no native apps in MVP.
- Languages: Uzbek (Latin) and Russian. Currency: UZS. Business timezone: `Asia/Tashkent` (UTC+5, no DST).

## D-002 — Reuse of the previous repository (2026-12-21, Approved — Q1)

- **Decision:** keep this repository; work on branch `platform/foundation`; first commit (`b3fba2d`) removes the old "Bozor" B2C shop.
- **Alternatives:** new repository; keep old code alongside.
- **Reason:** the old app (Prisma + SQLite, custom JWT sessions, single-store) does not match the approved stack or tenancy model. Its history stays recoverable (`f5e172b`).
- **Kept as lessons, not code:** money formatting without `Intl` (ICU differences break hydration), in-memory rate limit does not work on serverless, Next 16 docs must be read from `node_modules/next/dist/docs/`.

## D-003 — Retailers covered by PQ-294 clause 3(к) (2026-12-21, Approved — Q2)

- **Context:** Presidential Resolution PQ-294 (14.08.2026) requires organizations giving commodity consumer credit with quarterly turnover > 500 mln UZS and installment share ≥ 50% to register with the Central Bank and follow installment-operator requirements (digital identification, credit-bureau exchange, debt-burden limits). See [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md).
- **Decision:** MVP gives all tenants record-keeping, warnings (term, price cap, cost disclosure), a quarterly turnover / installment-share monitor and data export. No debt-to-income calculation, no identity verification service, no credit-bureau integration.
- **Follow-up:** a separate phase after a legal opinion, behind provider adapters.
- **Reason:** keeps the "no credit decision" principle; avoids building regulated features before the law and procedures are final.

## D-004 — Authentication (2026-12-21, Approved — Q3)

- Store owners sign up with email + password. Email verification and password recovery go through a transactional email provider (provider chosen in Phase 1; owner creates the account).
- Staff accounts are created by the owner/manager: phone number as login + password. Staff password reset is done by an authorized owner/manager and is audited.
- Phone OTP sign-in is added later with the SMS adapter.
- Identity/session library: Better Auth (1.7.31 on 2026-12-21). Tenancy, roles, permissions and branch scope live in our own tables, not in the auth library, so authorization logic stays in our code.

## D-005 — Customer portal access (2026-12-21, Approved — Q4)

- Access via QR code / link containing a random 128-bit token. Only a hash of the token is stored. Tokens are revocable and rate-limited.
- Opening the link asks for the last 4 digits of the customer's phone number, then creates a 30-day portal session scoped to that one customer.
- **Reason:** the master prompt asks for short-lived links, but a customer needs access for up to 12 months and SMS/OTP is out of MVP. The long-lived token is bounded by hashing, revocation, rate limits, a second factor and narrow read-only scope.

## D-006 — Hosting region and data (2026-12-21, Approved — Q5)

- Development: local PostgreSQL 18 (already installed on the developer machine).
- Pilot candidate: Vercel (region `fra1`), Neon Postgres `aws-eu-central-1` (Frankfurt), Cloudflare R2 with EU jurisdiction.
- **Gate:** only synthetic data until a qualified Uzbek lawyer signs off [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md). Germany is reported to be on the Cabinet of Ministers adequacy list (secondary source).

## D-007 — Late fees and rounding (2026-12-21, Approved — Q6)

- No automatic penalties or late fees in MVP. PQ-294 caps non-principal payments; automatic penalties would need a legally reviewed formula.
- Installment amounts are rounded down to a tenant-configurable unit (default 1,000 UZS). The final installment absorbs the remainder. If the financed amount is smaller than `n × unit`, the unit falls back to 1 UZS.

## D-008 — Technology stack (2026-12-21, Default, versions checked on npm 2026-12-21)

| Layer | Choice | Note |
|---|---|---|
| Framework | Next.js 16.5.x App Router, React 19.3 | Read bundled Next docs before coding |
| Language | TypeScript strict | |
| UI | Tailwind CSS 4.3, shadcn/ui + Radix | |
| Forms/validation | react-hook-form 7.94 + zod 4.6 | Same schema on client and server |
| Database | PostgreSQL | |
| ORM/migrations | drizzle-orm 0.45 / drizzle-kit 0.31 | Pre-1.0: pin exact versions, review generated SQL |
| Auth | Better Auth 1.7 | Identity and sessions only |
| i18n | next-intl 4.17 | `uz-Latn`, `ru` |
| Charts | recharts 3.11 | |
| Files | Cloudflare R2 via S3 API | |
| Jobs | Vercel Schedules + database outbox | Hobby schedules run at most once per day |
| Tests | Vitest 5, Testing Library, Playwright 1.66, integration tests on real PostgreSQL | |

Versions are re-checked immediately before installation (Phase 1).

## D-009 — Money and dates (2026-12-21, Default)

- Amounts are whole UZS stored as PostgreSQL `BIGINT`; TypeScript `bigint`; serialized as strings in JSON.
- One formatting utility; no floating-point arithmetic on money.
- Business dates (due dates) use the `date` type; instants use `timestamptz` (UTC) and are displayed in `Asia/Tashkent`.
- Monthly due dates anchor to the first due date's day and clamp to month end (31 Jan → 28/29 Feb → 31 Mar).

## D-010 — Payment allocation (2026-12-21, Default)

- Oldest unpaid installment first. Excess becomes unapplied customer credit until allocated or refunded.
- Posted payments are never edited or deleted. A reversal is a separate record; reversed payments are excluded from net collections.
- Payment creation requires an idempotency key, unique per tenant.

## D-011 — Out of scope by choice (2026-12-21, Default)

- Customer scoring, creditworthiness labels, automated approvals.
- Remote device locking / MDM.
- Cross-tenant shared "blacklists" of customers or devices.
- Passport scans, biometric or genetic data.

## D-012 — Toolchain pins and deferrals (2026-12-21, Phase 1)

- ESLint **9.39.5**, not 10: `eslint-plugin-import`, `jsx-a11y` and `react` (via `eslint-config-next` 16.5.3) do not yet accept ESLint 10 as a peer.
- TypeScript **5.9.3**, not 7.x: `typescript-eslint` used by `eslint-config-next` requires `<6.1`.
- Next.js `cacheComponents` stays **off** until features need it; it is opt-in in Next 16.
- Vitest uses Vite's built-in `resolve.tsconfigPaths` (no `vite-tsconfig-paths` plugin).
- Not installed yet, added with the first feature that needs them: react-hook-form, shadcn/ui, Testing Library, Playwright.
- No seed script: Phase 1 has no domain data; local accounts are created through sign-up.

## D-013 — Locale in a cookie, not the URL (2026-12-21, Phase 1)

Replaces "locale in URL prefix" in ARCHITECTURE. `uz` (default) and `ru` are chosen with a header switch and stored in the `locale` cookie; `i18n/request.ts` reads it. Reason: the app is behind sign-in and the public site is a single landing page for now; URL prefixes would double every route without an SEO benefit. Revisit when public storefront pages (`/s/{slug}`) need indexable language versions.

## D-014 — Public slug directory (2026-12-21, Phase 1)

The tenant slug lives in `tenant_slugs(slug, tenant_id)`, not in `tenants`. `tenants` has `FORCE ROW LEVEL SECURITY`, so nothing (not even a `SECURITY DEFINER` function owned by the table owner) can read another tenant's row without that tenant's context. Sign-up must check slug availability and the future storefront must resolve `/s/{slug}` before any tenant context exists. `tenant_slugs` is readable by everyone (slugs are public URLs) and insertable only for the current tenant.

## D-015 — Auth requests go through `/api/auth` (2026-12-21, Phase 1)

Better Auth applies its rate limiter only to HTTP requests through its handler (`onRequest`), not to `auth.api.*` calls made inside server actions. Sign-up, sign-in and password reset therefore call `/api/auth/*` from the browser (`lib/auth-client.ts`). Tenant creation stays a server action that requires the new session. Rate limiting is enabled in every environment with `storage: "database"` (shared across serverless instances); defaults: sign-in/sign-up 3 per 10 s, password-reset requests 3 per 60 s, per client IP (`x-forwarded-for`). Sign-out remains a server action.

## D-016 — Tenant context hides every other tenant (2026-12-21, Phase 1)

Two read policies exist for the moment before a tenant is chosen: a user may see their own memberships and the tenants they belong to. They apply **only when no tenant context is set** (`app_tenant_id() IS NULL`). With a context, exactly one tenant's rows are visible, even to a user who belongs to several. Found in the Phase 1 browser check: without this, the owner of store B could open store A's page (no data beyond A's name was shown, but the membership check passed). Covered by regression tests in `tests/integration/rls.test.ts` and `tenancy.test.ts`.

## D-017 — Local database and roles (2026-12-21, Phase 1)

- Development and tests use a project-local PostgreSQL 18 cluster (`.local/pg`, port 5433) created by `npm run db:local -- init`; an existing PostgreSQL service on the machine is never touched. Generated credentials go only to `.env.local`.
- Two roles: `nasiya_owner` owns the schema and runs migrations; `nasiya_app` (no `BYPASSRLS`, owns nothing) is the only role the app uses. A new table is invisible to the app until a migration grants it.
- Tests reset the `nasiya_test` schema on every run (refused for any database not named `*_test`) and use a superuser connection only to assert what RLS hides.

## D-018 — Staff accounts are per store (2026-12-21, Approved — Phase 2: "Ha, har bir do'konga alohida akkaunt!")

- A staff account belongs to exactly one store. It is created by the owner or a manager (`staff.manage`) with name, phone and a temporary password. "Invitation" in the MVP means exactly this; there are no email invitation links. The same person working in two stores has two accounts.
- Sign-in: store address (slug) + phone + password. The login is the Better Auth `username` plugin's `username` = `{slug}.{phone}`, e.g. `texno-market.998901234567` (phone as 12 digits). It is unique across the platform, so the same phone can be staff in several stores. Checked with Context7 and the installed source (better-auth 1.7.31): `/sign-in/username` falls under the built-in `/sign-in/*` rate-limit rule (3 per 10 s per IP, D-015), and the plugin allows a custom validator and maximum length.
- `auth_user.email` is required by Better Auth, so a staff account gets an undeliverable placeholder `{userId}@staff.invalid` (`.invalid` is a reserved TLD) and `email_verified = true`; staff never use email flows. Owners keep `username = null` and sign in by email (D-004).
- Staff accounts are written by our server (`server/services/staff.ts`) in the same transaction as the membership, roles and branch scope, with the password hashed by Better Auth's own hasher. Public endpoints cannot set a username: a before-hook rejects `username` on `/sign-up/email` and `/update-user`, and `/is-username-available` is disabled (it would reveal which phones are staff of a store).
- An owner/manager password reset sets a new temporary password, revokes the account's sessions and sets `must_change_password`; it is allowed only on this store's staff accounts (username prefixed with the store slug), never on an owner's email account. Because accounts are per store, a reset can never open another store.
- A staff account cannot create a store of its own (it would then be an owner whose password another store's owner can reset).
- `must_change_password`: every store page (`requireMember`) redirects to `/change-password` until the user changes it through `/api/auth/change-password` (rate-limited); an after-hook clears the flag only when that request succeeded.
- Rejected: one global account per phone added to several stores. A reset by one store's owner would change the login used in other stores, so resets, deactivation and later OTP would need cross-store rules. Revisit when phone OTP (SMS adapter) arrives: per-store accounts can keep OTP per store.
- If a store slug is ever made changeable, staff usernames must be rewritten with it.

## D-019 — Authorization rules for staff, roles and branches (2026-12-21, Phase 2)

- `requirePermission(slug, permission, branchId?)` (`server/auth/session.ts`) is called by every store page and server action; services re-check the permission and apply the row rules, so the rules hold for every caller. A missing permission returns **404**, like another tenant's page: Next 16's `forbidden()` still needs the experimental `authInterrupts` flag. Refused form actions show a "no permission" message.
- Branches and custom roles are store settings: changing them needs `store.settings` (owner). Members with `staff.manage` may read both to assign them. The PRD matrix lists no separate branch/role permission; adding one later is a code-only change.
- `staff.manage` row rules (PRD §1 "own branches, not owners"), generalised so no custom role can escalate: an actor may manage a member only if (1) it is not themself, (2) the member's permissions are a subset of the actor's (owners hold `store.settings`, managers do not), and (3) the member's branch scope is covered by the actor's (a branch-limited actor cannot manage or grant "all branches"). The same rules apply to what is granted: roles whose permissions exceed the actor's, or branches outside the actor's scope, are refused. Nobody edits themself, so a store always keeps an owner.
- Deactivating a member sets `memberships.status = 'suspended'` and revokes their sessions; role and branch changes apply on the next request because permissions are read from the database every time.

## D-020 — Render demo deployment (2026-12-21, Approved by the owner: "Shu loyihamni github va renderga hatolarsiz push qilib ber!")

Supersedes D-006's provider choice for the demo only; D-006's region reasoning and the synthetic-data gate stay.

- Public GitHub repository; Render Blueprint (`render.yaml`) deploys branch `platform/foundation` on every push. Frankfurt region, free plans: the web service sleeps after 15 minutes idle, and the free database expires 30 days after creation (deleted 14 days later). Owner chose free and public.
- Database: Render's default user owns the schema and runs migrations; `scripts/render-start.ts` creates the restricted `nasiya_app` role (password generated by Render) and starts Next as that role. The database accepts private-network connections only.
- shortcut: the owner's connection string is in the web service environment (removed from the Next process), so a compromise of the start process exposes it; move migrations to CI with a separate secret before real data.
- shortcut: no email provider, so `AUTH_EMAIL_VERIFICATION=off` on Render: owners sign up without verifying their email, and email password reset does not deliver. Add a provider and remove the flag before real data (G1).
- **Synthetic data only.** The site is public, so anyone with the link can sign up; nothing real may be entered until G1 closes.

## D-021 — Reports: `report.full` next to `report.view` (2026-12-22, Phases 9–12)

- The PRD matrix limits the cashier to "cash reports only" while owners and managers see everything. `report.view` (cashier) now opens only the collections report of the member's branches; the new permission `report.full` (owner, manager) opens every report tab, the store dashboard figures and gross margin. Cost and margin still also need `cost.view` where the PRD lists it.
- CSV export (`/app/{slug}/reports/export`) needs `export.data`; every export writes an `export.csv` audit row with the kind, range and row count. Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets do not run them.
- Reconciliation (marking payments as seen on the bank statement) uses `payment.reverse`: it is a finance control, held by the same people who may undo a payment.

## D-022 — Which till a cash movement goes to (2026-12-22, Phase 5)

- A cash sale, a cash payment, a cash refund or a cash return goes to the actor's own open session at that branch; if the actor has none, to the branch's most recently opened session. No open session at the branch → `noCashSession`: cash is never recorded outside a till. Card and transfer payments need no session.
- Expected cash = opening float + movements; closing records the counted amount and the difference, audits it, and notifies `staff.manage` members of the branch when it is not zero. One open session per cashier and branch (unique index).

## D-023 — Agreements, returns and cancellation (2026-12-22, Phases 5–7)

- The down payment is schedule item 0, due on the sale date, and is paid at the till in the same transaction as the sale (`{idempotencyKey}-down`). The agreement stays `pending` until a member with `agreement.confirm` confirms it; with PQ-294 warnings the confirmation must state that they were explained to the customer (audited with the warning list). Confirmed terms never change: the contract prints from `terms_snapshot`, and `terms_hash` (SHA-256 of the snapshot serialized with keys sorted at every level, so it can be recomputed from the stored `jsonb`) is shown on the agreement.
- Returns are whole sale lines of cash sales; the money comes from the till. An installment sale is not returned but cancelled, and only while nothing is paid: to cancel after a down payment, reverse that payment first (the cash goes back through the till), then cancel. Stock and serialized units go back to the branch.
- Payments are allocated oldest item first (D-010); what is left becomes customer credit, which can pay later items (`credit` method) or be refunded (`refund.issue`). A reversal is a new negative record; it is refused when the credit it created has already been spent.

## D-024 — Platform administration (2026-12-22, Phase 11)

- Platform admins are the emails in `PLATFORM_ADMIN_EMAILS`; there is no admin role in the database, so a database compromise cannot grant it. `/platform` and its actions return 404 to everyone else.
- Admins set a tenant's status (`suspended` sends its members to `/suspended`; data is kept), its subscription (plan, status, period end), the plan catalogue (limits, price, public flag) and the BHM value used by the PQ-294 price check. A tenant without a subscription is on `starter`. Plan limits (branches, staff, products) are checked inside the transaction that adds the row (`planLimit`). Billing is manual in the MVP; `/pricing` lists the public plans.

## D-025 — Customer portal, storefront, reminders and the daily job (2026-12-22, Phases 8 and 10)

- Portal: staff issue a link `/p/{slug}/{token}` (16 random bytes; only the SHA-256 is stored; issuing revokes older links; shown once). Opening it asks for the last four digits of the customer's phone; every fifth miss locks the link for 15 minutes and the twentieth revokes it (misses are not reset by a lock, so the 10 000 possible digits cannot be walked through). A suspended store's portal is closed. Merging customers revokes the merged profile's links. Success sets an HMAC-signed, httpOnly, `SameSite=Lax` cookie scoped to `/p/{slug}` for 30 days. Portal pages are `noindex` and send no referrer, so the token does not leak to other sites. The portal shows only that customer's agreements, schedule and payments.
- Storefront `/s/{slug}`: off by default; when the owner turns it on it lists active products with price and in-stock / out-of-stock only (no quantities, no costs).
- `POST /api/jobs/daily` with `Authorization: Bearer $CRON_SECRET` (compared as SHA-256 digests with `timingSafeEqual`; without the variable the route is 404) runs, per tenant: staff notifications (due today, overdue, low stock) with per-day dedupe keys, and customer reminders (1 day before, on the day, 1 and 7 days late) into the outbox, Uzbek only, only for customers with consent, not for disputed agreements, and only when the store turned reminders on.
- shortcut: the outbox is delivered only in development (files in `.local/outbox`). A real channel needs a Telegram bot with customer chat linking or an SMS provider, plus counsel review of reminder texts (R4); until then production keeps messages queued.

## D-026 — Review fixes for Phases 3–11 (2026-12-22, Phase 12)

Two independent reviews (security, money logic) of the uncommitted Phases 3–11 work; every finding was checked in the code first.

- Platform admin needs a **verified** email in `PLATFORM_ADMIN_EMAILS`: where verification is off (the Render demo), anyone could otherwise sign up with an admin's address first.
- Sending a serialized unit on a transfer is a conditional update (`in_stock` at the sending branch), so a sale or a second transfer that committed first wins; the unit can no longer come back as stock after being sold.
- Receiving units checks every code against `imei1`, `imei2` and `serial` of all units (the unique indexes are per column), under a per-tenant lock.
- A fully discounted sale (total 0) completes without a till movement (the till refuses zero amounts).
- Collections count a payment on the day it was received and its reversal on the day it was reversed, as the till does: past days' reports never change. Total = received − reversed (both without payments from credit). The dashboard's "collected today" follows the same rule.
- Credit refunds take an idempotency key like payments (migration `0005`; FI-8).
- Branch scope also on CSV exports and on the customer card (sales and agreements); a seller limited to their own sales cannot open another seller's sale by id.
- Small: the "active" agreement filter no longer lists overdue ones; the payments list total leaves out payments from credit; report date ranges are clamped to one year.
- Deferred, with reasons:
  - Receiving non-serialized stock has no idempotency key: the submit button is disabled while pending, a double booking is visible in the movement history and is corrected with an audited count adjustment. Add a key if stores report it.
  - `tenants.status` stays updatable by the app role: platform administration writes it through the same role. Server code keeps owners from changing it; a separate platform role would allow a column grant.
  - Portal links have no fixed expiry; staff revoke them, issuing a new link revokes the old one, and 20 misses revoke it.
  - `npm audit` reports 4 moderate findings, all one advisory: old esbuild (via `@esbuild-kit`, pulled in by `drizzle-kit`, which `better-auth` also depends on). It concerns esbuild's development server (`serve`), which neither the app nor the build runs; `npm audit fix --force` would downgrade `drizzle-kit`. Revisit when `drizzle-kit` drops `@esbuild-kit`.

## D-027 — One role, no stock keeping, new design (2026-12-23, requested by the owner: "Loyihadan ombor va hamma rollarni olib tashla faqat sotuvchi roli qolsin!")

Replaces the role model of D-019, the stock parts of D-026 and `report.full` of D-021; those entries stay as history.

- **One role: seller.** Every active member has the same permission set (`SELLER` in `server/authz/permissions.ts`); services still check a named permission, so a second role can come back without touching them. The set covers settings, staff, reports, refunds and reversals: whoever can sign in to a store can do everything in it. Branch scope still applies.
- Guard rails that remain: nobody manages their own account or the email account that created the store; the store's discount limit (Settings → Store, 5% by default) now applies to everyone, because nobody is left to approve an exception.
- **No stock.** The catalogue is products, variants and prices. For a serialized product the seller types the IMEI / serial number at the till; a 15-digit number must pass the IMEI check digit, and it is stored on `sale_items.serial` (receipt, contract). Consequence: nothing blocks selling what is not on the shelf. A serial number that an earlier sale still holds (not returned, not cancelled) is refused until the seller confirms that the device came back (since 2026-12-29); a hard stop would make a phone taken back from a debtor unsellable, because a paid instalment sale can be neither returned nor cancelled.
- **Nothing was dropped.** Migration `0006` moves the role and stock tables to the PostgreSQL schema `archive`, which the app role cannot read, and copies the IMEI of past sales to their lines. Going back means moving the tables again and restoring the code.
- **Design.** The landing page and every internal page follow the owner's reference (dribbble.com/shots/26991020): near-black canvas, violet accent, top-lit cards, Host Grotesk + Red Hat Display, Onest for Cyrillic. Words, brand and icons are ours; the reference's customer logos, reviews and statistics are left out, because we have none that are real.

## D-028 — 3D agreement story and closing of the landing page (2026-12-23, requested by the owner)

- **Why.** The landing page showed every part of the product except nasiya itself. The new section `#how` tells one agreement along the scroll: 4 890 000 = 690 000 first payment + 12 × 350 000, month 5 is late, the balance ends at 0. The figures live in `lib/story.ts` and a unit test keeps them adding up.
- **New dependencies**, landing page only: `three` (the phone and the twelve payments) and `gsap` with ScrollTrigger (ties the timeline to the scroll position). About 190 KB compressed, fetched after the first scroll, so the first load does not pay for it. The store (`/app`) loads neither.
- **It works without WebGL** (2026-12-23, reported by the owner: Chrome turns WebGL off for itself after its graphics process has crashed a few times). The same story then runs on a 2D canvas with pictures taken of the real scene: `components/story-phone.webp` and `story-coins.webp`, about 660 KB, loaded only there. A crash in the middle of the story switches to them too. After changing the phone, the coins or their light, render them again with `npx tsx scripts/story-sprites.mts`.
- **It works without any picture.** All words are in the server HTML, and a flat clock drawn in SVG stands in until the scene is ready. Reduced motion, no JavaScript, a very low window or a failed download: the four steps as a plain list (the `still:` variant in `globals.css`).
- The page now ends with a call to open a store over a dotted map of Uzbekistan (outline from Natural Earth, public domain) and a footer with links that exist; no contacts, because none are decided.
- The "automatic schedule" card shows a schedule instead of the total debt. On `/pricing` the sign-up button moved to Starter, the plan every new store starts on (D-024); no plan is called popular, because we have no such data.

## D-029 — One seller per store, one start page (2026-12-23, requested and approved by the owner: "Filyallar va hamma rollarni olib tashla faqat sotuvchi paneli qolsin va hamma imkoniyatlarni sotuvchiga ber!")

Design: [spec](archive/superpowers/specs/2026-12-23-one-seller-dashboard-design.md), [plan](archive/superpowers/plans/2026-12-23-one-seller-dashboard.md). Replaces D-018 (staff accounts), D-019 (authorization), D-022 (tills) and D-024 (platform administration), the storefront and staff notifications of D-025, `report.full` of D-021, and the permission set and branch scope that D-027 had kept. Those entries stay as history.

- **One rule for access.** An active member of the store in the URL may do everything in it (`requireMember`); there are no permissions, roles or branch scopes in the code. A unique index allows one active member per store. Isolation between stores is unchanged: forced RLS, composite keys, the restricted app role.
- **Consequence:** whoever knows the store's password can also reverse payments, refund, change settings and export. The audit log still records every action with its hash chain; only its page is gone.
- **Seven menu entries** instead of ten plus five settings pages: start page, point of sale, agreements, customers, products, reports, settings. The sales and payments lists became tabs of the reports. Outside the store only the landing page, sign-in and the customer's link remain; `/pricing`, `/platform`, `/suspended`, `/s/{slug}` and staff sign-in are 404.
- **Start page = today's work:** four figures, who has to pay (payment form in the row), the week, the latest operations. "Cash today" is computed from the documents (cash sales and payments minus cash returns, refunds and reversals); there is no counted till to compare it with.
- **BHM is a store setting** (it was one platform value). Each store has to change it when the decree changes; migration `0007` copied the platform's value to every store. (Replaced by D-044.)
- **Nothing was lost.** Migration `0007` moves the tables of removed parts to the schema `archive` and copies every dropped column there first ([DATA_MODEL](DATA_MODEL.md#archive)). Contract snapshots, their hashes and the audit log are untouched; a contract from before still prints its branch.
- **Memberships.** The account that opened the store (signs in by email, oldest) stays; other members became `removed`, former staff logins and their sessions are gone. A store the platform had suspended stays closed.
- **Not backward compatible:** the previous build cannot run on the new schema. Going back means moving the archive back first, then the old build. During a deploy the old instance may answer with errors for a moment; accepted for the demo.
- **Motion** only on the start page: the entrance plays once per browser session (session cookie `dashboard-seen`, no personal data) and ends within a second; later openings fade in 0.15 s; the payment form can be interrupted. With reduced motion nothing moves. No new dependency.

## D-030 — Cloudflare Workers + Neon, the app in one Durable Object (2026-12-25, requested and approved by the owner: "Cloudflare bepul ($0) + Neon ($0) ga o'tamiz")

- **Why.** Render's free database stops on 2027-01-20 and its free service sleeps. Cloudflare and Neon cost nothing and have no end date.
- **How.** `@opennextjs/cloudflare` packs the Next.js build. A free Worker may use 10 ms of CPU per request; a page takes 20–60 ms and a scrypt sign-in about 80 ms. A Durable Object may use 30 s, so the Worker only passes requests to one object. This keeps scrypt instead of a weaker password hash.
- **One object for all stores** is a bottleneck by design: one thread. Enough for 1–3 stores; more would need several objects (by store) or a paid plan with plain Workers.
- **Trial on the live platform, 2026-12-25:** sign-up, store, product, customer, sale 6 × 500 000, payment 700 000 = 500 000 + 200 000; then 200 requests by 5 and 200 by 20 at a time, none failed, median 0.3 s and 0.5 s, 95 % within 0.5 s and 0.8 s, measured from Uzbekistan.
- **What had to be fixed.** `pg` sends a query as five packets, and its Cloudflare socket cannot join them, which cost about 50 ms per query (`server/join-packets.ts`, node-postgres #3850). An object never moves from the city it was first opened in, so the name `a1` in `worker/index.ts` is one that landed in Frankfurt, next to the database.
- **Rejected:** PBKDF2 to fit into 10 ms (weaker, and pages do not fit anyway); staying on Render with a Neon database (kept as the way back).

## D-031 — Nightly encrypted backup in R2 (2026-12-25, requested by the owner)

- **Encrypted for one key.** GitHub has only the public certificate; the private key is with the owner. A leak of GitHub or Cloudflare shows nobody's data. The price: a lost key loses the backups.
- **A small Worker in front of the bucket** instead of an R2 token in GitHub: it can only add, so a stolen secret cannot read or delete backups, and the owner had no token to make. Limit: 100 MB per dump (0.2 MB today).
- **A role of its own**, `nasiya_backup`: `pg_read_all_data` and BYPASSRLS, read-only. The schema owner cannot make a full dump, because RLS is forced on it too.
- **Found by the drill:** a dump of Neon does not restore on other PostgreSQL as it is (column option `pg_attver`, default privileges of `cloud_admin`). `scripts/restore-backup.ts` takes these lines out.

## D-032 — Letters from a Gmail mailbox of its own over SMTP (2026-12-25, the owner asked for the strongest free option)

- **Why Gmail.** Without a domain of our own it is the only free way whose letters are signed by the domain they come from (gmail.com) and leave from Google's servers. Resend and Cloudflare do not write to strangers without a domain; Brevo replaces the sender with an address at brevosend.com and adds its logo; free domains have a bad name with spam filters.
- **How.** `server/adapters/smtp.ts` speaks SMTP over `node:tls` to port 465, about 40 lines, no new dependency. Checked on 2026-12-25 from Cloudflare's network: Gmail answers in 135 ms.
- **A separate account**, used for nothing else: its address is visible in every letter, and an app password opens the whole mailbox. Google advises against app passwords in general; the alternative, OAuth, needs a Google Cloud project and stops on a password change just the same.
- **Limits.** About 500 letters a day. Sign-up, password reset and a repeated link are limited to 10 an hour per client.
- **Way up.** A domain (a .uz one costs 35 000 soʻm a year) and Resend: another `SMTP_URL` and a sender address of its own.

## D-033 — Sign-in pages on moving silk (2026-12-25, requested by the owner with two pictures)

- **What.** `/sign-in`, `/sign-up` and `/reset-password` are one pane of dark glass over the owner's picture of silk. The top bar gave way to the logo and the language switch, as in the picture. "Remember me" is ticked at first, because that is how sign-in worked before: 7 days, or until the browser closes when unticked.
- **How it moves.** `components/silk-scene.ts` treats the picture as a height field on a grid of about 5 000 points: travelling waves, ripples from the pointer, and a gust on arrival and between sign-in and sign-up. A moving eye and a moving light make it look solid.
- **No three.js here.** The owner's browsers often have WebGL switched off (D-028). The arithmetic is therefore ordinary code, and only the last step has two versions: a small WebGL 2 shader, or the processor at a lower resolution and every second frame, which lowers its resolution further if it is too slow. No new dependency.
- **At rest.** The still picture (43 KB) comes with the page; reduced motion, no JavaScript or a failed download leave it there, lit.
- **Apple** is in the picture but not on the page: the owner had the button removed (2026-12-25), it needs a paid developer account. Google: D-034.

## D-034 — Sign-in with Google (2026-12-25, approved by the owner: "Ha, ulaymiz")

- **How.** Better Auth's Google provider, basic scopes only (email, name, photo). A new person lands on the form that opens a store. Google's tokens are not stored: we never call Google again.
- **Joining accounts.** The same email as an existing account signs in to it only if that email was confirmed here. Otherwise somebody could sign up first with another person's address and share the account after that person comes with Google. The refusal says to sign in with the password.
- **Without a password.** Such an account has none; "Forgot password" sets one.
- **Keys** come from the owner's Google Cloud project through `npm run google:setup`; the code works without them and the button then says so.

## D-035 — A Telegram bot of the store's own (2026-12-25, requested by the owner, who chose "every store its own bot")

Replaces the last line of D-025: reminders now have a real channel.

- **What it does.** Reminds a customer (1 day before, on the day, 1 and 7 days late), answers "Qarzim" with what is left and the next payment, and sends the seller a list of today's and late payments at 09:00. Uzbek only, like the reminders.
- **Connecting.** The seller makes a bot in BotFather and puts its token into the settings. The site checks it, refuses a bot that already answers for another site or store, and sets the webhook `/api/telegram/{tenant id}`. Telegram proves itself with a secret derived from `BETTER_AUTH_SECRET`, the store and the bot.
- **The token** is stored encrypted with `BETTER_AUTH_SECRET` (Better Auth's `symmetricEncrypt`), never shown again and never logged. Replacing that secret disconnects every bot: each seller enters the token again.
- **Who is who.** A bot cannot write first, so a person opens a link and presses Start. The link is signed, works for 24 hours and connects the first chat that opens it. Disconnecting it, or deleting the customer, ends every link made before: the number of these entries in the audit log is part of the signature. Somebody who is connected and opens an old link again sees their debt, not "expired". Pressing Start counts as consent; blocking the bot makes the store forget the chat. Asking for the phone number instead was rejected: more personal data in Telegram, and many people use another number there.
- **Handing the link over** (2026-12-31, chosen by the owner, who asked for a bot that finds a customer by phone number; Telegram does not allow that). The customer's card has the text ready: "Telegramda yuborish" opens `https://t.me/+{phone}?text=…` in the seller's own Telegram, and the seller presses send. When the number is not in Telegram or hidden, the same text goes by SMS from the seller's phone. Rejected: a program signed in as the seller (Telegram watches and bans such accounts, and the site would hold the whole account). A paid SMS service stays possible later.
- **Sending.** The job runs hourly from 09:00 to 13:00, so a failed message gets another try. One message per transaction, so nothing goes out twice. A reminder that is no longer true (paid, or written for yesterday) is cancelled; one that is wanted again the same day (the customer unblocked the bot, the seller connected it again) goes out after all. The seller's list has 20 rows: today's payments and late ones keep half each and take what the other leaves.
- **Answers.** Only confirmed agreements count as debt. The seller does not see this chat, so to any text but "Qarzim" the bot says that and tells to call the store.
- **A customer's receipt** (2027-01-01, chosen by the owner). A photo, or a picture or PDF as a file, is copied to the seller's chat with the customer's name, the debt and a link to the agreement (to the customer when several are open). It records nothing, because a receipt can be forged: the seller checks the bank's app and records the payment. Ten a day for a chat; the site keeps only that one was passed on (`telegram.receipt`). Without a seller's chat, or when the copy fails, the customer is told that it did not arrive.
- **A recorded payment is confirmed** (2027-01-01, chosen by the owner) to a connected customer with the sum and what is left; a reversal is told too, without its reason. Not the down payment: the agreement is not confirmed then. It is sent after the payment is saved and never undoes it. shortcut: one try, because "Qarzim" shows the same figures; use the outbox if lost messages matter.
- **The store's card** (2027-01-01, chosen by the owner). A card number in the settings (`card`) is added to every reminder and to "Qarzim", so a customer can transfer the money; the seller sees it arrive and records the payment by hand. Its check digit is verified, because a slip would pay a stranger. Never a customer's card, an expiry date or a CVV. A "pay" button (Telegram Payments through Click or Payme) records payments by itself but needs a registered business and a bank contract: later. Open for the accountant (Q-L4): taking the store's money on a personal card.
- **Replacing or disconnecting a bot** removes its webhook, unless the bot already answers for somebody else.
- **Personal data.** Telegram's servers see sums, dates, agreement numbers and the store's name; the seller's list and the receipts also have customers' names, and a receipt may show a part of a card number. That is part of question R4 for counsel: synthetic data only until it is answered.
- shortcut: 40 reminders per run for all stores together, because a free Worker may make 50 requests in one; raise it on Workers Paid.

## D-036 — Payment calendar on the start page (2026-12-25, requested by the owner with a picture of a scheduler)

- **What.** "Kimdan pul olish kerak" opens as a calendar: days across, a pill per payment with the customer's initials, name and sum, today as a lit column. The former list is one press away; the cookie `due-view` (a year, no personal data) keeps the choice.
- **What a bar means.** It begins three days before the due day, when the list first names the debt, and ends on that day, or today while the debt is late. So a longer red bar is a longer delay. The picture gives colours to people; here a colour is a state, as everywhere else in the store.
- **Dark, not white** as in the picture: the rest of the store is dark (D-027).
- **Order.** Debts take the first lanes and paid bars fill the gaps, because only eight lanes show until "show all" is pressed.
- ~~shortcut: four months and 2 000 instalments are loaded at once.~~ Replaced by D-051: with about 630 open agreements it began to hide who pays next.

## D-037 — A row per agreement, a board and a card with actions (2026-12-26, requested by the owner with two pictures)

Replaces the bars and the list of D-036; the place on the page, the cookie and the dark look stay.

- **What.** The calendar has a row per agreement instead of packed lanes, the list became a board of three columns, and one card below both shows the payment that is pressed, with a call, a reminder and the payment form.
- **What a bar means now.** Late: from the due day to today. Coming: from today to the due day. Paid: the day the money came in, not the day it was due, because the board says when somebody paid.
- **Four days ahead, not three**, so that the fifteen days of the calendar and the columns of the list hold the same agreements and the counts on the buttons agree.
- **The pressed date widens.** That is how the picture's "press a date to see full names" was read: today is wider there.
- **Sorted by urgency.** The picture has no order; here the longest overdue is first, as before.
- **"Eslatma"** sends only after the seller has seen the text, and at most once a day per agreement (`notification_outbox`, key `{agreement}:manual:{day}`). Without the bot it opens the seller's own SMS app or copies the text: we have no SMS provider.
- **Motion.** The store stays still by itself (D-027); these views move only in answer to a press, for at most 0.4 s, and every movement can be turned back halfway.
- **The card sticks to the bottom of the window**, so pressing a bar at the top of a long list is answered in sight.

## D-038 — A payment by carrying the card to "recently paid" (2026-12-27, requested by the owner)

- **The drop asks, it does not record.** A payment cannot be edited or deleted, only reversed, so the card stands in the new column while the window is open and goes back when it is closed. The method is never chosen beforehand: a wrong guess would be recorded unseen.
- **The same service** (`recordPayment`) as the payment form; only the ending differs: the seller stays in the list, with a link to the receipt. The form in the details stays and is the keyboard's way.
- **Always dated today**, like every payment here. Money that came earlier is told in the note.
- **While it is sent the window cannot be closed**, because what is sent cannot be called back. Without a connection it stays open with the same idempotency key, so trying again cannot record a second payment.
- **A finger holds the card for 0.25 s first**; a swipe before that scrolls the page. When the column is off the screen, a place to drop comes up at the bottom of the window.
- **No library**: Motion's drag and the browser's own `<dialog>`.

## D-039 — No list of agreements (2026-12-27, requested by the owner: "Saytdan "Nasiya" bo'limini olib tashla!")

- **What.** The menu entry "Nasiya" and its page `/app/{slug}/agreements` (list, search, filter by state) are gone; the menu of D-029 has six entries. Selling on instalments, and the page of one agreement with its contract, stay: confirming, paying and disputing happen there.
- **Where an agreement is found now.** Open debts: the start page and the "debt" tab of the reports. Any that is pending, active, disputed or paid off: the customer's card. A cancelled one: its sale in the reports. All of them: the CSV export.
- **Links that led to the list.** The notice about agreements waiting for confirmation names each one; the overdue figure opens the debt report; an agreement's breadcrumb leads to its customer; "show all" under the calendar is gone.
- **Lost:** searching by the agreement's number, and filtering all agreements by state.
- No data changed.

## D-040 — Tally AI: the assistant's button and window (2026-12-27, requested by the owner with two pictures)

- **What.** A violet button at the top right of every store page opens a window along the right edge: what is due today and what is late, a summary, whom to ask first, texts to send, the largest sums.
- **The name** is the owner's choice. A tally stick was a debt cut across a piece of wood and split between the seller and the buyer. "Tally" is a common word that other software also uses; no trademark search was made.
- **No model is connected yet: this is the design.** The ready questions are answered by code from the store's own figures, and a free question gets the answer that the assistant is still learning. Nothing leaves our server. Connecting a model sends customers' data to a third party, so it needs its own decision and belongs to question R4 for counsel.
- **The same rows as the start page** (`dueCalendar`, `calendarRows`), so the two never show different sums. Hence four days of reminders, not the picture's three (D-037), and the total under "share of debt" includes what is coming, so that the parts add up.
- **"SMS yozish", not "yuborish".** We have no SMS provider: the button opens the seller's own SMS app or copies the text (D-037). A disputed agreement keeps its mark there.
- **Over the page, not beside it** (owner's choice; changed in D-041). On a computer the page stays usable, so the window is a non-modal `<dialog>`; below 64rem it is modal and as wide as a phone.
- **"PRO"** is kept from the picture; there are no plans to buy.
- The conversation is not stored: every opening starts again with fresh figures.

## D-041 — Tally AI beside the page, its button in the bottom corner (2026-12-27, requested by the owner after seeing D-040)

Replaces "over the page" and the place of the button in D-040.

- **The page gets narrower** on a computer (from 64rem): the store's grid has a third track for the window. Nothing is covered, both can be used, and a link in the window opens its page beside it. The page takes its new width at once and only the window slides: narrowing the page frame by frame stuttered.
- **Pages lay out by their own width.** In a store page use `mid:` and `wide:` (container queries on `main`, `app/globals.css`) where `lg:` and `xl:` would be used elsewhere: those ask for the window's width and do not know about the assistant.
- **From 64rem to 80rem** the menu gives its place to the window and is reached by the button in the top bar. Below 64rem (phone, upright tablet) there is no room for two, so the window covers the page as before.
- **The sums follow.** After something is written (a payment, a sale) the open window reads its figures again, because the page beside it shows the new ones.
- **The button** stays in the bottom right corner while the page scrolls. What sticks to the bottom of a page keeps clear of it (`--clear`), so it never lies on "Toʻlov qabul qilish". Since 2026-12-29 it is a round sign of 48 px; the name appears on hover and keyboard focus. With the name always shown it was 129 px wide and lay on a third of every full-width field and button that scrolled under it.

## D-042 — Reports by the owner's three pictures (2026-12-28, requested by the owner)

The section "Hisobot" follows the pictures: one head card (headline, period, tabs, dates, CSV), figures in tiles, the documents on the left and what they add up to on the right. Where the pictures and the shop's data disagree, the data wins:

- **Debt is always as of today.** The pictures show the same period on all tabs. On this one the pill says "{date} holatiga" and the line under the headline says that the dates only concern the CSV files.
- **Shares** are rounded to the nearest tenth (`share` in `lib/money.ts`). The share of a product is of the net sales; its bar is measured against the first product, so the list can be compared by eye.
- **One colour per age of a delay**: 1–7 days amber, 8–30 violet, 31 and more red, in tiles, bar and list alike (`agingOf`). "Mijoz" counts people, not agreements.
- **By method, the sums are net of reversals**, so they add up to the money collected. A method whose reversals of earlier payments outweigh it is shown with its negative sum and without a bar. Cash sales are net of returned goods in the same way, on the day of the return.
- **"Eslatma" opens the text first**, then the ways to send it: the same `Reminder` as on the start page, so nothing is sent by one press.
- **"Barchasi yakunlangan"** appears only when every sale of the period is listed and completed.
- **Not taken from the pictures**: the menu entry "Nasiya" (removed in D-039) and the monospaced figures (the site has one font, with figures of equal width).

## D-043 — Quarterly monitor of the registry thresholds (2026-12-29, promised in D-003)

PQ-294 3(к): an organization whose turnover for a quarter is above 500 mln UZS and whose instalment sales are 50% of it or more has to be in the Central Bank's registry from 2027-01-01. The reports show both figures for this quarter and the last one.

- **An estimate, and the card says so.** Official turnover follows the Tax Code and includes sales made outside this system.
- **The markup counts** in the instalment sales and in the turnover alike, so the share never passes 100%. Goods that came back count on the day they came back, cancelled sales not at all, as in the other reports.
- **The notice** comes early: from 80% of the turnover together with a 40% share. It never says that the store must register, only that the thresholds were reached and whom to ask.
- **The deadline** (20th of the month after the quarter) is from the draft of the procedure and is shown as such. When the procedure is adopted, compare it with `registryNotice` in `lib/installments.ts` and `quarterReport` in `server/services/reports.ts`.

## D-044 — One BHM for every store, by date (2026-12-29, approved by the owner)

Replaces "BHM is a store setting" of D-029.

- **Where.** Table `regulatory_parameters`: a value holds from its date until the next row's. The app role can only read it, so no store can change it; a new decree is a new row in a migration, with its document and source.
- **No fallback in the code.** Without a value for the day an instalment sale is refused (`bhmMissing`) instead of counting with a guess. Cash sales do not need it.
- **The first row** is 440,000 from 2026-09-01 (UP-115 of 2026-06-23), read from accounting sites and compared with the decree on [lex.uz](https://lex.uz/uz/docs/8283656) on 2026-12-29: the same.
- **Agreements made before** keep the warnings stored when they were made; nothing is counted again.
- **Warn or block stays the store's choice.** The limits are written for operators, not for a store selling its own goods, so a block for everybody would refuse lawful sales. For stores over the thresholds of 3(к) it waits for counsel (gate G2).
- `bhm` in old rows of `tenants.settings` is ignored and goes away with the next save. The previous build still runs on this schema: it reads its old setting.

## D-045 — Free models for free questions (2026-12-29, approved by the owner)

Replaces "no model is connected yet" of D-040. The brief is the owner's AI router specification; what of it was not built, and why, is below.

- **Order:** Groq (Qwen), then Cloudflare Workers AI (Llama). Google was between them for some hours on 2026-12-29 and was taken out the same day: its free tier trains on what it gets and people may read it, and what a person types can always hold a name the code does not know. Groq and Cloudflare do neither ([Groq](https://console.groq.com/docs/your-data), [Cloudflare](https://developers.cloudflare.com/workers-ai/platform/data-usage/)). Google may get figures without names, nothing typed. The next one is asked after a refusal, a fault, a timeout or an answer that is not believed, within 14 seconds in all. A provider without a key is skipped; Workers AI needs none.
- **A model explains, code counts.** It gets figures the site has already counted. An answer is thrown away when it has a sum of four digits or more or an agreement number that is not in the figures, a sum in words, or the sum of another agreement. It can write nothing and send nothing.
- **No names, no phones.** Also bank cards, passports, PINFL, mail and Telegram addresses. The first version let through phones written together, endings and other spellings of names, and deleted customers; a review found it the same day. A misspelt name and a stranger's still pass, and the window says so. A customer's name in the question becomes the numbers of their agreements, and the page puts the name back beside the number.
- **40 questions a day for a store,** counted in the audit log, because all stores share one free allowance. The log keeps that a question was asked, not its text.
- **A route, not a server action:** actions wait for each other, and a slow model would hold up a payment taken on the page beside.
- **Memory instead of KV** for providers that rest after a refusal: one Durable Object serves everybody.
- **Not built:** D1, KV, Queues, a cache, a health page (there is no administrator to see it), OpenRouter, pictures, voice and PDF. Nothing needs them yet.

## D-046 — The morning list says whom to call first, counted by code (2026-12-29)

- **What.** The seller's 09:00 list in Telegram (D-035) begins with up to three customers to call first, when it is longer than that. The rule is the one of the assistant's window: today's customers, with one place kept for the longest overdue (`firstToAsk`).
- **Not by a model,** although the owner's specification asked for one and it was tried on 2026-12-29 (Llama on Workers AI). Left free to choose, it passed over the largest and longest overdue debt; given the order, it only repeated it in a fixed sentence. Code does the same for nothing, on time, and nothing leaves the site.
- So there is no second cron at 08:50, no stored digest and no Queue.

## D-047 — Tally knows periods, payments and prices; what of the AI specification is not built (2026-12-29, chosen by the owner)

- **Periods.** `periodTotals` counts sales, returns, profit and money received by the rules of the reports (a test holds them equal). The model always gets yesterday, this month and the last one, and a week, quarter, year, named month or day only when the question names it. Differences and percents are counted by code. Profit is price minus cost, as in the reports, without the instalment markup.
- **Payments.** For the agreements of a question: what is paid, what is left, the last five payments. No name.
- **Prices.** The products whose words are in the question, at most ten, with the cash price. The cost never leaves.
- **Only what the question needs,** because the free allowance is small (Groq: 8,000 tokens a minute for all stores) and a provider should not get the whole store.
- **A date beside a sum or an agreement** has to be in the figures, like a sum. A sum that was paid is believed only where the sentence speaks of paying, a price only beside its product. Lists and parts are counted by code too: whom to take money from today (the late ones and today's together), who pays tomorrow, how much of a debt is late. An exam of 51 questions with known answers (2026-12-29) showed that a model leaves out the late ones, or calls the whole debt late, when it has to put this together itself. What is not caught: a right sum under a wrong period name, so the window says that AI wrote it.
- **Not built, and why.** OpenRouter: its free models log what they get and forbid personal data. Reading PDFs: nothing in the product uses one. An AI report at 08:50: the morning list is ready without AI (D-046). SMS written by AI: ready templates exist (`lib/reminder.ts`). A hard PQ-294 block for everybody: the limits are for operators (D-044).
- **Voice** waits for a test of how well Uzbek is recognised; a recording cannot be cleaned of names, so it would be an exception to D-045.

## D-048 — The camera reads the IMEI, on the device (2026-12-29, chosen by the owner)

- At the point of sale the browser's own barcode reader (`BarcodeDetector`, Chrome on Android) reads the box; no picture leaves the device and no AI is asked. Codes are listed and the seller picks one, because a box has several.
- Without that reader (iPhone, computers) the button is not shown: the code is typed, or read by iPhone's "Scan Text" in the same field. A decoder library would bring the button there and waits until somebody needs it.

## D-049 — A receipt's photo fills the sum of a payment (2026-12-29, chosen by the owner)

- **An exception to D-045.** A receipt may show a name and a part of a card number, and a picture cannot be cleaned of them. So it goes only to Cloudflare Workers AI (Gemma 4), where the site itself runs: it does not train on it. The button's text says where the photo goes. Neither the photo nor the answer is stored; the audit log keeps that a receipt was read.
- **A proposal only.** The field is emptied while a photo is read, so no other sum is sent in its place. Code turns the printed sum into whole soʻm and refuses anything that is not one plain sum; the seller checks and submits the form. A receipt of another day, one that did not go through and a picture that is no receipt are said so. A forged receipt is not recognised, so the text asks to check the bank's app.
- **The page redraws the photo** (at most 1600 px, JPEG): smaller, and without the place a phone writes into it. The route takes a JPEG of at most 2 MB, and 60 receipts a day for a store.
- **Tried** on 16 synthetic receipts, half of them turned, dim and noisy: 16 right, about 5 neurons each. Real photos of real receipts are not tried yet.

## D-050 — A question can be said instead of typed (2026-12-29, chosen by the owner)

- **Chrome's own recogniser** (`webkitSpeechRecognition`), in Uzbek or Russian by a switch, whatever the keyboard's language is. Free, without a key or a dependency. The other ways were measured on four recorded questions: Whisper of Cloudflare and of Groq got about half of the Uzbek words wrong, and a model that "corrected" the text turned agreement 12 into 2. The keyboard of a Samsung phone has no Uzbek.
- **An exception to D-045.** The voice goes to Google, and a name cannot be cut out of a voice. The owner agreed to it; the text below the field says so and asks not to say names. How long Google keeps it was not checked. The button is shown in Chrome only: another browser would send the voice to somebody else. The recognised text goes the usual way, with names and phones cut out.
- **Never sent by itself.** The text lands in the field, and the seller checks it, above all the number: a misheard one is another customer's debt.
- **An agreement's number** is known as it is written or said ("12-shartnoma", "oʻn ikkinchi shartnoma", "по 12-му договору"), by code. A lone word ("ikkinchi shartnoma") is left alone: it may be somebody's second agreement.
- **The answer comes in the language of the question**, not of the site: code tells them apart by the letters and by the words sellers ask with. Where the question says nothing ("№12?", "iPhone 15?"), the site's language stays.
- **Tried** in Chrome on a computer with a synthetic voice, and by the owner on a Samsung phone. Chrome does not say when it lacks a language and may write in another one.

## D-051 — The calendar loads the days on screen, debts are added up in one pass (2026-12-30, after a load test)

Measured on a scratch database of 22 synthetic stores, 52 000 agreements and 303 000 payments.

- **The fault.** The calendar read at most 2 000 instalments, the oldest first and without a word about the rest. In a store of 2 000 agreements it named none of the three who paid that day, and Tally, which reads the same rows, repeated it.
- **Fifteen days at a time, without a limit.** The page brings the days around today; others come from the server when they are opened (`calendarAction`). Until then the days on screen stay, so an empty calendar always means that nobody has to pay.
- **One pass over the allocations** (`paidItems`, `balances` in agreements.ts) instead of a lookup per instalment, for the start page, the debt report, the daily list and Tally. In the store of 2 000 agreements the figures of the start page take 36 ms instead of 492, its calendar 75 instead of 705; with 10 000 agreements 299 instead of 2 716 and 356 instead of 2 800. A single agreement or customer still uses the subqueries: there they are faster. A test keeps the two ways equal.

## D-052 — The seller's own code in front of the cabinet (2027-01-01, chosen by the owner)

What the code may consist of: changed by D-053.

Since the landing page sends a signed-in seller straight to the store, whoever opened the shop's computer was in the cabinet. Now a signed-in session also has to be opened with a code of six digits that the seller chooses. Every seller has one.

- **One place asks for it:** `requireUser` in `server/auth/session.ts`, which every page, action and download of the cabinet passes. Without the code a session is sent to `/lock`. A test fails when a new page or action forgets to ask.
- **When it is asked:** in a new browser window, after every sign-in and after 15 minutes without use. Opening is a random token in a cookie without an end date, and its SHA-256 next to the session in `auth_unlock`. A browser set to restore its windows may keep the cookie; the 15 minutes hold all the same.
- **The screen closes too.** `components/idle-lock.tsx` hides the page after 15 minutes without a touch, in all tabs, and loads the lock as a new page, so Back shows nothing. A seller who types a long sale is not idle: the page tells the server every two minutes that it is used. The padlock next to sign-out closes the cabinet at once.
- **Guessing.** An attempt is counted before it is compared. The fifth miss closes the lock for 15 minutes, every fifth after it for a day, which leaves about five guesses a day for a million codes, or four between two openings by the seller, which start the count again. 123456, 111111, 123123 and the like are refused.
- **Storage.** scrypt over an HMAC with `BETTER_AUTH_SECRET`: a stolen database alone does not give the codes away. A new secret makes every code invalid; the letter helps then.
- **A forgotten code** is replaced by a link to the account's address: one hour, once, a new letter after 10 minutes at the earliest. Signing in again does not replace it, because the shop's computer may have the seller's Google account open. The link opens nothing: it only sets the code.
- **The field is not a password field,** so the browser does not offer to remember the code and fill it in for a stranger.
- **What it does not stop:** somebody at a computer where the cabinet was used less than 15 minutes ago, and somebody who can read the seller's mail.

## D-053 — Letters and symbols in the cabinet's code, and an eye to hold down (2027-01-01, chosen by the owner)

- **Any characters, 6 to 64.** Capitals count. Digits alone are still allowed, so the codes chosen before keep working. qwerty, parol123 and the like are refused next to 123456.
- **One code from every keyboard.** The apostrophes of oʻ are taken as the same character, and a space at either end, which phones add after a word, is dropped.
- **The sixth character no longer sends the form:** the length is not known any more, and a code sent half typed would count as a miss.
- **The eye shows what was typed only while it is held down** (mouse, finger, Space or Enter). Letting go anywhere hides it, and so does another window coming to the front. Every password field has the same eye; the one of the sign-in pages used to stay open after a click.
- **The keyboard is asked not to suggest, correct or learn the code,** and the browser not to check its spelling, which can send the text away.

## D-054 — Tally AI opens empty (2027-01-01, requested by the owner)

Replaces the two sums at the top and the question asked by itself in D-040, and the places of the privacy texts in D-045 and D-050.

- **Nothing is asked until the seller asks.** The window opens with its sign, one line and the three ready questions; the sums of today and of what is late are in the answer to the first one. "New conversation" in the top bar brings this view back. The conversation is still not stored.
- **The sign is the window's only light.** It stands in the middle and goes to the corner, beside the name, with the first question; its star turns while an answer is on its way. With reduced motion nothing moves.
- **Answers stand on the window itself,** without a card around them, a "ready" badge or the time of the question. The bar of shares is shown only when there is more than one share.
- **The field grows with the text** and holds the language switch, the microphone and the send button. Enter sends, Shift+Enter begins a new line. On a computer it is ready for typing as soon as the window opens; on a phone the keyboard would cover the questions.
- **The privacy texts are in the settings,** under "Tally AI": that a free question leaves for an outside service and a voice for Google. The owner asked for a window without them. A seller who never opens the settings is not told, so this belongs to question R4 for counsel before real customers.
- **Of the voice's messages** only the faults are seen (no permission, nothing heard). "Listening" is the field's placeholder with a moving line, and "check the text" is read out by a screen reader: the text still waits in the field and is never sent by itself.

## D-055 — New goods from a photo of the supplier's document (2027-01-02, requested by the owner)

- **The model reads, code counts, the seller adds.** The owner chose a list to look over and one button, not adding at once. The model only copies what is printed; code works out the cost, checks quantity × price against the sum of every row and the rows against the total, and marks what does not fit. Nothing is corrected silently.
- **The cost is with VAT** when the document has it, also when only its total has. The page says so, because the paper shows another price.
- **The price is the cost and one markup for all** (10 % to begin with, chosen by the owner), up to a whole thousand; each price can be changed. A price below the cost is marked.
- **The quantity is not stored** (the owner kept D-027). IMEIs on the document are not read: the seller reads the one of the phone in hand at the sale.
- **Nothing is added twice.** Goods are compared by maker, name and variant without spaces and case, whichever way the name is split. Goods the store already has get the new cost, keep their price unless it is changed, and are on sale again. All rows are written in one transaction with an audit entry each, so pressing twice is harmless. The SKU is made of the name.
- **Where the photo goes:** as in D-049, only to Cloudflare Workers AI, which keeps nothing of it; the page redraws it first, and neither the photo nor the supplier's data is stored. The notice stands under the photo while it is read, and in the settings.
- **Model.** Gemma, which reads the receipts, dropped three zeros from every sum of a real-looking document, and such sums still add up. Qwen 3.8 27B read quantities and prices right in all 53 rows of six synthetic documents photographed askew and dim (Uzbek, Russian, dollars, handwriting font, 4 to 20 rows, one with a wrong sum, which was marked). Names of phones were right; accessories are sometimes translated or lose the colour. It takes 4 to 42 seconds and 100 to 430 of the 10 000 free neurons a day that all stores share, so a store has **10 photos a day**. Real paper documents are not tried yet.
- **Left out:** documents in another currency get no cost (the seller types it in soʻm), PDF files, and a stock count.

## D-056 — Tally AI in the store's Telegram bot (2027-01-02, requested by the owner, who chose the scope)

One bot serves both (D-035); who writes is known by the chat.

- **A customer** may ask about their own debt, the days of payment, what they have paid, the cash prices, and the store's phone, address and card. Chosen by the owner over "only the debt". The figures are counted by code (`customerLines`), and an answer with another sum, date or agreement is thrown away, as in D-045. The phone, address and card are put in by code, because a model may mix up their digits.
- **Nobody else's data.** The model gets this customer's agreements and the prices, never a cost, a profit or another customer. A question with another customer's name does not reach it: it told the asker's own debt as that person's.
- **It promises nothing.** More time, a discount, a return, "I have paid", a complaint: the model says that it has no answer, and the bot gives what it gave before (nobody reads this chat, the store's phone, the debt). An answer that speaks of a discount, a pardon or a delay is thrown away. Under every answer stands that AI wrote it and that only the store confirms terms. Passing such a question on to the seller was offered; the owner chose the phone.
- **The seller** asks in their own chat what the window on the site answers, with the same 40 questions a day, and the names are put back. A photo of a supplier's document becomes a list with a markup to choose (5 to 30 %) and one button (D-055). One name or price is changed on the site afterwards; documents in another currency or too long for a message go to the window.
- **The seller's chat has no code of its own** (D-052 guards the site): who holds the seller's unlocked phone sees the figures and can add goods. The owner was told. Recording payments in the chat was offered with this risk and not chosen.
- **The lists wait in `telegram_bots.goods_drafts`,** the last five, each under the number of its message, because a button carries 64 bytes. An album gives a list for each photo.
- **The webhook** now also gets presses of buttons. A bot connected earlier is told so when its seller sends a photo, so nobody has to connect it again. What asks a model runs after the database transaction. Telegram repeats a request that takes too long; a photo is therefore read once for its update number, and its list is sent by itself and not in the response.
- **Limits:** 10 questions a day for a customer and 30 for all customers of a store, after which the bot answers as before D-056.
- **Model.** Qwen on Groq, then the same Qwen on Workers AI. In an exam of 30 customers' questions on a synthetic store (uz and ru, 2027-01-02) Llama, the seller's second model, wrote poor Uzbek and answered "I have paid" with nonsense. Photos come from Telegram at 1280 px, smaller than from the site (1600): all rows of four documents tried (2 to 20 rows) were still right.
- **Left out:** voice messages (the free recognisers get half of the Uzbek words wrong, D-047), a memory of the conversation, the stock ("is it there?" is for the store), and a switch per store.

## D-057 — A mobile app for the seller (2027-01-02, requested by the owner, who chose the look, the audience and the scope)

- **A native app with Expo,** for iPhone and Android from one code, over a wrapped web page: the owner asked for the most professional look. The brand's dark violet stays; the tab bar, headers, sheets, switches and search are the phone's own.
- **For the seller only.** Customers keep the link and the bot. In the end the app is to do everything the site does; it is built in slices ([MOBILE_APP](MOBILE_APP.md) has the list).
- **In this repository, in `mobile/`,** with its own `package.json`, so that the app shares the texts, the dates, the money format and the types of the answers, and the site gets no new dependency.
- **One route, `/api/m/<operation>`, over the same services.** Server actions cannot be used: their addresses change with every build, and an installed app is older than the site.
- **Keys go in headers and a request with cookies only is refused,** so a page of another site cannot use the route through a browser's cookies. Sign-in goes through Better Auth's own handler, so its limit on guesses holds. Its `bearer` plugin was left out: it would hand the `HttpOnly` token to scripts on the site.
- **The code (D-052) is asked on the phone as well:** after every start of the app and 15 idle minutes, also when they pass in the background. Its token is never written to the phone. Opening with a face or a finger is left for later.
- **A reminder to a customer without Telegram** opens the phone's own SMS with the text ready; the seller sends it, and the store pays nothing.
- **Left out for now:** Google sign-in (an account made with Google can set a password through "Parolni unutdingizmi?"), work without internet, push notifications.
