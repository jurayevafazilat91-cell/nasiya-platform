# User Flows and Page Inventory

Updated on 2026-12-23 for one seller per store ([DECISIONS](DECISIONS.md) D-029). Sections 3, 4 and 12 (stock, transfers, cash shifts) were removed; the other numbers did not change, because code comments refer to them.

Requirement IDs refer to [PRD.md](archive/PRD.md). "Fail:" lines are the failure paths that must be handled and tested.

## 0. Today's work (B-1)

The start page answers "who has to pay me today?".

1. Four figures, each opens the list behind it: sales today, collected today, cash today, overdue debt.
2. Who has to pay, as a calendar ("Toʻlovlar taqvimi") or as a list ("Kimdan pul olish kerak"); the choice is remembered. Both show the same agreements: late, due today, due in the next four days, and paid in the last ten. The buttons above filter them by state; none pressed means all.
   - Calendar: fifteen days, from ten before today; the arrows and the month show others, from the previous month to the one after next. A row is an agreement. A red bar runs from the due day to today, an orange one is due today, a violet one runs to its due day, a grey one with a tick is on the day the customer paid. Everything an agreement owes up to today is one bar. Pressing a date widens it until the names in it fit.
   - List: a card per agreement in three columns: late, recently paid, and today with the coming ones below it. A card that is late, due today or coming can be carried to "recently paid" (a mouse drags it, a finger holds it a moment first). A window then asks how the customer paid (cash, card or transfer; none is chosen beforehand), the sum and a note. Closing the window records nothing and the card goes back; after recording, the card below shows the sum and a link to the receipt. A smaller sum leaves the customer where they were, with the rest.
3. The card below shows the payment that is pressed (at first the most urgent one); X closes it until another payment is pressed or the page is opened again. "Qoʻngʻiroq" calls the customer. "Eslatma" shows the text and sends it through the store's bot, once a day per agreement; a customer who is not connected gets it from the seller's own phone (SMS) or copied. "Toʻlov qabul qilish" opens the payment form with the amount filled in → section 7, step 3.
4. The week of sales and the five latest operations.

"Tally AI", in the bottom right corner of every store page, opens a window with the same figures; on a computer the page gets narrower and stays in use beside it, on a phone the window covers it. It opens empty (D-054) with three ready questions: whom to ask for money today, reminder texts to send from the seller's own phone, and the largest sums. A free question, typed or said aloud, is answered by a model (D-045, D-050). A photo of a supplier's document becomes a list of goods to add (flow 2).

Agreements that wait for confirmation are named above the list, each with a link to its page. A new store sees what to do first: add a product.

## 1. Sign-up (A-2)

1. Landing → "Roʻyxatdan oʻtish" → name, email, password, store name, store address.
2. Server, one transaction: tenant, slug, membership, audit event.
3. Verification email (where email is configured); then the seller chooses the code of the cabinet (D-052, D-053); then the start page.

Fail: address taken → field error. Email already registered → generic message, to avoid enumeration.

## 2. Catalogue (C)

Products → add: name, price, cost, SKU; optional brand, category, barcode, warranty; whether the product has an IMEI or serial number. A product can have several variants. There is no stock keeping: the IMEI is typed at the sale.

From a supplier's document (D-055): "Tally AI" → choose, drop or paste a photo → a list with names, variants, cost and price → look it over, change the markup, a price or a name, untick what is not needed → one button adds everything. A row whose quantity × price is not its sum is marked, and so is a list that does not make the printed total. Goods the store already has keep their price unless it is changed, and get the new cost. The quantity is shown and not stored. The same in Telegram (D-056): the seller sends the photo to the store's bot, chooses the markup under the list and presses the button; names and prices are changed on the site afterwards.

## 5. Cash sale (E-1…E-4)

1. Sotuv → search by name, SKU or barcode → cart → optional customer → "Naqd savdo".
2. Choose the method. For a device enter its IMEI or serial number.
3. Server transaction: prices from the catalogue, discount limit, IMEI check digit, device not sold before (or the seller confirms that it came back) → sale `completed`, receipt number, audit.

Fail: discount above the store's limit → refused; the limit is in Settings. Network retry → the idempotency key returns the first result.

## 6. Installment sale (E-3, F-1…F-8)

