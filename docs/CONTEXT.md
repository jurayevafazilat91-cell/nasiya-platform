# Context: the project as it is today

Read this first. It replaces the outdated parts of every other document. Update it in the same pull request that makes a line here untrue; keep it under 100 lines.

## What it is

Nasiya Platform: installment ("nasiya") sales and debt tracking for electronics stores in Uzbekistan. **One store has one seller, who can do everything in it.** There are no roles, staff accounts, branches, stock keeping, cash shifts, storefront, plans or platform administration (D-027, D-029); code and documents that mention them are history.

- **Goal:** a pilot with 1–3 real stores. No store is found yet, so there is no deadline.
- **Now:** a demo with synthetic data on Cloudflare Workers + Neon, both free (D-030): https://nasiya-platform.nasiya-uz.workers.dev. The old Render copy is only a way back; its database stops on 2027-01-20.
- **Before real data:** gate G1 (counsel on personal data), a rollback that was tried once. See [RISKS_AND_OPEN_QUESTIONS](RISKS_AND_OPEN_QUESTIONS.md).

## Where things are

| Looking for | Place |
|---|---|
| Pages and their server actions | `app/app/[slug]/<module>/` (`page.tsx`, `actions.ts`) |
| Customer's own page | `app/p/[slug]/[token]/` |
| The store's Telegram bot (D-035) | `server/services/telegram.ts`, `reminders.ts` (daily job), webhook `app/api/telegram/` |
| Tally AI in that bot (D-056) | the seller: `server/services/telegram-seller.ts`; a customer: `answerCustomer` in `server/services/assistant.ts` |
| The assistant "Tally AI" (D-040, D-041, D-054) and its free models (D-045) | `app/app/[slug]/assistant/`, `lib/assistant.ts`, `server/ai/` |
| Goods from a photo of a supplier's document (D-055) | `app/app/[slug]/assistant/goods.tsx`, `lib/goods.ts`, `server/services/goods.ts` |
| The seller's mobile app (D-057) | `mobile/` (Expo); its side of the site: `server/app-api.ts`, `app/api/m/` |
| Business logic, the only code that writes | `server/services/` |
| Who may open a store | `requireMember` in `server/auth/session.ts`; the seller's code before it (D-052): `server/auth/pin.ts`, `/lock` |
| Tenant transaction (RLS) | `withContext` in `server/db.ts`, `inTenant` in `server/services/context.ts` |
| Money, dates, instalment math | `lib/money.ts`, `lib/dates.ts`, `lib/installments.ts` |
| Form parsing and input schemas | `lib/validation.ts` |
| Tables and migrations | `db/schema/`, `db/migrations/` |
| Interface text | `messages/uz.json`, `messages/ru.json`: use `npm run i18n`, do not open them whole |

A write goes: server action → `requireMember(slug)` → zod → service inside `inTenant` → audit row in the same transaction. An expected refusal is a `ServiceError` whose code is a key in the `errors` messages.

## Rules that must hold

- Money is `bigint` whole soʻm, computed on the server only. No floating point.
- Business dates are `Asia/Tashkent` (`businessDate()`); monthly due dates clamp to the month's end. A date in words goes through `formatNamed()`: the live runtime has no Uzbek names, Node does, so `Intl` and next-intl's formatter look right only locally.
- Payments and the audit log are never edited or deleted: correct them with a reversal.
- A payment covers the oldest instalment first; the excess is customer credit. No automatic late fees.
- Sales, payments and refunds take an idempotency key.
- A new table needs `tenant_id`, forced RLS, composite foreign keys and grants for `nasiya_app` in the same migration.
- Terms of a confirmed agreement never change. Receipts say they are not fiscal.
- An operation of `server/app-api.ts` only grows: installed apps are older than the site, so nothing there is renamed, removed or made required.
- Synthetic data only, everywhere. The repository is public: no real names, phone numbers, emails or secrets.

## Commands

| Command | Use |
|---|---|
| `npm run check` | lint, typecheck, tests, build; prints failures only. `-- --quick` leaves out the build |
| `npm run i18n -- get <text>` / `set <key> "<uz>" "<ru>"` | read or write interface text in both languages |
| `npm run shots -- home app app/pos` | one picture per page: desktop and phone, uz and ru, with a synthetic store |
| `npm run release` | build, migrate and deploy what is merged; CI does it after every merge ("Release" in DEPLOYMENT_AND_OPERATIONS) |
| `npm run backup:restore -- daily/<key>` | restore a nightly backup locally and compare it with the live database ("Backups and restore" there) |
| `npm run db:local -- start` | local PostgreSQL (port 5433); in the cloud `scripts/cloud-setup.sh` does this |

## What to read, and only when needed

| Task | Document |
|---|---|
| Behaviour of a screen | the matching section of [USER_FLOWS](USER_FLOWS.md) |
| Tables, instalment and allocation algorithms | [DATA_MODEL](DATA_MODEL.md) |
| Why something is the way it is | one entry of [DECISIONS](DECISIONS.md) (`graphify section "D-029"`) |
| Isolation, auth, audit | [SECURITY](SECURITY.md) |
| Money invariants the tests cover | [TEST_PLAN](TEST_PLAN.md) |
| The mobile app: how it runs, what it has | [MOBILE_APP](MOBILE_APP.md) |
| Hosting and release | [DEPLOYMENT_AND_OPERATIONS](DEPLOYMENT_AND_OPERATIONS.md) |
| Law (PQ-294, personal data) | [COMPLIANCE_RESEARCH](COMPLIANCE_RESEARCH.md) |

[ARCHITECTURE](ARCHITECTURE.md) still names Vercel and R2 as hosting: that was the plan of 2026-12-21, not what runs.
`docs/archive/` holds the original brief, requirements and finished plans. Do not read it unless asked; requirement IDs in code comments (`PRD D-5`) point there.
