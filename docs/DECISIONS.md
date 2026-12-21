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
