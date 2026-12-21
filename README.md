# Nasiya Platform

Multi-tenant SaaS for electronics retailers in Uzbekistan that sell on store-managed installments (nasiya): sales, installment agreements, payments, cash and stock, with each store's data isolated. Working name; see [docs/PRODUCT_BRIEF.md](docs/PRODUCT_BRIEF.md).

**Status:** Phases 0–11 of the roadmap ([docs/PRD.md](docs/PRD.md) §6): tenancy with PostgreSQL row-level security, staff and roles, catalogue and IMEI stock, customers, POS (cash and installment sales), PQ-294 checks and printable contract, payments with allocation, credit, reversal and reconciliation, cash sessions, reports and CSV export, notifications and reminders, customer portal, storefront, plans and platform administration. Synthetic data only (gate G1).

## Requirements

- Node.js 24+
- PostgreSQL 18 binaries (`initdb`, `pg_ctl`, `psql`). On Windows the default install path is used; elsewhere put them on `PATH` or set `PG_BIN`.

## Local setup

```sh
npm install
npm run db:local -- init   # own cluster in .local/pg on port 5433, roles, databases, .env.local
npm run db:migrate
npm run dev                # http://localhost:3000
```

`db:local -- init` never touches a PostgreSQL service already on the machine and writes generated credentials only to `.env.local` (gitignored). Later sessions: `npm run db:local -- start` / `stop` / `status`.

In development, emails (password reset links) are written to `.local/mail/` and customer reminders to `.local/outbox/` instead of being sent.

### Daily job

Notifications and payment reminders are produced by one endpoint, called once a day (e.g. 09:00 Tashkent) by any scheduler:

```sh
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/jobs/daily
```

Without `CRON_SECRET` the endpoint returns 404. See [docs/DECISIONS.md](docs/DECISIONS.md) D-025.

### Platform admin

Put your account's email in `PLATFORM_ADMIN_EMAILS` (comma-separated) and open `/platform` to manage stores, plans and the BHM value (D-024).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint, `tsc --noEmit` |
| `npm test` | Unit and integration tests; resets the `nasiya_test` schema first |
| `npm run db:generate` | Generate a migration from `db/schema` (review it before applying) |
| `npm run db:migrate` | Apply migrations as the owner role (`-- --test` for the test database) |
| `npm run db:local -- <cmd>` | Local cluster: `init`, `start`, `stop`, `status` |

## How tenant isolation works

The app connects as `nasiya_app`, which owns nothing and cannot bypass RLS. Every tenant table has `tenant_id`, composite foreign keys `(tenant_id, id)`, and a forced RLS policy on the transaction-local `app.tenant_id` setting. Server code reaches tenant data only through `withContext()` in `server/db.ts`. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/DATA_MODEL.md](docs/DATA_MODEL.md); decisions in [docs/DECISIONS.md](docs/DECISIONS.md).

## Rules

- Synthetic data only in development, tests, screenshots and demos.
- Never commit `.env*` files other than `.env.example`.
