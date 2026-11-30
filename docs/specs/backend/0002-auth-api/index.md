# 0002. Backend Auth API

**Date**: 2026-11-29
**Status**: In Progress

## Summary

Build the account API that the web client already expects, using the existing Laravel and Sanctum setup. It supports account creation, email verification, sign in, sign out, and password recovery for web and mobile bearer tokens (secret strings sent with API requests). Email messages go through Resend using a background queue (stored work processed later), and hosted account operations stay disabled until the database restore path is proven.

## Requirements

**User stories**:

* As a guest, I want to create and verify an account so that I can sign in without losing access to the public app.
* As a signed in user, I want my account identity and sign out action to work on web and mobile.
* As a user who forgets a password, I want to recover access through my verified email.
* As a maintainer, I want account changes, email delivery, and retention to follow explicit security rules.

**Acceptance criteria**:

* **AC-1**: `POST /api/register` accepts a name of at most 255 characters, email of at most 255 characters, password, and password confirmation. The API trims and lowercases email before lookup and storage, hashes passwords, creates an unverified account, sends no token, and returns the same generic `202` response for new and existing addresses. A repeat request for an existing unverified account queues another verification message when its one minute email cooldown allows.
* **AC-2**: A signed email verification link is valid for 24 hours. A valid link marks the account verified and redirects to the fixed `WEB_APP_URL` login route with the email prefilled. It does not sign the user in. Reopening an unexpired valid link for an already verified account is successful. Invalid or expired links redirect to the generic verification failure route without an email or token in the URL.
* **AC-3**: `POST /api/login` accepts a normalized email, password, and `device_name` set to exactly `web` or `mobile`. Only verified users receive a Sanctum bearer token. The response includes the token, its 30 day expiry, and the user's `id`, `name`, `email`, and `email_verified_at`. Invalid credentials use a generic `401`; correct credentials for an unverified account return `403`.
* **AC-4**: `GET /api/user` returns only the authenticated user's identity. `POST /api/logout` revokes only the current token. Both require the appropriate narrow token ability. Missing, expired, or revoked tokens receive `401`; password reset revokes every token for that user.
* **AC-5**: Verification resend and password recovery requests return generic responses that do not reveal whether an email is known, verified, or unverified. Only eligible accounts receive email. Reset links expire after 60 minutes. A valid reset changes the password, queues a security notification, revokes all user tokens, and does not sign the user in.
* **AC-6**: Passwords are 12 to 128 characters, must match confirmation, and have no character composition rules. Signup is limited to 3 requests per minute per IP. Login and reset submissions are limited to 5 attempts per minute per normalized email and IP. Verification and password reset email requests are limited to one per minute per normalized email. Limits are applied before account lookup and return `429` with `Retry-After`.
* **AC-7**: Auth emails use Laravel Mail with repository owned Blade templates, both HTML and plain text content, the configured `APP_NAME`, the Laravel Resend transport, and `resend/resend-php`. They state the email purpose and link expiry and do not use open or click tracking. Each email uses a unique `Idempotency-Key` derived from its `AuthAuditEvent.id`, passed to Resend by a Laravel transport extension and reused on retries within Resend's 24 hour window. Emails enter the existing database queue in the same database transaction as their account action. Jobs containing signed links or reset tokens are encrypted. They receive three total attempts with delays of one minute then five minutes. The development worker is configured for three attempts. Failed jobs are retained for seven days, then pruned. A queue insert failure rolls back the related account action; a provider failure after queue acceptance is retried and does not change the API response already returned.
* **AC-8**: Structured audit events cover registration, verification success and failure, login success and failure, logout, verification email requests, password reset requests and attempts, token revocation, rate limit rejections, and unverified account cleanup. Event names are `registration`, `verification`, `login`, `logout`, `verification_email_request`, `password_reset_request`, `password_reset`, `token_revocation`, `rate_limit_rejected`, and `unverified_account_cleanup`; outcomes are `accepted`, `success`, `failure`, or `rate_limited`. The mapping is fixed: registration uses `accepted`; verification, login, and password reset use `success` or `failure`; logout, token revocation, and cleanup use `success`; verification and password reset requests use `accepted` or `rate_limited`; rate limit rejections use `rate_limited`. Events store nullable user reference, nullable `web` or `mobile` client label, nullable server generated request UUID, and timestamp. They do not store IP address, user agent, raw email for unknown accounts, passwords, bearer tokens, reset tokens, or auth URLs. Events expire 90 days after creation. Account deletion clears the user reference and preserves the event until expiry.
* **AC-9**: A daily scheduled task deletes unverified accounts 30 days after `users.created_at`, deletes any account tokens and reset record, and preserves linked audit events with a null user reference. Expired Sanctum tokens are pruned daily. Audit events older than 90 days and failed email jobs older than seven days are pruned daily.
* **AC-10**: Every JSON endpoint follows the existing API envelope and HTTP status contract, including framework generated `401`, `403`, `422`, `429`, and `503` responses. Validation errors include field errors, generic auth failures do not expose account state, and the exact CORS origin allowlist remains in force. Email redirects use the configured fixed web origin and never accept a request supplied redirect URL.
* **AC-11**: `AUTH_API_ENABLED` defaults to `false`. When disabled, all auth routes return a generic `503` envelope and do not send email or issue tokens, while the public health route remains available. Hosted auth operations and persistent database migrations are enabled only after a backup and restore test passes.

