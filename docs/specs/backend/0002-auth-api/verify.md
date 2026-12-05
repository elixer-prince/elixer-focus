# Verify the Backend Auth API

## Current Resend status · 2026-11-29

The `resend/resend-php` package is installed at version `1.19.0`, and Laravel is wired to the repository's Resend transport. Automated tests cover the transport and reuse of the stable idempotency key through a fake provider transport. In local `backend/.env`, `MAIL_MAILER` is `log`, `RESEND_API_KEY` is empty, and `AUTH_API_ENABLED` is unset, so its default remains `false`. The example sender is a placeholder. Real Resend delivery has not been verified, and no provider email was sent.

## Local and test checks

1. Confirm tests use the configured in memory SQLite database. Do not run setup or migrations against a persistent database while validating this spec.
2. Set `AUTH_API_ENABLED=true` explicitly in local or test configuration. Confirm the missing value defaults to disabled.
3. Run `composer test` from `backend/`. Use Laravel mail and queue fakes for all automated tests. No test should send email to a real address.
4. Confirm framework generated `401`, `403`, `422`, `429`, and `503` responses use the API error envelope. Confirm disabled auth routes return the generic `503` response and `/api/health` still returns the approved public response.
5. Confirm the web contract for registration, verification redirects, login for both token names, current user, logout, password recovery, expiry, and rate limits.
6. Confirm queue payloads and failed job payloads are encrypted, the Composer development worker permits three attempts, retries reuse the same Resend idempotency key, and pruning follows the seven day, 30 day, and 90 day limits.

## Hosted readiness checks

1. Keep `AUTH_API_ENABLED=false` until a backup has been restored successfully and verified.
2. Choose the API host before configuring its queue worker, daily scheduler, and trusted proxy behavior.
3. Confirm `resend/resend-php` is installed, set `MAIL_MAILER=resend`, and set `RESEND_API_KEY` as a backend secret. Verify the sender domain and set `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME` from that domain.
4. Set the exact `WEB_APP_URL`, backend `APP_URL`, and `CORS_ALLOWED_ORIGINS`. Never use a request supplied redirect or wildcard browser origin.
5. After recovery is proven, apply pending migrations through the direct `DB_MIGRATION_URL` connection, verify the expected schema, start the queue worker and scheduler, then enable `AUTH_API_ENABLED`.
6. Send a controlled verification and password reset message to an approved test account. Confirm links expire as specified, the callback returns to the fixed web origin, and credentials or links do not appear in application logs.

## Detailed acceptance checks · 2026-11-29

### UI / manual

- [ ] With auth enabled only in local or test SQLite, register a new account using a padded mixed case email. Confirm a generic `202`, normalized storage, a hashed password, no token, and a queued verification email. Repeat with verified and unverified existing addresses and compare the response.
- [ ] Open a valid verification link before its 24 hour expiry. Confirm verification succeeds, redirects to the fixed `WEB_APP_URL` login route with the encoded email, and does not sign in. Reopen it successfully, then check expired and altered links use the generic failure route without an email or token.
- [ ] Sign in as both `web` and `mobile`. Confirm only verified accounts receive the matching named token, and the response includes its 30 day UTC expiry and only the four permitted identity fields.
- [ ] Use a token with `account:read` to retrieve only its owner’s identity. Confirm missing, expired, revoked, and insufficient ability tokens return the specified `401` or `403`. Sign out one token and confirm another token still works.
- [ ] Request verification and password recovery for unknown, verified, and unverified addresses. Compare fixed messages, confirm only eligible addresses queue email, and confirm reset links use the fixed web origin and expire after 60 minutes.
- [ ] Submit a valid reset token and confirm the password changes, all of the account’s tokens are revoked, a security notification is queued, and no new login token is issued. Submit invalid, expired, mismatched, and out of range values and confirm field errors do not change the account.
- [ ] Confirm signup allows at most three requests per minute per IP, login and reset allow at most five attempts per minute per normalized email and IP, and email actions share a one per minute normalized email cooldown. Check `429` responses include `Retry-After`.
- [ ] In disabled mode, confirm every auth route returns the generic `503` without account, email, or token changes, while `/api/health` remains available. Check the exact configured CORS origins and reject an unlisted origin.
- [ ] After the required restore test, configure the verified Resend sender and database queue worker. Send only to an approved test account and confirm messages contain no tracking, links use fixed origins, and failure logs contain no credentials or link values.

