# Decision Log

Each entry: date, decision, alternatives considered, reason, status.
Status values: `Approved` (owner approved), `Default` (from the master prompt, Section 1), `Pending` (needs owner or legal input).

Source of truth for product scope: [`nasiya-platform-master-prompt.md`](../nasiya-platform-master-prompt.md).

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
