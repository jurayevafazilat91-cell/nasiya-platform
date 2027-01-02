# The mobile app

The seller's app for iPhone and Android, in `mobile/` (Expo SDK 58, Expo Router, TypeScript). Why it is built this way: D-057 in [DECISIONS](DECISIONS.md).

## How it works

- **No logic of its own.** A screen asks `POST /api/m/<operation>` and shows the answer. The operations are in `server/app-api.ts`; each one calls a service that the pages call too. Sums, states and dates come from the server; `lib/dates.ts`, `lib/money.ts`, `lib/dashboard.ts` and `messages/*.json` are shared with the site through the alias `@/`. The app's own files are `~/` (`mobile/src`).
- **Types.** `mobile/src/lib/api.ts` takes the types of questions and answers from `server/app-api.ts`; only types, so no server code gets into the app. A wrong name fails in `npm run typecheck`.
- **`lib/wire.ts`** carries `bigint` and `Date` through JSON.
- **Two keys.** The session's signed token is kept in the phone's secure storage and sent as `Authorization: Bearer`; the code's token is kept in memory only and sent as `x-nasiya-pin`. 401 opens the sign-in, 423 the code.

**An installed app is older than the site.** Nobody is made to update, so an operation may get new fields and new optional inputs, but nothing in `server/app-api.ts` is renamed, removed or made required while an app that uses it is installed. Add a new operation instead.

## Commands (in `mobile/`)

| Command | Use |
|---|---|
| `npx expo start` | a QR code for Expo Go on a phone in the same Wi-Fi; the app talks to the live site |
| `npm run web` | a preview in the browser against the site on this computer (`npm run dev` in the root). Tabs and headers look different there |
| `npm run typecheck`, `npx expo-doctor` | checks |
| `npx expo export --platform android` | does it bundle (also `ios`) |

`EXPO_PUBLIC_SITE` points the app at another site. Install packages with `npx expo install`. The root's lint, typecheck and tests leave `mobile/` alone; what the app shares with the site is tested in `tests/unit/mobile.test.ts` and `tests/integration/app-api.test.ts`.

## Screens

| Part of the site | In the app |
|---|---|
| Sign-in, the cabinet's code, idle lock | yes; sign-up, a new password and Google open on the site or are not there |
| Start page: figures, who has to pay, sales of the week | yes |
| Customers: list, search, page, new, edit | yes; merging, removing and the portal link are not |
| Agreement: schedule, payments, confirmation, dispute, reminder | yes; the contract for printing is not |
| Taking a payment, receipt, reversal | yes |
| Payments of the last 30 days | yes; other periods and reconciliation are not |
| Language, lock, sign-out, choice of store | yes |
| Sale: search, cart, discount, cash or instalments with a live schedule, a new customer on the way | yes, as pages of their own (`app/sell`, the cart in `components/cart.tsx`); reading an IMEI with the camera is not |
| Receipt of a sale, return, cancellation, sales of the last 30 days | yes; printing and other periods are not |
| Products, prices, photos of goods | next |
| Reports, settings, Tally AI | after it |

## Before the stores

- A try on real phones: the tab bar, sheets, keyboard, swipes, SMS and calls. Nothing of this shows in the browser.
- Apple Developer Program (99 USD a year) and a Google Play account; a new personal Play account also needs 12 testers for 14 days. The owner decides about the cost.
- A privacy policy page and gate G1 (counsel on personal data).
