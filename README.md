# Nasiya Platform

Multi-tenant SaaS for electronics retailers in Uzbekistan that sell on store-managed installments (nasiya): sales, installment agreements and payments, with each store's data isolated. Working name. Start with [docs/CONTEXT.md](docs/CONTEXT.md).

**Status:** one seller per store who can do everything (D-029): start page with today's work, point of sale (cash and installment sales), agreements with PQ-294 checks and a printable contract, payments with allocation, credit, reversal and reconciliation, customers, catalogue, reports with CSV export, settings, customer reminders and the customer's own link. Synthetic data only (gate G1).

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

In development, emails (password reset links) are written to `.local/mail/` and SMS reminders to `.local/outbox/` instead of being sent. A Telegram bot needs the live site: its webhook must be https.

In a Claude Project (cloud) the setup is `bash scripts/cloud-setup.sh`; see [docs/CLAUDE_PROJECT.md](docs/CLAUDE_PROJECT.md).

### Daily job

Customer payment reminders and the seller's daily list are produced by one endpoint, called in the morning (e.g. hourly from 09:00 to 13:00 Tashkent) by any scheduler. Nothing goes out twice:

```sh
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/jobs/daily
```

Without `CRON_SECRET` the endpoint returns 404. See [docs/DECISIONS.md](docs/DECISIONS.md) D-025 and D-035.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run check` | Lint, typecheck, tests and build with a short result (`-- --quick`: no build) |
| `npm run lint` / `typecheck` | ESLint, `next typegen && tsc --noEmit` |
| `npm run i18n` / `shots` | Interface text in both languages / pictures of pages (see `scripts/`) |
| `npm test` | Unit and integration tests; resets the `nasiya_test` schema first |
| `npm run db:generate` | Generate a migration from `db/schema` (review it before applying) |
| `npm run db:migrate` | Apply migrations as the owner role (`-- --test` for the test database) |
| `npm run db:local -- <cmd>` | Local cluster: `init`, `start`, `stop`, `status` |

## How tenant isolation works

The app connects as `nasiya_app`, which owns nothing and cannot bypass RLS. Every tenant table has `tenant_id`, composite foreign keys `(tenant_id, id)`, and a forced RLS policy on the transaction-local `app.tenant_id` setting. Server code reaches tenant data only through `withContext()` in `server/db.ts`. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/DATA_MODEL.md](docs/DATA_MODEL.md); decisions in [docs/DECISIONS.md](docs/DECISIONS.md).

## Rules

- Synthetic data only in development, tests, screenshots and demos.
- Never commit `.env*` files other than `.env.example`.
