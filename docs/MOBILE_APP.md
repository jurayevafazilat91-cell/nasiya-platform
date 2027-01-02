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
| `node scripts/app-icon.mjs` (in the root) | draws the icon again into `mobile/assets`: iPhone, Android's layers, the opening screen |

`EXPO_PUBLIC_SITE` points the app at another site. Install packages with `npx expo install`. The root's lint, typecheck and tests leave `mobile/` alone; what the app shares with the site is tested in `tests/unit/mobile.test.ts` and `tests/integration/app-api.test.ts`.

## Screens

Every part of the seller's site is in the app. Routes are in `mobile/src/app`.

| Part of the site | In the app |
|---|---|
| Sign-in, sign-up, a new password, a new store, the cabinet's code, idle lock | `sign-in`, `sign-up`, `reset-password`, `new-store`, `lock`, `change-pin`, `change-password`. The link in a password letter opens the site |
| Start page, calendar | `(home)`, `calendar` |
| Customers: list, page, new, edit, duplicates, merging, removing, refund of a balance, portal link, Telegram link | `customers`, `customer`, `duplicates`, `merge`, `refund` |
| Agreement: schedule, contract, confirmation, dispute, reminder | `agreement` |
| Payments: taking one, a receipt photo, receipt, reversal, periods, reconciliation | `pay`, `payment`, `payments` |
| Sale: cart, instalments with a live schedule, IMEI with the camera, return, cancellation, periods | `sell`, `sale`, `sales` |
| Products, variants, goods from a photo of the supplier's document | `products`, `product`, `product-form`, `variant-form`, `goods` |
| Reports and CSV | `reports` |
| Tally AI | `assistant` |
| Settings, Telegram bot, language, choice of store, sign-out | `store-settings`, `bot`, `menu` |

Only on the site: signing in with Google (it needs a native build and its own keys) and speaking to Tally AI (the phone's keyboard has a microphone). The customer's portal is for the customer's browser.

## The phone's own parts

| Package | Use |
|---|---|
| `expo-camera` | reads an IMEI or a barcode (`components/scan`) |
| `expo-image-picker`, `expo-image-manipulator` | a photo for Tally AI, drawn again smaller and without its place and time (`lib/photo.ts`) |
| `expo-print`, `expo-sharing`, `expo-file-system` | prints receipts and contracts, sends them as PDF, and sends CSV files |

Camera and photo permissions and their wording are in `mobile/app.json`.

## Before the stores

- A try on real phones: the tab bar, sheets, keyboard, swipes, SMS and calls, the camera, printing, PDF and CSV files. Nothing of this shows in the browser.
- Apple Developer Program (99 USD a year) and a Google Play account; a new personal Play account also needs 12 testers for 14 days. The owner decides about the cost.
- A privacy policy page and gate G1 (counsel on personal data).
