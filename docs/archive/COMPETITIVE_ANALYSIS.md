# Competitive Analysis

Checked: 2026-12-21, built-in browser (Chromium), desktop and 375×812 mobile for Shaffof Nasiya, desktop only for others. Only public pages were inspected; no accounts were created, no forms submitted.

Evidence labels: **Observed** (seen and/or interacted with on the page), **Stated** (claim in the site's own copy), **Inferred** (our conclusion), **Not verified**.

These are research references, not templates. No code, text, branding or distinctive layouts are copied.

## Shaffof Nasiya — https://shaffof-nasiya.vercel.app/ (owner's reference)

**What was inspected:** landing page (all sections), FAQ (expanded), registration form fields (not submitted), mobile layout.
**Not inspected:** dashboard, agreement creation, customer page, Telegram bot — all behind sign-up.

| Item | Finding | Label |
|---|---|---|
| Tech | Plain JS single-page app, hash routes (`#/kirish`, `#/royxat`), `app.js`, QR library from CDN | Observed |
| Storage | "MongoDB cloud database", each seller sees only own sales, passwords encrypted | Stated |
| Sign-up fields | Name, store name, phone (+998), password (≥ 6 chars); no phone verification step visible | Observed |
| Agreement card | Customer, two phones, passport, model, colour, storage, 15-digit IMEI with check digit | Stated |
| IMEI | Rejects invalid check digit; warns if the same phone is put on installment twice | Stated |
| Partial payment | Any amount, allocated oldest month first; last payment can be cancelled with one button | Stated |
| Transparency | Customer page shows cash price, installment total and overpayment (amount, %); customer answers 3 questions and gets an "understood and signed" mark | Stated |
| Reminders | Owner digest via Telegram 09:00; customer reminders 3 days before and on due date after starting the bot via QR | Stated |
| Plans | Free: up to 30 active installments; Pro: 199,000 UZS/month (unlimited, auto reminders, Excel export, multiple sellers "coming soon") | Stated |
| No inventory, POS, branches | Not mentioned anywhere on the site | Inferred |
| First paint | Hero headline grey on near-black with large empty area; may be mid-animation | Observed (medium confidence) |

## Savora — https://savora.uz/

| Item | Finding | Label |
|---|---|---|
| Scope | Warehouse, POS/cash desk, installments, debts, branches; 14 business verticals | Stated |
| Installments | Price, down payment, monthly schedule, partial and early payment | Stated |
| IMEI | Per-device IMEI with a "shared blacklist" | Stated |
| Permissions | Per-staff rights: sell, discount, cancel, see purchase price, reports | Stated |
| PQ-294 | Explains 2027 rules; "coming soon": 12-month / 50% warnings, separate price breakdown, quarterly turnover monitor | Stated |
| Security | "Each store in a separate database", backups; shared barcode-name dictionary across stores | Stated |
| AI | Assistant answering questions and creating tasks, rolling out gradually | Stated |
| Apps | Android APK, iOS App Store, Telegram mini-app sign-in | Stated |
| Plans | 249,000 / 499,000 / 1,290,000 UZS per month; 7-day trial, no card | Stated |

## Avtomato — https://avtomato.uz/uz

| Item | Finding | Label |
|---|---|---|
| Scope | Installment automation, online store builder, SMS reminders, loyalty, QR pay (MIR/SBP), warehouse, HR | Stated |
| Scoring | Customer scoring, credit history, state databases | Stated |
| Devices | Apple/Android device management and UZIMEI | Stated |
| Contracts | Auto-filled contracts with passport data | Stated |
| Fiscal | "Giving customers tax receipts" | Stated |
| Plans | Pricing page not inspected | Not verified |

## Nasiyah — https://nasiyah.uz/

| Item | Finding | Label |
|---|---|---|
| Form | Mobile app (App Store, Google Play) | Stated |
| Contracts | Digital contract signed by customer on their phone; statuses incl. "awaiting signature", draft | Stated |
| Payments | Customer-reported "incoming payments" that the store confirms or rejects; partial, deferred, full | Stated |
| Currency | Mock-ups show USD amounts | Observed |
| Coming soon | IMEI blocking when overdue; payment history control | Stated |
| Free tool | Installment price calculator | Stated |

## Daftaron — https://daftaron.uz/

| Item | Finding | Label |
|---|---|---|
| Scope | Simple debt notebook: customers, debts, repayments; supplier debts | Stated |
| Reminders | SMS to customer at chosen hour, configurable repeat and max count; evening Telegram digest | Stated |
| Overdue | Aging groups 1–7, 8–30, 30+ days | Stated |
| Staff | Each staff member signs in with own number; owner sets permissions | Stated |
| UX | Uzbek Latin, Uzbek Cyrillic, Russian; dark mode; keyboard shortcuts on desktop | Stated |
| Plans | 29,000 / 59,000 UZS per month; SMS packages | Stated |

## Feature matrix

`✓` stated, `–` not found on public pages, `~` partial/"coming soon".

| Capability | Shaffof | Savora | Avtomato | Nasiyah | Daftaron | **Ours (MVP)** |
|---|---|---|---|---|---|---|
| Onboarding self-serve | ✓ | trial/demo | trial | ✓ | ✓ | ✓ |
| Branches | – | ✓ | ✓ | – | ✓ (stores) | ✓ |
| Staff permissions | ~ | ✓ | ✓ | – | ✓ | ✓ |
| POS / cash sale | – | ✓ | – | – | – | ✓ |
| Inventory | – | ✓ | ✓ | – | – | ✓ |
| IMEI / serial | ✓ (on agreement) | ✓ | ✓ | ~ | – | ✓ (per unit) |
| Installment schedule | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| Partial / early payment | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Payment reversal with audit | ~ (cancel last) | – | – | – | – | ✓ |
| Cash sessions / reconciliation | – | ✓ (kassa) | – | – | – | ✓ |
| Reminders | Telegram | Telegram | SMS | ✓ | SMS | in-app (adapters later) |
| Customer portal | ✓ | – | – | ✓ (app) | – | ✓ |
| Cost disclosure | ✓ | ~ | – | – | – | ✓ |
| PQ-294 guardrails | – | ~ | – | – | – | ✓ |
| Reports / export | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| AI | – | ~ | – | – | ✓ | later |
| Offline | – | – | – | – | – | later |
| Scoring / device locking | – | – | ✓ | ~ | – | **never** (D-011) |

## Strengths worth learning from

- Transparent price card and comprehension step (Shaffof).
- Aging buckets and configurable reminder repeat (Daftaron).
- Granular staff permissions including "see purchase cost" (Savora).
- Customer-reported payments confirmed by the store (Nasiyah) — candidate for a later portal feature.
- Plain-language explanation of PQ-294 with sources and a "not legal advice" note (Savora).

## Opportunities (ranked)

| # | Opportunity | Customer value | Effort | Risk | MVP |
|---|---|---|---|---|---|
| 1 | PQ-294 guardrails and turnover/share monitor | High | Medium | Legal interpretation (R1) | Yes |
| 2 | Per-unit IMEI/serial lifecycle tied to sales, returns, transfers, warranty dates on receipt | High | Medium | Low | Yes |
| 3 | Immutable ledger: reversals, customer credit, cash sessions, reconciliation | High | High | Low | Yes |
| 4 | Customer portal with full cost disclosure | Medium–High | Medium | Access security (D-005) | Yes |
| 5 | Keyboard-first POS on tablet and desktop | Medium | Low | Low | Yes |
| 6 | Accessories / bundles in one sale | Medium | Low | Low | Yes (multi-line cart) |
| 7 | Telegram reminders | High | Low | Cross-border data (R4) | After counsel |
| 8 | Repair/service history, warranty claims | Medium | High | Low | Later |
| 9 | Offline queue | Medium | High | Conflict resolution | Later |

## Limits of this analysis

- Only public pages; dashboards and real behaviour not verified.
- Avtomato and Nasiyah pricing not inspected.
- International products (e.g. general POS suites) not researched in this pass.