### Commands

- [ ] `cd backend && composer test` → all auth and API foundation tests pass using in memory SQLite and fakes → AC-1 through AC-11.
- [ ] `cd backend && vendor/bin/pint --test` → changed PHP files pass formatting checks.

### Acceptance-criteria coverage

- AC-1 covered by normalized signup, generic response, existing account behavior, password hashing, and queue rollback checks.
- AC-2 covered by signed link expiry, verification, repeat visits, and fixed success or failure redirects.
- AC-3 covered by verified and unverified login, both client labels, generic invalid credentials, token expiry, and response fields.
- AC-4 covered by identity only, token abilities, current token logout, and all token revocation after reset.
- AC-5 covered by generic recovery responses, eligible recipient handling, broker expiry, and reset notification.
- AC-6 covered by password bounds, normalized rate limit keys, limits, and `Retry-After` headers.
- AC-7 covered by encrypted mailables, stable Resend idempotency keys, three attempts, configured backoff, queue rollback, safe provider failure logging, and failed job retention.
- AC-8 covered by event and outcome mappings, request UUIDs, absence of sensitive audit columns, null user references after deletion, and 90 day retention.
- AC-9 covered by the 30 day account cutoff, token and reset record deletion, daily token pruning, and seven and 90 day retention jobs.
- AC-10 covered by envelope status and validation checks, exact CORS origins, and fixed email redirects.
- AC-11 covered by the disabled route gate, no side effects, public health response, and the hosted restore prerequisite.

### Value sourcing checks

- [ ] Register with whitespace and mixed case in the email. Confirm trimmed lowercase values drive lookup and storage, while name comes from the request → AC-1.
- [ ] Confirm `User.password` stores a Laravel hash of the submitted password and never the plaintext → AC-1.
- [ ] Inspect a queued verification link. Confirm its identity comes from `User.id`, its verification hash from `sha1(User.email)`, its signature from `APP_KEY`, and its expiry is 24 hours → AC-2.
- [ ] Confirm success and failure redirects are built from `WEB_APP_URL`; success uses encoded `User.email`, failure contains no account data, and neither uses request redirect input → AC-2, AC-10.
- [ ] Send `device_name` values `web` and `mobile`; confirm the same validated value names the token and is the only client label stored in audit events → AC-3, AC-8.
- [ ] Compare the returned bearer token with the stored Sanctum hash and `expires_at`; confirm the value is issued once and expires 30 days after `now()` → AC-3.
- [ ] Check login and current user responses source only `id`, `name`, `email`, and `email_verified_at` from `User` → AC-3, AC-4.
- [ ] Request email actions with case and whitespace variants. Confirm cooldowns use an app key HMAC of normalized email before account lookup and responses remain fixed → AC-5, AC-6.
- [ ] Request password recovery. Confirm the broker supplies the token and 60 minute expiry, the normalized user email is encoded, and the link base is `WEB_APP_URL` → AC-5.
- [ ] Complete reset with valid broker fields. Confirm the validated password is hashed into `User.password`, every token for that user is removed, and no login token is returned → AC-5.
- [ ] Inspect audit rows for fixed event and outcome values, known `User.id`, allowed client label, backend generated HTTP request UUID, and server timestamp. Confirm scheduled cleanup events have no request UUID and unknown emails are absent → AC-8.
- [ ] Retry a queued message and confirm each attempt uses `auth-email/` plus the same `AuthAuditEvent.id`, without personal data in the key → AC-7.
- [ ] Trigger validation, authentication, authorization, throttling, and disabled gate errors. Confirm status, generic message, field errors where applicable, and the shared response envelope → AC-10, AC-11.
- [ ] Age records across each cutoff. Confirm `users.created_at` controls 30 day unverified cleanup, `expires_at` controls token pruning, `auth_audit_events.created_at` controls 90 day pruning, and failed job time controls seven day pruning → AC-9.
- [ ] Omit `AUTH_API_ENABLED` and confirm it defaults to false. Enable it only in local or test settings until hosted restore verification is complete → AC-11.
- [ ] Confirm email delivery reads `RESEND_API_KEY` from backend configuration and uses verified `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, and `MAIL_MAILER=resend` → AC-7.