## Decision

**Chosen option**: Option 1: Existing Laravel and Sanctum with Resend

Use Laravel 13, Sanctum bearer tokens, the existing database queue, Laravel Mail, and Resend to implement the existing web contract and issue separately named web and mobile tokens. (basis: `backend/AGENTS.md`, backend spec `0001`, web spec `0016`, and the installed Sanctum skill)

**Implementation skills**: `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `resend` (`resend/resend-skills`, `.agents/skills/resend/`) · `email-best-practices` (`resend/resend-skills`, `.agents/skills/email-best-practices/`)

## Feature design

**Data model sketch**:

| Entity | Fields and constraints | Relationship |
| --- | --- | --- |
| `User` (existing) | `id` big integer primary key; required `name` string up to 255 characters; required unique normalized `email` string up to 255 characters; nullable `email_verified_at` timestamp; required hashed `password` string; existing nullable `remember_token` and timestamps. No new profile fields. | One user has many Sanctum tokens and audit events. |
| `PersonalAccessToken` (existing Sanctum table) | `id` big integer primary key; polymorphic `tokenable_type` and `tokenable_id`; required token name; unique 64 character token hash; nullable abilities and `last_used_at`; indexed nullable `expires_at`; timestamps. Token names are `web` or `mobile`; every token expires 30 days after issuance. | Many tokens belong to one user. Logout deletes the current token; password reset deletes all user tokens. |
| `password_reset_tokens` (existing) | Normalized `email` string primary key, hashed token string, nullable `created_at` timestamp. The configured password broker enforces the 60 minute lifetime. | One reset record per email, keyed by email rather than a user foreign key. |
| `AuthAuditEvent` (new) | `id` big integer primary key; required `event` string and `outcome` string; nullable `user_id` foreign key with `ON DELETE SET NULL`; nullable `client_label` string; nullable server generated request UUID; required `created_at` timestamp. Index `created_at` for pruning and `(user_id, created_at)` for account history. No arbitrary metadata column. | One user may have many events. Events survive account deletion until their 90 day expiry. |

Verification uses a signed link based on the existing user identity, with no separate verification table. The existing Sanctum token migration is used rather than duplicated. The existing `jobs` and `failed_jobs` tables support the database queue.

**State transitions**:

| State or event | Result |
| --- | --- |
| No account, valid signup | Create an unverified user and queue verification email. No token is issued. |
| Unverified user, valid signed link | Set `email_verified_at`; redirect to login. No token is issued. |
| Verified user, valid login | Issue one 30 day token for `web` or `mobile`. |
| Valid password reset request | Create or replace the reset token. It is valid for 60 minutes and is consumed by a successful reset. |
| Token reaches `expires_at` | Sanctum rejects it. Daily pruning removes its stored row. |
| User signs out | Delete the current token only. |
| Verified user completes password reset | Update password, revoke every token, and queue a security notification. |
| Unverified user reaches 30 days from creation | Delete the user and related access and reset records. Keep audit events with no user reference. |

**API surface**:

JSON responses use the existing `success`, `data`, and `message` envelope. Errors use `success: false` with `errors` for field validation or a generic `message`. Every auth route below is protected by `AUTH_API_ENABLED`; the public health route is not.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/register` | `POST` | `name: string` required, maximum 255; `email: string` required, maximum 255; `password: string` required; `password_confirmation: string` required | `202`, `Registration request received.`, `data: null`; no token | Public | `422` invalid fields; `429` IP or email limit; `503` disabled; `5xx` queue persistence failure |
| `/api/login` | `POST` | `email: string` required; `password: string` required; `device_name: enum(web,mobile)` required | `200`, `token`, ISO 8601 UTC `expires_at`, user identity | Public | `401` generic invalid credentials; `403` unverified; `422`; `429`; `503` |
| `/api/user` | `GET` | Bearer token in `Authorization` header | `200`, `id`, `name`, `email`, `email_verified_at` | Bearer with `account:read` | `401` invalid, expired, or revoked token; `403` insufficient ability; `503` |
| `/api/logout` | `POST` | Current bearer token in `Authorization` header | `200`, success message, no user data | Bearer with `account:logout` | `401` invalid token; `403` insufficient ability; `503` |
| `/api/email/verification-notification` | `POST` | `email: string` required | `200`, same fixed generic message for every account state | Public | `422` invalid email; `429` one minute email cooldown; `503`; `5xx` queue persistence failure |
| `/email/verify/{id}/{hash}` | `GET` | `id` and `hash` path values; signed URL with 24 hour expiry | `302` to `WEB_APP_URL/auth/login?verified=1&email=...` on success, or `WEB_APP_URL/auth/login?verification=failed` on failure | Public signed link | Invalid or expired links use the generic failure redirect; `503` |
| `/api/forgot-password` | `POST` | `email: string` required | `200`, same fixed generic message for every account state | Public | `422` invalid email; `429` one minute email cooldown; `503`; `5xx` queue persistence failure |
| `/api/reset-password` | `POST` | `email: string` required; `token: string` required; `password: string` required; `password_confirmation: string` required | `200`, success message, no login token | Public reset token | `422` invalid or expired token or fields; `429` five attempts per minute; `503`; `5xx` transaction failure |

