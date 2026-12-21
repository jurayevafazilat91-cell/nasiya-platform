# Architecture

Status: proposed, 2026-12-21. Stack and reasons: [DECISIONS.md](DECISIONS.md#d-008--technology-stack-2026-12-21-default-versions-checked-on-npm-2026-12-21). Data: [DATA_MODEL.md](DATA_MODEL.md). Security: [SECURITY.md](SECURITY.md).

## 1. Shape

One Next.js application (modular monolith) + one PostgreSQL database + one object-storage bucket. No separate services, Redis or queues until a measured need appears.

```
Browser (staff / customer / public)
        │ HTTPS
        ▼
Next.js App Router (Vercel functions, fra1)
  ├─ route groups: (marketing) (storefront) (portal) (app) (platform)
  ├─ server actions / route handlers  ── thin: parse → authorize → call service
  ├─ server/ services (sales, agreements, payments, inventory, …)
  │     └─ db.transaction(tenantCtx, fn)  ── sets app.tenant_id, app.user_id
  └─ adapters: storage (R2), email, notifications (in-app, telegram*), clock
        │
        ▼
PostgreSQL (Neon Frankfurt in pilot; local PG 18 in dev)  — RLS on all tenant tables
Object storage (R2, private bucket, signed URLs)
Schedules (daily): reminders → outbox; outbox dispatcher; nightly backup (GitHub Actions)
```

## 2. Repository layout

```
app/                 routes and layouts only
components/          shared UI (shadcn-based) — no business logic
features/<module>/   UI pieces + client hooks per module
server/
  auth/              session → { userId, tenantId, membership, permissions }
  authz/             can(permission, scope) helpers
  services/<module>/ business logic; the only code that writes
  adapters/          storage, email, notify, clock
  jobs/              schedule handlers
db/
  schema/            Drizzle schema per module
  migrations/        reviewed SQL
  rls/               policies (SQL)
  seed/              synthetic demo data
lib/                 money, dates, ids, validation schemas, formatting (pure)
messages/            uz-Latn.json, ru.json
tests/               unit / integration / e2e
docs/
```

Modules: `tenancy`, `staff`, `catalog`, `inventory`, `customers`, `sales`, `agreements`, `payments`, `cash`, `portal`, `notifications`, `reports`, `audit`, `billing`, `platform`.
Rule: a module calls another module only through its service functions, never its tables.

## 3. Request lifecycle (write)

1. Server action receives input → `zod` parse.
2. `requireMember(slug)` reads session, loads membership and permissions from the database (no trust in client-sent tenant, user, role or branch).
3. `authorize(permission, { branchId })`.
4. `withTenantTx(ctx, async tx => service(tx, input))`: `BEGIN`; `set_config('app.tenant_id', …, true)`; `set_config('app.user_id', …, true)`; service work; audit insert; `COMMIT`.
5. Return a typed result; UI shows success/error state.

Idempotent operations (sale completion, payment, refund) take a client-generated idempotency key; a unique index makes the second attempt return the first result.

## 4. Key mechanisms

| Concern | Mechanism |
|---|---|
| Tenant isolation | `tenant_id` everywhere, composite FKs, RLS `FORCE`, app role without `BYPASSRLS`, separate migration role |
| Concurrency | `SELECT … FOR UPDATE` on agreement / unit / balance rows; conditional updates (`WHERE on_hand >= $n`) |
| Numbering | `counters` row per tenant+kind, incremented in the same transaction |
| Money | `bigint` end to end; `lib/money.ts` is the only formatter/parser |
| Dates | `lib/dates.ts`: business "today" in `Asia/Tashkent`; month arithmetic with clamping |
| Schedules/reminders | Daily schedule enqueues outbox rows with dedupe key `(agreement, item, rule, date)` |
| Files | Upload via signed PUT URL, type/size limits, images resized; private bucket; signed GET |
| i18n | next-intl, locale in URL prefix for public pages, user preference for app |
| Errors | Typed domain errors → user message keys; unexpected errors logged with request ID, no personal data |
| Logging | Structured JSON logs: request ID, tenant ID, action, outcome, latency |

## 5. Environments

| Env | Database | Storage | Data |
|---|---|---|---|
| Local | PostgreSQL 18 on the developer machine | Local filesystem adapter | Synthetic seed |
| CI | PostgreSQL service container (GitHub Actions) | Filesystem adapter | Test fixtures |
| Preview | Neon branch | R2 test bucket | Synthetic |
| Pilot/prod | Neon `aws-eu-central-1` | R2 EU | Real — **only after G1** |

Neon pooled vs direct connections and the chosen driver are validated in Phase 1 by an automated RLS-under-pooler test before any module is built.

## 6. Scalability path (only when measured)

1. Indexes and query tuning; read replica for reports.
2. Move heavy reports to pre-aggregated tables refreshed by schedule.
3. Dedicated queue for notifications if outbox volume needs it.
4. Partition `audit_logs` and `inventory_movements` by month.

## 7. AI (later phase)

Separate `server/ai` module behind a feature flag and kill switch: voice → draft forms, report explanations from aggregated, permission-filtered data. Model output is validated by the same zod schemas and requires human confirmation; balances and schedules are never computed by a model. Provider and model IDs chosen from official sources at that time.

## 8. Integrations (adapters, later)

Email (Phase 1), Telegram (after R4), SMS, payment gateway, e-signature, fiscal, credit bureau. Each: interface + mock adapter + contract tests before real traffic; secrets in environment variables only.
