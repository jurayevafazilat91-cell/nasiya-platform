# Plan: heavy work of Tally AI on an open model without a key

**Source**: the owner's request and answers of 2026-12-30. **Status**: approved by the owner on 2026-12-30, who also asked for all work and checks to run in the cloud, with merge and deploy when they pass. Task 0 decides about Task 1.
**Complexity**: Medium (one gate, then three pull requests, each one can be the last).

## What the owner decided

- The API keys stay. Heavy work goes to an open model that needs no key.
- Fears: money leaving, limits running out. Budget $0 now, up to $5 a month once a real store pays.
- Heavy work, both wanted: (A) an analysis of the store on a button, (B) products from a photo of a supplier's invoice.
- Up to 20 seconds of waiting is fine. No legal entity, so the state programme for free computing power is not used.

## Choice

**Gemma 4 26B A4B on Cloudflare Workers AI** (`@cf/google/gemma-4-26b-a4b-it`), already connected through `env.AI` and already reading receipts. No key, no server, open licence, reads pictures, 10,000 free neurons a day; over that the Free plan answers with an error, not a bill (it may come late, see the allowance).

| | Neurons per 1M tokens in / out | One chat answer | Answers a day if nothing else runs |
|---|---|---|---|
| Llama 3.3 70B (reserve today) | 26,668 / 204,805 | ~29 measured | ~340 |
| Gemma 4 26B A4B | 9,091 / 27,273 | ~9 calculated | ~1,100 |

Not built: own server, Ollama on the owner's laptop (8 GB of memory), Oracle (no graphics card), Colab, Kaggle, Modal, a queue, a cache, one more provider.

## What was tried on 2026-12-30

One prompt with synthetic figures in Cloudflare's public playground, both models side by side. One run, so a hint and not a measurement.

- **Llama** put the agreement due today first and the one 59 days late last. Same fault as in D-046.
- **Gemma with thinking on** (the default) needed more than 20 seconds, ended without any text and left only its thinking. The draft in it had every sum right and the right order: 59 days late, 14 days late, due today.
- So thinking has to be off, and **Gemma without thinking is not measured for text yet**. Task 0 does that.

## Patterns to mirror

| Category | Source | Pattern |
|---|---|---|
| A task and its models | `server/ai/config.ts:20` | `TASKS`: budget, tokens, chain |
| A call that never throws | `server/ai/router.ts:13` | `callAi(task, prompt, accept)`; a refused answer is no answer |
| Photo to fields | `lib/receipt.ts`, `server/services/receipt.ts`, `app/api/receipt/[slug]/route.ts` | strict zod, JPEG and size check, nothing kept |
| Daily limit of a store | `server/services/assistant.ts:32` | `countAsk(actor, action, limit)`, counted first |
| No unknown sums | `lib/assistant.ts:342` | `onlyKnownNumbers(answer, figures)` |
| Figures by code | `server/services/reports.ts:200`, `:260` | `salesReport`, `periodTotals` |
| Tests | `tests/unit/ai.test.ts`, `tests/unit/receipt.test.ts`, `tests/integration/assistant.test.ts` | mocked provider, real database |

## Tasks

### Task 0: gate, is Gemma good enough for chat (no code in the repository)

- **When**: after 05:00 Tashkent, when the free neurons are back.
- **Where**: a cloud thread, through the Cloudflare connector: `exam.js` on the branch `claude/gemma-exam` is one function for its `execute` tool, `expected.md` says what each answer needs. No key and no computer.
- **Action**: replay the 51 saved questions on Gemma with `enable_thinking: false`, twice, about 460 neurons a run. Read the answers; the automatic mark passed wrong ones before.
- **Pass**: at least 46 of 51 in both runs (Llama's worst good run), right language, no wrong sum that `onlyKnownNumbers` lets through, each answer within 9 seconds (what is left of the 14 after Groq's 5).
- **Fail**: Llama stays the reserve, Task 1 is dropped, Tasks 2 and 3 keep their own gates.

### Task 1: PR "Gemma as the reserve"

| File | Action | Why |
|---|---|---|
| `server/ai/config.ts` | UPDATE | `chat.chain: [QWEN, GEMMA]`, `LLAMA` removed. Groq stays first: its 100 questions a day save neurons for heavy work |
| `server/ai/providers.ts:68` | UPDATE | `enable_thinking: false` for text too; today only a picture sends it |
| `tests/unit/ai.test.ts` | UPDATE | a text question to Workers AI goes out with thinking off |
| `docs/DECISIONS.md` | UPDATE | D-051 with the exam's result |

- **Validate**: `npm run check`. The unit test covers the order of the models; the live site is not made to fail over on purpose.

### Task 2: PR "Analysis of the store" (A)

- **Gate first**: 10 synthetic stores (growing, falling, no sales, no debt, one huge late debt, money collected down while sales are up, ...). Pass: 9 of 10 without a wrong statement, and the text says something the rows of figures do not. If it only repeats them, it is not built: code already shows the figures for nothing.
- **Figures, all by code**: `assistantContext` (this month against the same days of the last one, lists of debts) plus the share of late debt and the five best-selling products (name, quantity, revenue). No names, no phones. **No margin per product**: with the revenue it gives away the cost, and D-047 says the cost never leaves.
- **Order of risk by code** (longest late, then largest late), handed over as a finished list. The model explains, it does not choose (D-046).
- **Guard**: `onlyKnownNumbers`, plus every percent in the answer has to be in the figures. The present guard skips numbers shorter than four digits, so a wrong "69%" would pass.

