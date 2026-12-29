# Compliance Research

> Technical research, **not legal advice**. Nothing here states that the product is compliant. Legal sign-off status: **not obtained** (gates G1, G2 in [RISKS_AND_OPEN_QUESTIONS.md](RISKS_AND_OPEN_QUESTIONS.md)). Until sign-off, only synthetic data is used.

Checked: 2026-12-21; PQ-294, BHM, ZRU-33 and ZRU-301 read again on lex.uz on 2026-12-29.

## 1. Sources

| Source | What | How read | Label |
|---|---|---|---|
| [PP-294 (ru), lex.uz](https://lex.uz/ru/docs/8407553) / [ПҚ-294 (uz)](https://lex.uz/uz/docs/8407544) | Presidential Resolution of 14.08.2026 on installment payment services; published 17.08.2026 | Full Russian text read on lex.uz | Primary, read |
| [LRU-547, lex.uz](https://lex.uz/docs/4831939) | Law on Personal Data | Page served an unofficial English translation without Art. 27¹; consolidated Uzbek/Russian text with 2026 amendments **not read** | Primary, incomplete |
| [kun.uz, 28.03.2026](https://kun.uz/ru/news/2026/03/28/xraneniye-nekotoryx-personalnyx-dannyx-za-predelami-uzbekistana-razresheno) | Amendments to Art. 27¹ in force 27.03.2026 | Read | Secondary |
| [spot.uz, 04.08.2026](https://www.spot.uz/ru/2026/08/04/personal-data-abroad/) | Cabinet of Ministers list (29.07.2026) of 49 countries with adequate protection; breach notification | Read | Secondary |
| [UP-115, lex.uz](https://lex.uz/uz/docs/8283656) | BHM = 440,000 UZS from 01.09.2026; no change for 2027 found by 2026-12-29 | Read | Primary, read |
| [ZRU-33, lex.uz](https://lex.uz/docs/1004490) | Law on consumer credit | Arts. 5, 10, 16 read | Primary, read |
| [ZRU-301, lex.uz](https://lex.uz/acts/1878085) | Law on the exchange of credit information | Arts. 16, 16¹ read | Primary, read |
| [LRU-792](https://lex.uz/docs/6213428), [LRU-1173](https://lex.uz/docs/8471674) | E-commerce law and 2026 amendments | **Not read** | — |

## 2. Personal data (LRU-547, Art. 27¹ as amended 2026)

Per secondary sources (primary consolidated text not yet read):

- Must be stored in Uzbekistan: biometric data; genetic data; data of users of telecommunications operators' services operating in Uzbekistan.
- Other personal data may be stored and processed abroad if one condition holds: the country is recognized as providing equivalent protection (Cabinet of Ministers list); or the operator adopts approved standard contractual clauses / binding corporate rules; or the operator complies with approved international standards.
- The list approved 29.07.2026 has 49 states/territories, including Germany, the Netherlands, Ireland, the USA, Singapore, Japan and South Korea.
- Transfers to listed countries may be automatic without notifying the authority; leaks during cross-border transfer must be reported within 24 hours, with causes and measures within 72 hours.

### Data classification (planned collection)

| Category | Examples | Collected in MVP | Notes |
|---|---|---|---|
| Staff identity | name, phone, email, password hash | Yes | Password hash via auth library only |
| Customer contact | full name, phone(s), optional address | Yes | Minimum needed for agreement and contact |
| Customer financial records | agreements, schedules, payments, credit | Yes | Store's commercial records |
| Device identifiers | IMEI, serial | Yes | Linked to a customer through a sale |
| Communication consent | per-channel opt-in, timestamps | Yes | |
| Identity documents | passport number/scan | **No** (default off) | Would raise sensitivity and breach impact |
| Biometric / genetic | — | **Never** | Must stay in Uzbekistan by law |
| Telecom subscriber data | — | Not as a telecom operator | Q: does a customer phone number held by a store count? Our assumption: no — **counsel** |
| Card data | — | **Never** | |

### Open legal questions

1. Consolidated wording of Art. 27¹ and implementing rules (read primary text).
2. Is a store-held customer phone number "data of users of telecom operators' services"? (R3)
3. Who is the operator / owner of the personal-data database: each store, the platform, or both? Is registration of the database required?
4. Is Telegram (for reminders) a transfer to a listed country? (R4)
5. Retention periods for financial records vs deletion requests.

## 3. Installment sales — PQ-294 (primary text read)

Key clauses as read on lex.uz (Russian text, our English summary):

| Clause | Content | Product impact |
|---|---|---|
| 2 | Installment-payment operators organized from 01.01.2027 | Context |
| 3(а) | Installment service = a legal entity pays the seller instead of the consumer, consumer repays with commission; **excludes direct sale by the seller to the consumer** | Store-managed installments are not an "operator service" by this definition (Inferred) |
| 3(д) | Real estate and restricted goods cannot be the object | Electronics fine |
| 3(ж)(i) | Object value ≤ 250 BHM | Warning F-4 (≈110 mln UZS at BHM 440,000) |
| 3(ж)(ii) | Commission/markup shown separately | Disclosure F-3 |
| 3(ж)(iii) | Besides principal, all payments (commission, penalties, other liability) ≤ half of the installment amount per year | Configurable warning; no automatic penalties (D-007); exact meaning → counsel (Q-L1) |
| 3(ж)(iv) | Early repayment in full or part at any time without penalty or commission | F-5 |
| 3(ж)(v) | Max term 12 months; longer = consumer credit | Warning F-4 |
| 3(и) | Operators: digital identification, credit-bureau exchange, Central Bank debt-burden limits | Not in MVP (D-003) |
| 3(к) | Organizations giving commodity consumer credit, quarterly turnover > 500 mln UZS and installment share ≥ 50% (except manufacturers): must register in the Central Bank registry and meet operator requirements | Monitor J-4 in the reports, tab "Savdo" (D-043) |
| 4 | From 01.01.2027, commodity-credit organizations need not report contracts up to 3 BHM to credit bureaus | Implies reporting may be expected above 3 BHM (Inferred) → counsel |
| 6(б) | Base price, commission/markup and full cost shown in same-size letters at points of sale and on e-commerce platforms | Storefront S-1 and POS disclosure F-3 |
| 7(б) | Central Bank and Tax Committee to define by 01.12.2026 how to identify organizations subject to registration | Checked 2026-12-29: a draft of the Central Bank's procedure (project 11669, discussion closed 2026-12-01); no source reports its adoption. By the draft the organization works out its share each quarter as instalment turnover with its income ÷ all turnover (Tax Code Art. 239) × 100 and applies by the 20th of the month after the quarter; the Tax Committee sends its own list by the 15th. Open for counsel: whether Q4 2026 counts, whether sole traders are covered |

**Whom the limits bind.** 250 BHM, 12 months, half a year's amount and early repayment (3(ж)) are written for operators. A store that sells its own goods in instalments is outside that definition (3(а)), so for it they are advice, and over 12 months is not banned. A store over both thresholds of 3(к) must meet the operators' requirements; whether that includes the limits of 3(ж) is not clear from the text. This is why the program warns and does not block (D-044, G2).

**Laws already in force for a store that sells in instalments** (our reading, for counsel to confirm):

| Law | Content | Product |
|---|---|---|
| ZRU-33 Art. 5 | Commodity consumer credit is payment for goods by instalments, so a store's own instalment sale appears to be one | Answers part of Q-L2 |
| ZRU-33 Art. 10 | The contract names the buyer's identity document and address | The program does not store passports (section 2); the address is optional → counsel |
| ZRU-33 Art. 16 | On early repayment interest is due only for the time the credit was used | Whether a fixed markup has to be reduced → counsel |
| ZRU-301 Art. 16 | Organizations giving commodity credit report to a credit bureau; from 01.01.2027 not for contracts under 3 BHM (1,320,000 UZS) | Not in the product (D-003) → counsel: sanction, sole traders |
| ZRU-301 Art. 16¹ | A person may forbid credit to themselves; whether a store must check it is not clear | → counsel |

## 4. Other requirements to check

| Topic | Status |
|---|---|
| Online cash register / fiscal receipts for payments received in store | Not verified (Q-L4) |
| Validity of paper agreement vs e-signature (E-IMZO) | Not verified (Q-L5) |
| Consumer protection rules on returns of technically complex goods | Not verified |
| Advertising rules on installment offers (PQ-294 6(а)) | Read: misleading commission information is prohibited |

## 5. Hosting conclusion (provisional)

If counsel confirms the secondary-source reading, storing ordinary customer contact and financial records in Germany (Neon `aws-eu-central-1`, Vercel `fra1`, R2 EU jurisdiction) is a plausible lawful option, because Germany is reported on the 29.07.2026 list. This is **unconfirmed**; storage stays behind adapters so a provider in Uzbekistan can be substituted without rewriting business logic.

## Sign-off record

| Date | Reviewer | Scope | Result |
|---|---|---|---|
| — | — | — | Not reviewed |