The generic messages are fixed by this spec: registration returns `Registration request received.`; verification resend returns `If the account is eligible, a message will be sent.`; password recovery returns `If an eligible account exists, reset instructions will be sent.`; disabled auth returns `Authentication is temporarily unavailable.` Successful verification redirects to `WEB_APP_URL/auth/login?verified=1&email=<encoded email>`, while failure redirects to `WEB_APP_URL/auth/login?verification=failed`. Password reset emails link to `WEB_APP_URL/auth/reset-password?email=<encoded email>&token=<reset token>`. The mobile app uses the same API and token abilities, but email links continue to finish on the fixed web origin. There are no role restricted routes or account administration endpoints.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Register an account | Name and normalized email | Request fields, trimmed and lowercased before lookup and storage. |
| Register an account | Password hash | Request password, hashed by Laravel before saving to `User.password`; the plaintext is never stored. |
| Send verification | User identity and link signature | `User.id`, `sha1(User.email)` for the Laravel verification hash, `APP_KEY` for the URL signature, and the 24 hour expiry. |
| Redirect after verification | Fixed success URL or generic failure URL | Success is `WEB_APP_URL/auth/login?verified=1&email=<encoded User.email>`; failure is `WEB_APP_URL/auth/login?verification=failed`. Never use request input. |
| Login | Client label | `device_name` request field, restricted to `web` or `mobile`. |
| Login | Bearer token and expiry | Sanctum plain token returned once, hash stored in `PersonalAccessToken.token`, and `now()` plus 30 days stored in `expires_at`. |
| Login and current user | User identity | `User.id`, `name`, `email`, and `email_verified_at`; password and remember token are never returned. |
| Resend verification | Account lookup and cooldown | Normalized email from the request; generic response is fixed, and the cooldown is keyed from a digest of the normalized email before account lookup. |
| Request password reset | Reset token and link | Laravel password broker token, normalized `User.email`, 60 minute expiry, and `WEB_APP_URL/auth/reset-password?email=<encoded User.email>&token=<broker token>`. Unknown or unverified addresses receive the same response and no email. |
| Complete password reset | New password and token revocation | Request fields validated by the broker; new hash written to `User.password`; all rows in `PersonalAccessToken` for that user are deleted. |
| Record an audit event | Event, outcome, user, client, request UUID, timestamp | The fixed event and outcome values in AC-8; `User.id` when known; `device_name` or current token name when available; UUID generated by the backend for HTTP requests and null for scheduled work; server clock. Unknown login attempts have no email value or user reference. |
| Retry an email | Provider idempotency key | `auth-email/` plus the `AuthAuditEvent.id` created in the same transaction. The exact key is reused for every attempt of that queued email. |
| Return an auth error | HTTP status, message, and field errors | This spec's status and generic message rules, formatted through `ApiResponse` and Laravel exception rendering. |
| Prune expired data | User, token, audit, and failed job rows | `email_verified_at`, `users.created_at`, token `expires_at`, audit `created_at`, and failed job creation time compared with the configured 30 day, 90 day, and seven day limits. |
| Gate auth routes | Enabled state | `AUTH_API_ENABLED`, default `false`; enabled in local and test settings explicitly, and in hosted production only after recovery verification. |
| Send email | Provider key and sender | `RESEND_API_KEY` from backend secret configuration; verified `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME`; `MAIL_MAILER=resend`. |

