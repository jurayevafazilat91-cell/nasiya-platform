# Product Brief

> **Changed on 2026-12-23 ([DECISIONS](../DECISIONS.md) D-027, D-029):** a store has one seller who can do everything. There are no roles, staff accounts, branches, cash shifts, stock keeping, storefront, plans or platform administration. Read the parts below about them as the original plan.

Working name: **Nasiya Platform** (final brand not chosen). Status: Phase 0, approved direction, no code yet.

## Vision

A dependable operating system for electronics and appliance stores in Uzbekistan that sell both for cash and on store-managed installment (nasiya) terms. Every sale, device, payment and debt is recorded once, correctly, and is visible to the right people only.

## Target users

| User | Context | Main pain today |
|---|---|---|
| Store owner | 1–10 branches, phones / laptops / appliances, often in bazaar or mall shops | Cannot see at a glance how much money is owed, overdue or collected; distrust of staff records |
| Store manager | Runs one branch | Stock and cash mismatches; approvals by phone |
| Salesperson | Many sales per day, at the counter | Paper notebook (daftar) and Excel; manual schedule math |
| Cashier / accountant | Receives installment payments | Partial payments, wrong-branch payments, reversals untracked |
| Warehouse staff | Receives and moves devices | IMEI/serial tracking on paper |
| Customer | Buys on installment | Unclear total price, forgotten due dates, disputes about what was paid |

## Jobs to be done

1. Record a cash or installment sale in under 2 minutes, with stock and money updated together.
2. Know today's collections, what is due today / in 7 days, and what is overdue.
3. Track each serialized device (IMEI/serial) from receiving to sale, return or transfer.
4. Record full, partial, early and excess payments and print a receipt.
5. Show the customer the full price, markup and schedule before they agree, and let them check their balance later.
6. See who changed what, and when.

## Value proposition

- **Correct money:** immutable payment ledger, reversals instead of edits, invariants tested.
- **Transparent installments:** cash price, markup, total and overpayment shown together, in the same font size (PQ-294 clause 6(б)).
- **Electronics-native inventory:** per-unit IMEI/serial lifecycle, warranty on the receipt.
- **Regulation-aware:** warnings for PQ-294 limits (12-month term, 250 BHM price cap, cost disclosure, quarterly turnover/installment-share monitor).
- **Multi-branch and role-based** from day one.

## Boundaries (what the product is not)

- Not a lender, not a credit bureau, not a scoring service. No automated approval or rejection of customers.
- No device locking, no shared blacklists between stores.
- Not a fiscal cash register. Receipts are labelled non-fiscal.
- No online payments, SMS or bank integrations in the first release (adapters only).

## Business model

SaaS subscription with Free/Starter, Pro and Business-style plans. Limits (branches, staff, active agreements, products) live in a plan table. Prices are not fixed yet ([RISKS_AND_OPEN_QUESTIONS.md](../RISKS_AND_OPEN_QUESTIONS.md) Q-P1). Observed market range on 2026-12-21: 29,000–1,290,000 UZS/month ([COMPETITIVE_ANALYSIS.md](COMPETITIVE_ANALYSIS.md)).

## Key assumptions

| Assumption | Validation |
|---|---|
| Owners will pay for correctness and multi-branch control over a cheaper "debt notebook" app | Pilot with 3–5 stores |
| Paper-signed agreements are acceptable in MVP | Counsel (Q-L5) |
| Most tenants are below the PQ-294 3(к) thresholds | Turnover monitor data in pilot |
| Web on phone/tablet is good enough without native apps | Pilot usability sessions |

See [DECISIONS.md](../DECISIONS.md) for approved decisions and [PRD.md](PRD.md) for requirements.
