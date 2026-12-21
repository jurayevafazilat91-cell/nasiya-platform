# Deployment and Operations

Status: plan only, 2026-12-21. Nothing is deployed. Production actions require owner approval (Approval Gate B).

## Providers (pilot candidates) — checked 2026-12-21

| Need | Provider | Free allowance (official page) | Limits that matter |
|---|---|---|---|
| Web | Vercel | Hobby: 1M function invocations, 4 active CPU-hours, 100 GB fast data transfer per month ([docs](https://vercel.com/docs/plans/hobby)) | Schedules on Hobby at most once per day ([docs](https://vercel.com/docs/cron-jobs/usage-and-pricing)); commercial-use terms to re-check (G3) |
| Database | Neon | Free: 1 GB/project (20 GB total), 100 CU-hours/project, 5 GB egress, scale to zero after 5 min, 6 h history, 1 snapshot ([docs](https://neon.com/docs/introduction/plans)) | Launch: $0.106/CU-hour, $0.35/GB-month, 7-day history |
| Files | Cloudflare R2 | 10 GB-month Standard, 1M Class A, 10M Class B ops, free egress ([docs](https://developers.cloudflare.com/r2/pricing/)) | Standard storage $0.0185/GB-month for subscriptions from 01.01.2027 |
| Alternative DB | Supabase | Free: 500 MB DB, 1 GB files, paused after 1 week inactivity, 2 active projects ([pricing](https://supabase.com/pricing)) | Pro from $25/month |

Region: Vercel `fra1`, Neon `aws-eu-central-1`, R2 EU jurisdiction — subject to G1.

## Cost model (rough, USD/month, to refine with real usage)

| Stage | Web | DB | Files | Email | Total |
|---|---|---|---|---|---|
| Development | $0 (local) | $0 (local PG 18) | $0 (filesystem) | $0 | $0 |
| Pilot (3–5 stores, synthetic → real after G1) | Vercel paid plan likely needed (price to verify) | Neon Launch: small DB (< 2 GB) ≈ storage $0.70 + compute by hours used | R2 free tier | provider free tier | Low tens of USD |
| Production (100+ stores) | Measure | Measure; consider Scale for SLA | Measure | Measure | Re-estimate after pilot metrics |

Upgrade triggers: DB > 70% of plan storage; compute-hour spend > budget; need for PITR > 7 days or SLA; reminders needing sub-daily schedules.

## Backups and restore

- Nightly `pg_dump --format=custom` by a scheduled GitHub Actions workflow → encrypted → private R2 bucket; keep 30 daily + 12 monthly.
- Provider history/PITR is a second layer, not the backup.
- Monthly restore drill into a clean database: run migrations check, compare row counts and ledger totals; record result here.

## Release process

1. PR → CI (typecheck, lint, unit, integration, build) → preview deployment with a Neon branch and synthetic data.
2. Migrations: reviewed SQL, backward compatible (expand → migrate → contract); run against a copy of the previous schema in CI.
3. Approval Gate B: test evidence, open issues, legal status, cost, rollback plan.
4. Rollback: redeploy previous build; migrations are additive so old code still runs; restore only as last resort.

## Monitoring

- Structured logs with request ID; error tracking without request bodies or personal data.
- Daily job health: last successful run of reminders, outbox, backup.
- Alerts: backup failed, outbox failures > threshold, error rate spike.

## Restore drill log

| Date | Backup | Result | Notes |
|---|---|---|---|
| — | — | Not run | |