1. Sotuv → cart → customer (required; create with duplicate check) → "Nasiya".
2. Enter markup, down payment, number of months, first due date. The server returns the schedule preview.
3. Disclosure: cash price, markup, total, down payment, schedule. PQ-294 warnings are shown if any.
4. Print the agreement → customer signs → confirm (with "warnings explained" if there are any) → agreement `active`.
5. The down payment is recorded with the sale as the first payment.

Fail: customer leaves before signing → the agreement stays `pending` until the sale is cancelled. Mode "block" and a PQ-294 limit exceeded → cannot proceed.

## 7. Recording a payment (G-1…G-6)

1. From the start page's list, or Mijozlar → customer → agreement.
2. The agreement shows the schedule, the overdue amount and the remaining balance.
3. Enter amount and method → the oldest instalment is paid first, the excess goes to the customer's credit.
4. The receipt opens with the remaining balance. A customer connected to the bot gets the sum and what is left in Telegram.

A customer who paid to the store's card sends the receipt to the bot; it comes to the seller's Telegram with a link to the agreement (D-035).

A question in the bot (D-056): a customer asks about their own debt, the days of payment and the cash prices; the seller asks what the window on the site answers. What the model cannot answer a customer (more time, a discount, "I have paid") gets the store's phone number and the debt, and nothing is passed on.

Fail: double click or retry → the same payment is returned (idempotency). Amount ≤ 0 → field error, the chosen method stays.

## 8. Reversal and refund (G-4, G-5, G-7)

Payment → reverse → reason → reversal record; schedule statuses recompute; a deleted customer whose debt opens again returns to the list; a connected customer is told in Telegram. Refund of customer credit (customer card) → amount ≤ credit balance → refund record.

## 9. Return (E-6)

- Cash sale: choose lines → reason → return document.
- Installment sale: cancelled only while nothing is paid on it; reverse its payments first.

## 10. Customer merge (D-3)

Customer card → merge → name the profile that stays → confirm. Agreements, payments and credit move; the merged profile's links are revoked; audit with both IDs.

Deleting: customer card → tick the confirmation → delete. Without sales the profile is erased; with sales it is hidden from lists and search (`customers.removed_at`) and its links and Telegram chat are disconnected, while receipts, contracts and reports keep it.

Fail: open agreement or money on the balance → refused with the reason.

## 11. Customer link (H-1…H-4)

Customer card → create link → customer opens `/p/{slug}/{token}` → last 4 digits of their phone → remaining balance, next due date, schedule, payments, store contacts.

Fail: 5 wrong digits → locked for 15 minutes; 20 → revoked. Revoked link → "ask the store for a new link". No other customer's data is reachable by changing IDs.

---

## Page inventory and routes

| Route | Audience | Purpose |
|---|---|---|
| `/` | Public | Landing page; a signed-in seller goes straight to `/app` |
| `/sign-up`, `/sign-in`, `/reset-password` | Public | Auth |
| `/lock` | Signed-in seller | The code of the cabinet: choose, type, replace by a link from the email (D-052) |
| `/p/{slug}/{token}` | Customer | Own agreements, schedule, payments |
| `/app`, `/app/new` | Seller | Opens the store; another store |
| `/app/{slug}` | Seller | Today's work |
| `/app/{slug}/pos` | Seller | Point of sale |
| `/app/{slug}/agreements/[id]`, `/[id]/contract` | Seller | One agreement, its payments, the printed contract; there is no list of them (D-039) |
| `/app/{slug}/customers`, `/[id]` | Seller | Customers, credit, customer link, Telegram link |
| `/app/{slug}/products`, `/[id]` | Seller | Catalogue |
| `/app/{slug}/reports` | Seller | Three tabs under one head with the period and CSV: sales (figures, list, types, days, best products), payments (list with filters, reconciliation, methods), debt as of today (age of the delay, worst agreements with a reminder) |
| `/app/{slug}/settings` | Seller | One page: store, installment rules, reminders, Telegram bot, password |
| `/app/{slug}/sales/[id]`, `/payments/[id]` | Seller | Receipts |

## Responsive notes

- Phone (≥ 360 px): the menu opens from the top bar; the list of who has to pay stacks; wide tables scroll inside their card.
- Tablet and desktop: the point of sale uses two columns; the sidebar appears from 1024 px.
