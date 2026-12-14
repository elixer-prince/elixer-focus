# Verify: Account deletion · spec 0003 · updated 2026-12-14

_Steps derived from spec 0003 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] With an isolated test account, send `DELETE /api/account` using that user's bearer token and the correct password. Expect `202`, a pending status, and a request ID. Include another user's ID and email in the request and confirm only the bearer token owner is affected. → AC-1
- [ ] Omit `password`, send a non-string value, and send an incorrect password. Expect `422`, `422`, and `403` with `The current password is incorrect.` Confirm no intent or pending state is created, and no password appears in logs or the intent. → AC-2
- [ ] Sign in and refresh an access token. Confirm both access tokens include `account:delete`, while refresh tokens have only `refresh`. Confirm an older token without the ability is rejected until refreshed or reissued. → AC-3
- [ ] Make five password checks for one user from one IP in a minute, then a sixth. Expect the sixth to return `429` with `Retry-After`, and confirm audit events contain no password or IP address. → AC-3, AC-8
- [ ] Force the private R2 write to fail. Expect `503` and confirm no database state changed. Then force the pending database transaction to fail after the R2 write. Expect `503`, retain the intent, and confirm hourly reconciliation can complete the operation. → AC-4, AC-7
- [ ] For an accepted request, confirm the intent is private at `account-deletions/{userId}.json` and contains only `userId`, `requestedAt`, `requestUuid`, and nullable `completedAt`. Confirm no email, password, token, or account content is stored. → AC-4
- [ ] Confirm `deletion_pending_at` equals the intent's UTC `requestedAt`, reset records and database sessions are removed, and every token except the calling access token is revoked. Confirm the response envelope contains `data.status: pending`, the same request ID, and `Account deletion accepted.` → AC-5
- [ ] While pending, try sign in, refresh, password recovery, account reads, sync, and background routes. Confirm they cannot operate. Retry `DELETE /api/account` using only the retained token and confirm the same request ID, no duplicate accepted event, and no duplicate job. → AC-5, AC-7
- [ ] After `requestedAt` plus ten minutes, run finalization with media under both user prefixes. Confirm it paginates, removes the media, and verifies both prefixes are empty before deleting the user. Confirm user owned rows and the final token are removed in the same transaction. → AC-6
- [ ] Make R2 media deletion fail or leave an object listed after deletion. Confirm the user stays pending, the intent remains, no success event or completion email is created, and retry work is available. → AC-6, AC-7
- [ ] Force completion email queue insertion to fail. Confirm the hard delete and success event roll back and the pending account remains retryable. After a successful queue insertion, simulate provider delivery failure and confirm it does not restore the deleted account. → AC-7, AC-9
- [ ] Run reconciliation for an intent whose user row is not pending. Confirm it creates pending state and an accepted event, then revokes all tokens. Run it for an absent user and confirm it creates a success event, sets missing `completedAt` only after confirming absence, and sends no second email. → AC-7, AC-8
- [ ] Confirm only one accepted and one success `account_deletion` event can exist per request ID. Confirm incorrect passwords use `failure`, throttles use `rate_limit_rejected`, the user reference becomes null after deletion, and events retain the existing 90 day policy. → AC-8
- [ ] Inspect the queued completion email before delivery. Confirm it uses the verified address and name, is encrypted, has purpose `account_deleted`, has no action link, uses the configured app name and fixed subject and body, and uses `auth-email/{AuthAuditEvent.id}` as its provider idempotency key. → AC-9
- [ ] Restore an archive made before deletion into an isolated PostgreSQL target with disposable source and target URLs. Confirm the archive migration marker is checked, pending migrations run on the target, and every R2 intent is applied before verification or cutover. Confirm incomplete records with restored users queue email in the target database, completed records do not, and `completedAt` remains null in the restore target. → AC-10
- [ ] Make an intent unreadable or malformed, or make media cleanup fail during restore. Confirm restore fails and cutover is blocked. → AC-10
- [ ] After active database absence is confirmed, test retention with manifests older than, equal to, and later than `completedAt` plus `backup.deadline_seconds`. Prune only when a newer verified backup exists and no older verified backup remains. Confirm listing, pruning, or object deletion errors retain the intent. → AC-11
- [ ] Confirm the `account-deletions/` prefix has no fixed object expiry. Confirm the same normalized email can register after hard deletion, while local web and mobile storage remain unchanged. → AC-11, AC-12
- [ ] With `AUTH_API_ENABLED=false`, confirm the existing generic `503` response. Confirm the persistent PostgreSQL migration remains unapplied until the backup and restore gate is verified. → AC-13