**Key invariants**:

* Never issue a token during signup or before email verification.
* Normalize email before uniqueness, lookups, cooldowns, and token reset broker operations.
* Return the same signup, verification resend, and password recovery response for known and unknown addresses. Apply email cooldowns before account lookup.
* Issue only `account:read` and `account:logout` abilities. Do not use wildcard token abilities. Future sync abilities require the separate sync decision.
* Use Sanctum bearer tokens, not browser cookies. Browser cookie authentication remains deferred until the shared domain or verified proxy condition in backend spec `0001` is met.
* Logout removes only the current token. Password reset removes all tokens for the account.
* Keep email generation on the fixed `WEB_APP_URL`. Never accept an arbitrary redirect target.
* Use a database transaction for account mutation, audit record creation, and queue insertion. The database queue uses the same database connection so a worker cannot see a job before commit and a queue insert failure rolls back the account change.
* Encrypt queued auth messages and their failed job payloads. Use `auth-email/<AuthAuditEvent.id>` as the stable Resend idempotency key, with no personal data in the key. Keep retries within the provider's 24 hour idempotency window.
* Run the development and hosted queue workers with three total attempts and the configured one minute then five minute backoff. Retain failed jobs for seven days.
* Do not log passwords, tokens, signed URLs, raw reset links, or raw email for an unknown account. Provider failure logs contain only a safe error code and audit event ID. Do not enable open or click tracking for auth email.
* Keep auth audit records for 90 days, unverified accounts for at most 30 days, and failed auth mail jobs for seven days.
* Keep `AUTH_API_ENABLED` false by default. A false or missing value blocks every auth route with `503`; health remains public. Do not run persistent auth migrations or enable hosted account operations before a tested restore path exists.
* Target the current Prototype workload. No throughput target or scale infrastructure is specified; review queue and database capacity after measuring actual traffic.
* This feature does not add roles, MFA, OAuth, user initiated account deletion, mobile screens, mobile deep links, cookie sessions, or data sync.

**Security model**:

Signup, verification email requests, password recovery, reset submission, and signed verification links are public operations with the specified rate limits and generic responses. Login is public but only verified users receive a token. `GET /api/user` and `POST /api/logout` require a valid Sanctum token with the matching ability and act only on that token's user. No roles, administrators, or access to another user's data are introduced.

Names and email addresses are personal data. No named regulatory program is in scope in the existing web auth decision. Store passwords only as hashes, tokens only as Sanctum hashes, and reset tokens as password broker hashes. Audit rows contain no credentials or unknown email values. Encrypt queued email payloads because they temporarily contain signed links and reset tokens. Production requests use HTTPS. The Resend sender domain must be verified before sending to real users.

**Configuration required**:

* `AUTH_API_ENABLED`: fail closed by default; enable local and test use explicitly, and enable hosted production only after the restore test.
* `RESEND_API_KEY`: Resend secret, stored only in backend environment or secret management.
* `MAIL_MAILER`: set to `resend` for real email delivery; local tests use the mail fake.
* `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME`: verified sender address and display name.
* `WEB_APP_URL`: exact trusted web origin used to build verification and reset redirects.
* `APP_URL`: backend origin used to generate signed verification links.
* `CORS_ALLOWED_ORIGINS`: existing exact origin allowlist; keep it separate from email redirect configuration.
* `QUEUE_CONNECTION`: keep the existing `database` queue and run a worker with `--tries=3`. Queue and application writes must use the same database connection. Update the development worker, which currently uses one attempt.
* `DB_MIGRATION_URL`: existing direct database connection for migrations. Use it only after the backup and restore gate is met.
* `resend/resend-php`: Composer package required by Laravel's Resend mail transport; it is not installed yet.

