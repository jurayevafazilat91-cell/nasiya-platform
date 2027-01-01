# Risks and Open Questions

Last reviewed: 2026-12-21. Owner of each item is the project owner unless stated. Decisions referenced as D-xxx are in [DECISIONS.md](DECISIONS.md).

## Blocking gates

| Gate | Blocks | Needed to close |
|---|---|---|
| G1 — Legal sign-off on personal data (Art. 27¹ LRU-547 as amended 2026, database registration, cross-border transfer) | Any real customer data | Written opinion from qualified Uzbek counsel; update [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md) |
| G2 — Legal reading of PQ-294 for retailer-managed installments | Marketing claims of compliance; enabling caps as hard blocks | Counsel opinion on clauses 3(ж), 3(к), 4, 6(б) |
| G3 — Hosting plans allow commercial use | Pilot with real stores | Re-read Vercel/Neon/Cloudflare terms; choose paid plans if needed |
| G4 — Backup and restore drill passed | Pilot | Passed on synthetic data 2026-12-25 (DEPLOYMENT_AND_OPERATIONS, "Restore drill log"); repeat before the first real store |

## Risk register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | PQ-294 interpretation differs from ours (e.g. the "half of the annual installment amount" cap, early-repayment markup rebate) | Medium | High | Rules are configurable, default to warnings; legal review (G2) |
| R2 | A tenant falls under PQ-294 3(к) and needs DTI checks, identification and credit-bureau reporting that MVP does not provide | Medium | High | Turnover/share monitor and warning; export; separate phase (D-003) |
| R3 | Customer phone numbers classed as "telecom subscriber data" that must stay in Uzbekistan | Low (our assumption) | High | Counsel question; keep storage behind adapters so a local provider can be used |
| R4 | Telegram notifications transfer personal data abroad | Medium | Medium | Opt-in only; no names or phone numbers in customer messages; the seller's daily list has customers' names, and a receipt the customer sends is copied to the seller's chat (D-035); the seller's questions in the bot bring sales, profit and customers' names there, and a phone that is not locked shows them to anybody (D-056). The bot is live for synthetic data; counsel review before a real customer |
| R5 | Drizzle ORM is pre-1.0 | Medium | Medium | Pin versions; review SQL migrations; integration tests |
| R6 | RLS tenant context leaks across pooled connections | Low | High | `set_config(..., true)` inside each transaction; automated test against the real pooler |
| R7 | Free tiers mistaken for production reliability (Neon Free keeps 6 h history, 1 snapshot) | High | High | Nightly encrypted dump to R2 (D-031), up to a day of work can be lost; paid Neon plan for the pilot; G4 |
| R8 | Our receipts mistaken for fiscal receipts | Medium | Medium | Label "not a fiscal receipt"; check online cash-register rules |
| R9 | Concurrent sales oversell the same unit | Medium | High | Row locks / conditional updates; concurrency tests |
| R10 | Cross-tenant data exposure through an unscoped query | Low | Critical | Composite FKs, RLS, server-derived tenant context, isolation tests per module |
| R11 | Retail stores with unstable internet lose work | Medium | Medium | Idempotent retries in MVP; offline queue is a later phase |
| R12 | Everything runs in one Durable Object on the free plan: when a daily limit is reached, the site answers with errors until 00:00 UTC | Low with 1–3 stores | High | Watch the usage in Cloudflare; Workers Paid ($5 a month) lifts the limits |
| R13 | `npm audit`: 4 moderate advisories (GHSA-67mh-4wv8-2f99, esbuild ≤0.24.2) reached only through `drizzle-kit` → `@esbuild-kit/*`, the migration CLI. npm also counts it under `--omit=dev` because `better-auth` declares `drizzle-kit` as an optional peer. The advisory concerns esbuild's dev server, which nothing here starts; `audit fix --force` would downgrade drizzle-kit | Low | Low | Not imported by the app bundle; CI audit fails on high+; re-check on each drizzle-kit release |
| R14 | Letters leave from one free Gmail mailbox (D-032): Google may block it, and it stops at some 500 letters a day | Low at 1–3 stores | High: no sign-up, no password reset | 10 requests an hour per client; "Email delivery failed" in the Worker log; move to a provider with our own domain by changing `SMTP_URL` |
| R15 | In production (email verification on), a new owner's store name and slug are not kept between sign-up and first sign-in; they re-enter them on `/app/new` | Medium | Low | Acceptable for pilot; store pending store details with the account if it becomes a problem |
| R16 | A free question to the assistant leaves for Groq or Cloudflare (D-045), a photo of a receipt with the name on it (D-049) and of a supplier's document with names, tax numbers and bank accounts (D-055) for Cloudflare only, a question said aloud for Google (D-050): sums, dates and agreement numbers, and whatever the seller types; since D-056 also what a customer types in the bot, with their own sums and dates | Medium | Medium | Customers' names and phones are replaced before sending; the settings say so (D-054), the window itself no longer does. A misspelt name is not recognised, and a name said aloud reaches Google: counsel together with R4 before real customers |

## Open questions

| ID | Question | Who answers | Default until answered |
|---|---|---|---|
| Q-L1 | Does PQ-294 3(ж)(iii) mean non-principal payments ≤ half of the installment amount per year? | Counsel | Warning at a configurable threshold (default 50% annualized) |
| Q-L2 | On early full repayment, must the unearned markup be reduced? | Counsel | Allow early repayment without penalty; markup unchanged; configurable later |
| Q-L3 | Is personal-data database registration still required after the 2026 amendments, and by whom (platform or each store)? | Counsel | Treat as required; document data categories |
| Q-L4 | Which online cash-register / fiscal receipt rules apply to installment payments received by a store? | Counsel / accountant | Our receipt is non-fiscal |
| Q-L5 | Is a paper agreement plus staff-recorded acknowledgement acceptable proof? Is E-IMZO needed? | Counsel | Paper signature in MVP |
| Q-L6 | Content of LRU-1173 (e-commerce amendments) relevant to storefronts | Research + counsel | Storefront shows catalog only, no online orders |
| Q-P1 | Subscription prices and quotas | Owner + market test | Configurable plan table; no prices hard-coded |
| Q-P2 | Transactional email provider | Owner (account) | Gmail, D-032. Counsel: store owners' addresses pass through Google |