**Value sourcing checks**

- [ ] Use a bearer token for user A and request data naming user B. Confirm user selection and ownership scope come only from `User.id` resolved from the token. → AC-1
- [ ] Change the submitted password while keeping the token fixed. Confirm password proof comes from the request `password` checked against `User.password` with `Hash::check`. → AC-2
- [ ] Inspect login and refresh tokens separately. Confirm `account:delete` comes from normal access token grants and refresh tokens retain only `refresh`. → AC-3
- [ ] Change both the authenticated user and request IP. Confirm the five attempt rate limit is keyed by that user ID and IP pair. → AC-3
- [ ] Compare the response, intent, and audit event request IDs. Confirm each uses the UUID produced by `CaptureAuthRequestUuid`. → AC-4, AC-8
- [ ] Inspect accepted, failure, rate limit, and success events. Confirm event and outcome are fixed, user ID comes from the authenticated user, client label comes from the token name, request ID comes from middleware, and creation time uses the backend UTC clock. → AC-8
- [ ] Inspect the R2 object key for two different user IDs. Confirm the key uses only `User.id` and follows `account-deletions/{userId}.json`. → AC-4
- [ ] Compare `requestedAt` in R2 with `deletion_pending_at` in the database. Confirm both use the same backend UTC timestamp. → AC-4, AC-5
- [ ] Inspect the accepted response. Confirm `status` is the fixed value `pending` and `requestId` comes from the intent's `requestUuid`. → AC-5
- [ ] Trigger a successful first request and a retry. Confirm both use the fixed message `Account deletion accepted.` → AC-5
- [ ] Submit a wrong password. Confirm the error message is the fixed contract copy and does not echo the submitted value. → AC-2
- [ ] Set a controlled clock around the upload URL expiry. Confirm the earliest purge time derives from `requestedAt` plus ten minutes. → AC-6
- [ ] Force job failures and inspect retry configuration. Confirm six attempts use delays of 60, 300, 900, 3600, and 10800 seconds, followed by hourly reconciliation. → AC-7
- [ ] Create pending and final media for two users. Confirm the cleanup uses only `pending/{userId}/` and `assets/{userId}/` for the intended user. → AC-6
- [ ] Retry a completed finalizer. Confirm `completedAt` and success event time derive from the backend UTC clock after the active user row is absent. → AC-7, AC-8
- [ ] Change a test user's verified email and name before finalization. Confirm the completion recipient and name are read from that user row, while purpose and body remain fixed and app name comes from `config('app.name')`. → AC-9
- [ ] Queue the same completion event twice. Confirm the provider idempotency value is `auth-email/` plus the completion audit event ID. → AC-9
- [ ] Review the completion email body. Confirm its backup retention statement comes from the fixed copy and accurately describes normal retention plus the last verified copy exception. → AC-9, AC-11
- [ ] Restore two intent records with different user IDs. Confirm target user selection, audit lookup, and completion behavior use each intent's `userId` and `requestUuid`, while `completedAt` is read only as the completion state. → AC-10
- [ ] Vary manifest times around the safe cutoff. Confirm pruning uses the intent `completedAt`, verified manifest `completed_at` values, `backup.deadline_seconds`, and active database user absence. → AC-11

## Commands

- [ ] `composer test` → backend tests pass; PostgreSQL integration checks run when their disposable URLs are configured.
- [ ] `vendor/bin/pint --test` with the changed PHP paths → formatting passes.
- [ ] Set `BACKUP_RESTORE_INTEGRATION_SOURCE_URL` and `BACKUP_RESTORE_INTEGRATION_TARGET_URL` to disposable PostgreSQL URLs whose database names end in `_backup_test` and `_restore_test`, then run `php artisan test --filter=DatabaseRestorePostgresIntegrationTest` → PostgreSQL restore, suppression, and retention integration passes.
- [ ] After the existing backup and restore gate is met, inspect `php artisan migrate:status --database=pgsql_migrations` and apply the nullable migration only through the existing direct migration connection. Keep `AUTH_API_ENABLED=false` until the gate is complete.

## Acceptance-criteria coverage

- AC-1 through AC-5 → API ownership, password proof, token abilities, durable intent, pending state, access blocking, and idempotent retry checks above.
- AC-6 through AC-9 → delayed media purge, retry and reconciliation, audit uniqueness and retention, and encrypted completion email checks above.
- AC-10 through AC-11 → isolated PostgreSQL restore suppression and backup retention deadline checks above.
- AC-12 through AC-13 → local data boundary, email reuse, disabled gate, and persistent migration gate checks above.