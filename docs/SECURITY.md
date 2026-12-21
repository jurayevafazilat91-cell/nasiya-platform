# Security

Status: proposed, 2026-12-21. Related: [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_MODEL.md](DATA_MODEL.md), [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md).

## Threat model (summary)

| Asset | Threat | Control |
|---|---|---|
| Other tenants' data | Unscoped query, IDOR, forged `tenantId` | Tenant from session only; composite FKs; RLS forced; UUIDs; isolation tests per module |
| Payment ledger | Edit/delete to hide theft; double posting | Append-only grants; reversals with reason; idempotency keys; audit with hash chain |
| Staff accounts | Credential stuffing, weak passwords, stale sessions | Library-managed hashing; rate limits; min length 10; sessions revoked on deactivation and on an owner/manager password reset (role and branch changes need no revocation: permissions are read from the database on every request); must-change-password for created staff; per-store staff accounts so a reset never reaches another store (DECISIONS D-018) |
| Customer portal | Token guessing, sharing, brute force on phone digits | 128-bit tokens, hash stored, revocable, 5 attempts → 15 min lock, read-only scope, 30-day session |
| Personal data | Leakage via logs, analytics, error traces, exports | No personal data in logs/analytics; exports permission-gated and audited; phone masking |
| Files | Public exposure, malicious upload | Private bucket; signed URLs (≤ 5 min); MIME/size allow-list; image re-encode |
| Platform admin | Browsing tenant customers | No platform role in tenant RLS; no impersonation by default |
| Secrets | Leaked keys | Environment variables only; `.env*` git-ignored; `.env.example` placeholders |

## Authentication

- Better Auth for passwords, sessions, email verification, reset. Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production.
- Rate limits stored in PostgreSQL (in-memory limits do not survive serverless instances). Generic responses for sign-in and reset (no account enumeration).
- Session revocation: on membership removal, suspension, password change.

## Authorization

- Permission checks in server services (`authorize(permission, scope)`), never only in the UI.
- Branch scope enforced in queries for branch-scoped members.
- RLS as defence in depth: `app.tenant_id` set with `set_config(…, true)` inside each transaction; app role is not table owner and has no `BYPASSRLS`; migrations run as a separate role.
- Server actions: built-in origin check; all inputs parsed with zod; outputs serialized without internal fields.

## Data protection

- Data minimization per [COMPLIANCE_RESEARCH.md](COMPLIANCE_RESEARCH.md#data-classification-planned-collection).
- TLS everywhere; provider encryption at rest. Application-level field encryption reconsidered if identity documents are ever added.
- Retention, export, correction and deletion procedures drafted after counsel (G1). Financial records are retained; deletion requests anonymize contact fields where law permits.
- Breach response: identify, contain, notify per law (24 h / 72 h for cross-border transfer leaks, secondary source), document.

## Audit

Logged actions (actor, tenant, branch, action, object, timestamp, safe diff, request ID):

- Sign-in success/failure, password reset, session revocation.
- Staff invite, role, permission, branch changes; membership removal. Implemented action names (Phase 2): `staff.create`, `staff.update_access`, `staff.password_reset`, `staff.deactivate`, `staff.activate`, `role.create`, `role.update`, `role.delete`, `branch.create`, `branch.rename`, `branch.deactivate`, `branch.activate`, and platform events `auth.sign_in`, `auth.sign_in_failed`, `auth.password_reset`, `auth.password_change`.
- Customer create/edit/merge; portal token issue/revoke.
- Agreement create, warning acknowledgement, confirmation, cancellation; template approval.
- Payment create, allocation, reversal, refund; cash session open/close and difference.
- Inventory receive, adjust, transfer, return; discounts above limit and who approved.
- Exports and settings changes.

Never logged: passwords, tokens, session IDs, full payment credentials. `audit_logs` is append-only for the app role; each row stores `hash = sha256(prev_hash || row)` to make tampering evident.

## Secure development

- Dependency review before install (maintenance, license, advisories); exact versions in the lockfile; `npm audit` in CI.
- Security review (`ecc:security-review` / `security-review`) at the end of each slice that touches auth, payments or data access.
- No real customer data in development, fixtures, screenshots or AI prompts.