**Critical test scenarios**:

* Happy path: register a user, queue verification, verify the signed link, login as both `web` and `mobile`, retrieve the current identity, and logout only the current token. Verify **AC-1** through **AC-4**, **AC-7**, and **AC-10**.
* Privacy and validation: compare new, existing verified, and existing unverified signup and recovery responses; test invalid credentials, unverified login, password rules, each throttle key, and `Retry-After`. Verify **AC-1**, **AC-3**, **AC-5**, **AC-6**, and **AC-10**.
* Email failure: use queue and mail fakes to confirm encrypted queued payloads, a stable idempotency key across retries, the one minute and five minute retry delays, seven day failed job pruning, and no secret logging. Verify **AC-7**.
* Audit and cleanup: cover every event and outcome mapping; confirm unknown email is absent, user deletion nulls the audit reference, and daily jobs prune only rows beyond their configured age. Verify **AC-8** and **AC-9**.
* Authorization and production gate: reject missing, expired, revoked, and insufficient ability tokens; confirm logout leaves other tokens valid, password reset revokes all, disabled auth routes return `503`, and health remains public. Verify **AC-3**, **AC-4**, **AC-10**, and **AC-11**.

## Build plan

Follow the backend Skateboard approach by first shipping one safe, usable account path from signup through verified login and current session, then add recovery and lifecycle hardening.

1. Add the `resend/resend-php` dependency, Laravel email verification contract on `User`, audit event migration, fail closed auth route gate, and API exception rendering for the response envelope. Build the first full path through registration, signed email verification, login, current user, and current token logout using existing user and Sanctum records, endpoint abilities, rate limits, encrypted database queued mail, and Resend idempotency. Update the development worker from one attempt to three. Use the existing token migration only in isolated development and test databases until backup recovery is proven. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-6**, **AC-7**, **AC-8**, **AC-10**, and **AC-11**.
2. Add verification resend and password recovery with generic responses, broker expiry, password validation, security notification, all token revocation, encrypted queue retries, and audit events. Satisfies **AC-2**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, and **AC-10**.
3. Add daily unverified account cleanup, expired token pruning, audit retention pruning, and seven day failed job pruning. Preserve audit history when an account is deleted and add tests for cutoff and concurrency behavior. Satisfies **AC-8** and **AC-9**.
4. Add contract and security coverage with in memory SQLite, mail and queue fakes, plus operational checks for Resend configuration, the queue worker, scheduler, exact CORS origins, and the disabled production gate. Satisfies **AC-1** through **AC-11**.

## Consequences

**Positive**:

* The existing web client can use the API without changing its account contract, and mobile can use the same bearer API with a distinct token name.
* Laravel owns password verification, email verification, reset tokens, API response shape, and queue processing rather than adding a second identity system.
* Account lifecycle events and cleanup have explicit privacy, retention, and recovery rules before persistent account data is enabled.

**Negative / tradeoffs**:

* The team must operate a queue worker and scheduler, configure Resend credentials, and maintain a verified sender domain.
* A database queue and audit table add writes to the production database, so hosted auth stays unavailable until backup and restore is tested.
* Mobile email links still finish on the web origin, and the browser bearer token remains readable to JavaScript under the existing alpha contract.
* There is no provider webhook, so delivery and bounce investigation relies on failed jobs and the Resend dashboard.

**Neutral**:

* The generated Sanctum migration must be applied deliberately to persistent databases after the recovery gate. Local and test database migrations remain safe to run.
* The API hosting provider is still undecided. Platform specific queue, scheduler, and trusted proxy wiring remains a deployment follow up.

## Follow-up

* [ ] Complete and test the backup and restore path before setting hosted `AUTH_API_ENABLED=true` or applying auth migrations to persistent Neon.
* [ ] Choose the Laravel API host, then configure its queue worker, daily scheduler, trusted proxy behavior, exact CORS origin, and backend secrets before production use.
* [ ] Design the shared User Accounts feature before mobile screens rely on this API for a final cross platform identity and session contract.
* [ ] Add the installed `resend` and `email-best-practices` skills to `backend/AGENTS.md` through the context maintenance workflow, and record the skipped Resend MCP connector so it is not offered again.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).