| File | Action | Why |
|---|---|---|
| `server/ai/config.ts` | UPDATE | `analysis: { budgetMs: 20_000, maxTokens: 700, chain: [{ ...GEMMA, timeoutMs: 20_000 }] }` |
| `server/services/assistant.ts` | UPDATE | `analyseStore(actor, locale)`, own action `assistant.analysis`, 5 a day per store |
| `lib/assistant.ts` | UPDATE | lines for products and share of late debt, percent check |
| `app/api/assistant/[slug]/route.ts` | UPDATE | second kind of request, same checks |
| `app/app/[slug]/assistant/assistant.tsx`, `answers.tsx` | UPDATE | a ready question; the card shows the code's figures at once and the text under them when it comes |
| `messages/uz.json`, `messages/ru.json` | UPDATE | skill `matn` |
| `tests/unit/ai.test.ts`, `tests/integration/assistant.test.ts` | UPDATE | no name, phone or cost in the prompt; wrong percent refused; limit |

- **When the model is off or fails**: the figures stay on the card and one line says that the explanation did not come.
- **Validate**: `npm run check`, `korinish` (phone and desktop, uz and ru).

### Task 3: PR "Products from an invoice" (B)

- **Gate first**: 12 synthetic invoices of 5 to 20 rows as phone photos (skewed, shadow), some with a VAT column, some in dollars, some in Russian. Pass: 95% of rows right and **no wrong cost that the arithmetic check misses**. Then 3 to 5 real ones from the owner with names and tax numbers covered.
- **Sharpness**: Gemma turns a picture into at most 1,120 pieces whatever its size, so a larger photo alone does not help. Try in this order: as today, `image_url.detail: "high"` (in Cloudflare's schema; whether Gemma obeys it is unknown), the photo cut into two or three strips.
- **Read per row**: name, printed code, quantity, price, sum; for the page: currency, whether VAT is inside, printed total.
- **Checked by code**: quantity x price = sum, rows = total. A row that does not add up is marked, never dropped or repaired.
- **Cost**: with VAT when the invoice has it. Another currency than soʻm: the cost stays empty.
- **What an invoice cannot give**: the selling price and often the SKU, both required by `lib/validation.ts:58`. The seller types them. **The quantity is not stored**, because the product counts no stock (D-027).
- **Saving**: each row fills the existing "add product" form, saved one by one through `createProductAction`. A product with the same SKU or name is marked as already there. No bulk write.

| File | Action | Why |
|---|---|---|
| `lib/invoice.ts` | CREATE | strict zod and arithmetic; `wholeSum` shared with `lib/receipt.ts` |
| `server/services/invoice.ts`, `app/api/invoice/[slug]/route.ts` | CREATE | receipt pattern, own action, 10 a day per store |
| `server/ai/config.ts`, `providers.ts` | UPDATE | task `invoice`: 20 s, 1,500 tokens, `[GEMMA]`; strips if the gate needs them |
| `app/app/[slug]/receipt-photo.tsx` | UPDATE | `asJpeg` moves to a shared file |
| `app/app/[slug]/products/` | UPDATE | button, list of rows, filled form |
| `messages/*.json`, `tests/unit/invoice.test.ts`, `docs/DECISIONS.md`, `docs/RISKS_AND_OPEN_QUESTIONS.md` R16 | CREATE / UPDATE | texts, tests, the exception: supplier's name, tax number and cost go to Cloudflare only |

- **Validate**: `npm run check`, `korinish`, one real invoice on the owner's phone.

## Allowance and money (calculated from the price list, not measured)

- One store at all its limits in a day: 40 questions x 9 + 60 receipts x 5 + 5 analyses x 64 + 10 invoices x 55 = about 1,500 neurons, so about **6 such stores** on the free 10,000.
- All tasks share the 10,000, and the router rests the whole provider when they are gone. Heavy work could so switch off receipts and the reserve until 05:00; the small limits of A and B are there for that.
- Workers Paid is $5 a month and keeps the free 10,000 a day, then $0.011 per 1,000. Ten stores at every limit: about $6.70 a month.
- **The free limit stops late, but it does not bill.** On 2026-12-29 the exams used about 31,000 neurons within one hour before error 4006 came. That error is given to the Free plan only.
- **On the Paid plan extra use is billed instead of refused.** Before paying: a spending limit for Workers and Durable Objects (Cloudflare has them since 2026-11-13). It does not cover Workers AI; that needs AI Gateway's spend limit, with the gateway's logs switched off, or only the daily limits in the code. Cloudflare says a limit is not an exact maximum.
- The exam and the live site share the 10,000: at most two exam runs on one day.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Gemma without thinking is worse than Llama | Medium | Task 0 decides; nothing is switched before |
| Small print of an A4 invoice is not read | High | gate, `detail`, strips; if it fails, B is not built |
| The analysis only repeats figures | Medium | the gate asks exactly that |
| Fluent text with a wrong reason | Medium | order and percents by code, the "AI wrote it" line stays |
| A free offer changes or ends | Medium | the model is one line in `config.ts`; without it figures, forms and payments work as before |
| Personal data law, data abroad | Open | question G1/R4 for counsel before real customers; no names in A, B sends no customers |

## Acceptance

- [ ] Task 0 has a written result, also when it fails
- [ ] Each PR: own branch from `platform/foundation`, `tekshir`, `korinish`, `matn`, `chiqar`
- [ ] No name, phone or product cost in a text prompt (test)
- [ ] With the model off, every page still works (test)
- [ ] D-051 and following record what was chosen and why
