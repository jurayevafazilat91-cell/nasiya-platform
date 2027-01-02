# Security

Status: written 2026-12-21, updated 2026-12-23 for one seller per store (D-029). Related: [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_MODEL.md](DATA_MODEL.md), [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md).

## Threat model (summary)

| Asset | Threat | Control |
|---|---|---|
| Other tenants' data | Unscoped query, IDOR, forged `tenantId` | Tenant from session only; composite FKs; RLS forced; UUIDs; isolation tests per module |
| Payment ledger | Edit/delete to hide theft; double posting | Append-only grants; reversals with reason; idempotency keys; audit with hash chain |
| Seller accounts | Credential stuffing, weak passwords, stale sessions | Library-managed hashing; rate limits; min length 10; changing or resetting the password ends the other sessions. One account can do everything in its store, so its password is the store's key (DECISIONS D-029) |
| Cabinet on a shop's computer or a lost phone | Somebody else uses the open session | The seller's own code after every sign-in, browser start and 15 idle minutes, asked on the server; 5 misses → 15 min, then a day (D-052) |
| Customer portal | Token guessing, sharing, brute force on phone digits | 128-bit tokens, hash stored, revocable, 5 attempts → 15 min lock, read-only scope, 30-day session |
| Store's Telegram bot | Forged webhook requests, stolen token, a link opened by somebody else | Secret header per store and bot; token encrypted in the database; signed link for 24 hours and one chat, the seller can disconnect it (D-035). A model answers a customer from their own figures only; only the seller's chat gets the store's figures or adds goods, and the cabinet's code does not stand before it (D-056) |
| Personal data | Leakage via logs, analytics, error traces, exports | No personal data in logs/analytics; exports audited |
| Files | Public exposure, malicious upload | Private bucket; signed URLs (≤ 5 min); MIME/size allow-list; image re-encode |
| Secrets | Leaked keys | Environment variables only; `.env*` git-ignored; `.env.example` placeholders |

## Authentication

- Better Auth for passwords, sessions, email verification, reset. Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production.
- Rate limits stored in PostgreSQL (in-memory limits do not survive serverless instances). Generic responses for sign-in and reset (no account enumeration).
- A session alone opens nothing in the cabinet: `requireUser` also wants the seller's code (D-052). `auth_pin` holds its scrypt hash over an HMAC with the server's secret, `auth_unlock` the sessions that are open.
- The mobile app (D-057) sends the same two keys in headers to `/api/m/*`; a request with cookies only is refused there, so it cannot be forged from another site. The session's token lies in the phone's secure storage, the code's token only in memory.
- Session revocation: on password change and reset. Membership is read from the database on every request, so a removed member loses access at once.

## Authorization

- One rule for every store page, action and download: the signed-in user, with the cabinet opened by code, is an active member of the store in the URL (`requireMember`), checked on the server, never only in the UI.
- At most one active member per store, enforced by a unique index (`memberships_one_active_key`).
- RLS as defence in depth: `app.tenant_id` set with `set_config(…, true)` inside each transaction; app role is not table owner and has no `BYPASSRLS`; migrations run as a separate role.
- Server actions: built-in origin check; all inputs parsed with zod; outputs serialized without internal fields.

## Data protection

- Data minimization per [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md#data-classification-planned-collection).
- TLS everywhere; provider encryption at rest. Application-level field encryption reconsidered if identity documents are ever added.
- Retention, export, correction and deletion procedures drafted after counsel (G1). Financial records are retained; deletion requests anonymize contact fields where law permits.
- Breach response: identify, contain, notify per law (24 h / 72 h for cross-border transfer leaks, secondary source), document.

## Audit

Logged actions (actor, tenant, action, object, timestamp, safe diff, request ID; `branch_id` only on rows from before D-029, because it is part of the hash chain):

- Sign-in success/failure, password reset, session revocation; the cabinet's code set, changed, reset, closed after misses.
- Store creation. Rows about staff, branches and cash shifts written before D-029 stay.
- Customer create/edit/merge; portal token issue/revoke; Telegram bot connect/disconnect, chat link/unlink, receipt passed on to the seller, a customer's question to the model (never its text).
- Agreement create, warning acknowledgement, confirmation, cancellation; template approval.
- Payment create, allocation, reversal, refund, reconciliation.
- Returns; discounts.
- Exports and settings changes.

Never logged: passwords, tokens, session IDs, full payment credentials. `audit_logs` is append-only for the app role; each row stores `hash = sha256(prev_hash || row)` to make tampering evident.

## Secure development

- Dependency review before install (maintenance, license, advisories); exact versions in the lockfile; `npm audit` in CI.
- Security review (`ecc:security-review` / `security-review`) at the end of each slice that touches auth, payments or data access.
- No real customer data in development, fixtures, screenshots or AI prompts.
