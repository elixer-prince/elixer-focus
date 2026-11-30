# Verify the Backend Auth API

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
3. Install `resend/resend-php`, set `MAIL_MAILER=resend`, and set `RESEND_API_KEY` as a backend secret. Verify the sender domain and set `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME` from that domain.
4. Set the exact `WEB_APP_URL`, backend `APP_URL`, and `CORS_ALLOWED_ORIGINS`. Never use a request supplied redirect or wildcard browser origin.
5. After recovery is proven, apply pending migrations through the direct `DB_MIGRATION_URL` connection, verify the expected schema, start the queue worker and scheduler, then enable `AUTH_API_ENABLED`.
6. Send a controlled verification and password reset message to an approved test account. Confirm links expire as specified, the callback returns to the fixed web origin, and credentials or links do not appear in application logs.