# 0003. Account deletion

**Date**: 2026-12-14
**Status**: In Progress

## Summary

Add an API action for an account owner to permanently remove their account and active server data. A private Cloudflare R2 object store (cloud file storage) preserves the deletion intent, while background queue work (tasks processed later) blocks access, removes media and database records, and retries when a dependency fails. The restore process applies the same records before a recovered database can be used, so an older backup cannot bring the account back.

## Requirements

**User stories**:

- As an account owner using the web or mobile API, I want to permanently delete my account so that my active server data is removed.
- As the service owner, I want deletion to remain safe through storage failures, retries, and database recovery.

**Acceptance criteria**:

- **AC-1**: `DELETE /api/account` acts only on the account resolved from the current Sanctum bearer token (a secret sent in the `Authorization` header). It accepts no account ID or email that could select another account, requires the `account:delete` ability, remains inside the `AUTH_API_ENABLED` route gate, and uses the existing `success`, `data`, and `message` response envelope. When the gate is disabled, it returns the existing generic `503` response.
- **AC-2**: The first request requires a string field named `password`. Laravel verifies it against the authenticated user's stored password hash. A missing or malformed field returns `422`; a wrong password returns `403` with `The current password is incorrect.` Neither case changes the account or creates a deletion intent. The password is never stored, logged, or included in the intent record.
- **AC-3**: Normal access tokens issued at login and refresh include `account:delete`; refresh tokens retain only the `refresh` ability. Existing access tokens without the new ability must be refreshed or reissued by signing in before deletion. Limit password checks to five per minute per user ID and request IP, return `429` with `Retry-After`, and record rejected password and rate limit attempts using existing audit fields without recording IP addresses or passwords.
- **AC-4**: After a valid initial request, write one private R2 intent object at `account-deletions/{userId}.json`. It contains the original `userId`, UTC `requestedAt`, the server generated `requestUuid`, and nullable UTC `completedAt`, initially `null`. If R2 cannot confirm the write, return `503` and make no database changes. If the object is stored but the database cannot commit the pending state, return `503`, keep the irrevocable object, and let hourly reconciliation complete the operation; a short access window is possible before that reconciliation.
- **AC-5**: When the pending database state commits, set `users.deletion_pending_at` from `requestedAt`, record an accepted audit event, remove the user's password reset record and database session rows, revoke all access and refresh tokens except the calling access token, and return `202` with `data.status` set to `pending`, `data.requestId` set to the intent's request UUID, and the fixed message `Account deletion accepted.` Pending users cannot use any other account API route, sign in, refresh a token, or obtain a password reset. A retry through the retained delete token needs no password and returns the same request ID without creating duplicate audit events or jobs. There is no cancellation action.
- **AC-6**: Once the ten minute upload URL lifetime has passed from `requestedAt`, finalization removes every object under the user's `pending/{userId}/` and `assets/{userId}/` prefixes, paginates through the prefixes, and verifies they are empty. It does not hard delete the user while media remains. After media cleanup succeeds, one database transaction hard deletes the user and all user owned rows, removes the final token, records a success audit event, and queues the completion email. Existing foreign key cascades remove user owned sync, settings, and background metadata rows.
- **AC-7**: Finalization is idempotent (safe to repeat). The deletion job uses the existing six attempts with delays of 60, 300, 900, 3600, and 10800 seconds. After its attempts are exhausted, an hourly reconciler (scheduled checker) processes durable intent records and pending users again until deletion completes. If it finds an intent without a pending user row, it creates the pending state and accepted audit event, then revokes all tokens because no accepted caller token can be assumed. If the active database has no matching user, it ensures a success event exists for the request UUID and sets a missing `completedAt`; it does not send a second completion email. R2 failures leave the account blocked and pending, retain its intent, and do not send a completion email. A failure to enqueue immediate work after the pending state commits still returns the accepted response because the reconciler can recover it.
- **AC-8**: Record at most one `account_deletion` audit event for each outcome `accepted` and `success` per request UUID. Record failed password attempts with outcome `failure`, and rate limit rejections with the existing `rate_limit_rejected` event. Use existing event fields only: event, outcome, nullable user ID, nullable `web` or `mobile` client label, request UUID, and timestamp. The reconciler and restore flow look up event, outcome, and request UUID before creating an event. Events expire 90 days after creation; the user ID becomes null on hard deletion. Never record email, IP address, user agent, password, token, or arbitrary request data.
- **AC-9**: Queue one completion email to the verified address and name read from the user row before hard deletion. Use the existing encrypted auth email queue, purpose `account_deleted`, subject `Your account deletion is complete for {appName}`, no action link, and Resend idempotency key `auth-email/{AuthAuditEvent.id}`. Source `appName` from `config('app.name')`. The fixed body says active account data and media were removed, and explains that encrypted recovery backups follow normal retention and the last verified copy may remain longer. Provider delivery failure does not undo deletion. Previously queued auth emails follow the existing queue policy; password reset records are removed at acceptance, so any earlier reset link is unusable, and failed email jobs retain the existing seven day expiry.
- **AC-10**: Extend the existing `backup:restore` flow. After checking the restored archive's own migration marker, apply pending Laravel migrations to the isolated restore target, then apply every R2 suppression record by `userId` before database verification and cutover (switching the live database). Remove the matching user's tokens, reset record, sessions, owned rows, and R2 media. If the record is incomplete and the restored user row exists, queue the encrypted completion email in the restore target; do not resend for a record already marked complete. Create a success audit event only if no `account_deletion` event with outcome `success` and the same request UUID exists. Keep `completedAt` null until the active database confirms the account is absent after cutover. Any unreadable, malformed, or unapplied suppression record fails the restore and blocks cutover.
- **AC-11**: The existing successful backup retention pass may remove a suppression object only after `completedAt` is set, the active database has no matching user, at least one newer verified backup is known to include the deletion, and no older verified backup that could contain the user remains. Because a backup can finish after deletion while its dump started before deletion, only count a manifest whose `completed_at` is later than `completedAt` plus the configured 90 second backup deadline. Keep the object if backup listing, pruning, or object deletion cannot be confirmed. The `account-deletions/` prefix has no fixed object expiry.
- **AC-12**: Deletion removes active server account data only. It does not clear local web or mobile storage and adds no client screen. The same normalized email may register a new account after the original user row is hard deleted. Audit records and encrypted database backups follow their existing retention policies rather than being erased immediately.
- **AC-13**: Keep hosted account deletion unavailable while `AUTH_API_ENABLED` is false. Apply the new nullable `deletion_pending_at` migration to persistent PostgreSQL only after the existing backup and restore gate is met. Reuse the current private background R2 disk, database queue, and Resend configuration; add no provider or new secret.

## Decision

**Chosen option**: Option 3: Durable deletion intent with retry and restore suppression

Use the existing Laravel API, Sanctum tokens, database queue, private backgrounds R2 bucket, and Resend mail path. Treat the private R2 intent as the durable deletion request, use a pending user state to block access, retry cleanup until it succeeds, and apply the intent during database restore.

**Implementation skills**: `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`) · `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`)

## Feature design

**Data model sketch**:

| Entity | Primary key and fields | Relationship and deletion rule |
| --- | --- | --- |
| `users` | Existing bigint `id`, required `name`, unique normalized `email`, hashed `password`; add nullable `deletion_pending_at` timestamp | One user to many owned application rows, access tokens, sessions, and audit events. A pending user is blocked, then hard deleted after cleanup. |
| User owned application rows | Existing rows keyed by `user_id`, including sync data, settings, and background metadata | Existing user foreign keys cascade on hard deletion. Singleton settings remain one row per user. |
| `personal_access_tokens` | Existing polymorphic `tokenable_type` and `tokenable_id` | Delete all tokens except the calling access token at acceptance, then delete the final token at completion. Refresh tokens are removed at acceptance. |
| `password_reset_tokens` | Existing normalized email primary key, token hash, nullable creation time | No user foreign key. Remove the row for the user's normalized email at acceptance. |
| `sessions` | Existing string `id`, nullable indexed `user_id`, payload, last activity | No user foreign key. Remove all rows matching the user's ID at acceptance. |
| `auth_audit_events` | Existing `id`, event, outcome, nullable `user_id`, nullable client label, nullable request UUID, required creation time | One user may have many events. The user reference becomes null on hard deletion. Keep each event for 90 days. |
| R2 deletion intent | Private object key `account-deletions/{userId}.json`; required `userId`, UTC `requestedAt`, UUID `requestUuid`, nullable UTC `completedAt` | One object per original user ID, with no email or account content. Object presence means the intent cannot be cancelled. Keep it until restore protection is no longer needed. |
| Queue jobs and background objects | Existing database queue; deletion jobs carry user ID and request UUID. Background media uses user ID prefixes. | Jobs have no foreign key to the user. Retry media removal, hard delete the user, and queue the encrypted completion email. |

The R2 object uses JSON fields `userId` (integer), `requestedAt` (UTC ISO 8601 timestamp), `requestUuid` (UUID), and `completedAt` (nullable UTC ISO 8601 timestamp). The server creates the first three values from the authenticated user, the existing request UUID middleware, and its UTC clock. `completedAt` remains null until the active database confirms the user row is absent. No email, password, token, or account content is stored in this object.

**State transitions**:

| State | Entry condition | Result |
| --- | --- | --- |
| Active | No intent object; `deletion_pending_at` is null | Account routes follow the existing Auth API rules. |
| Intent recorded | The R2 write succeeds, but the pending database transaction has not committed | The intent cannot be cancelled. If the database transaction fails, the request returns `503` and hourly reconciliation retries; a short access window is possible. |
| Pending | The database transaction sets `deletion_pending_at` and revokes other credentials | Only the retained delete token can retry the operation. Other account routes reject the user. |
| Deleted | The upload URL grace period elapsed, R2 media is verified empty, and the database transaction hard deleted the user | The success audit event and encrypted completion email are queued. The R2 object remains for restore protection. |
| Suppression pruned | A verified post deletion backup is safely retained and every older restore point is gone | The backup retention pass removes the R2 object. The deletion remains in active database state and audit history. |

There is no transition from pending back to active. A failed operation is retried rather than cancelled.

**API surface**:

Responses use the existing `success`, `data`, and `message` envelope.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/account` | `DELETE` | Initial request: `password` string required. Pending retry: no password required. No account ID or email. | `202`; `data.status` is `pending`; `data.requestId` is the server request UUID; message is `Account deletion accepted.` A retry returns the original request ID and message. | Sanctum bearer token with `account:delete`, for the current user only | `401` missing, expired, or revoked token; `403` missing ability or message `The current password is incorrect.`; `422` missing or malformed password; `429` rate limit; `503` disabled API or unavailable storage/database |

There is no separate status endpoint. The accepted response and the completion email are the caller's status signals. The caller's access token remains usable only for this delete retry while the account is pending.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Select the account | User ID and ownership scope | `User.id` resolved from the valid Sanctum bearer token; never from request input |
| Prove intent | Current password | Required request field `password`, checked against `User.password` with Laravel `Hash::check` |
| Authorize deletion | Required token ability | `account:delete` on the normal access token issued by login or refresh; refresh tokens retain only `refresh` |
| Limit password attempts | User and request IP key, five attempts per minute | Authenticated `User.id`, `Request.ip()`, and the existing Auth API rate limit policy |
| Record a request | `requestUuid` | Existing `CaptureAuthRequestUuid` middleware |
| Record an audit event | Event, outcome, user ID, client label, request UUID, and creation time | Fixed event and outcome values in AC-8; user ID from `User.id`; client label from the access token name; request UUID from middleware; timestamp from the backend UTC clock |
| Create the suppression key | `account-deletions/{userId}.json` | `User.id` from the current bearer token |
| Record intent time | `requestedAt` and `deletion_pending_at` | Backend UTC clock at accepted intent; the same timestamp is used for both |
| Return pending status | `status` and `requestId` | Fixed status `pending` and the R2 intent's `requestUuid` |
| Return pending message | `message` | Fixed copy `Account deletion accepted.` from this API contract |
| Reject an incorrect password | Error message | Fixed copy `The current password is incorrect.` from this API contract |
| Delay final media purge | Earliest purge time | `requestedAt` plus ten minutes, matching the existing signed upload URL lifetime |
| Retry deletion work | Attempts and delays | Existing background purge job policy: six attempts with delays of 60, 300, 900, 3600, and 10800 seconds, followed by hourly reconciliation |
| Find media objects | User specific pending and asset prefixes | `User.id`, using `pending/{userId}/` and `assets/{userId}/` |
| Record deletion completion | `completedAt` and success event time | Backend UTC clock after the active database no longer contains the user |
| Send completion email | Recipient address, name, purpose, subject, and body | Verified `User.email` and `User.name` read before hard deletion; fixed purpose and body from AC-9; `appName` from `config('app.name')`; the queued mailable is encrypted |
| Set email idempotency | Provider key | Existing auth mail pattern, `auth-email/` plus the completion `AuthAuditEvent.id` |
| Disclose backup retention | Email statement about retained copies | Fixed completion email copy and the existing seven day backup rule plus last verified backup exception |
| Restore an account deletion | Target user, tables, audit and email | R2 intent `userId`, `requestUuid`, and `completedAt`, applied to the isolated `pgsql_restore` target |
| Prune a suppression object | Safe backup cutoff | R2 `completedAt`, retained verified manifests, configured `backup.deadline_seconds`, and absence of the user in the active database |

**Key invariants**:

- A deletion request can act only on the user resolved from its bearer token. No caller supplied ID or email changes the target.
- The first durable R2 object is the irreversible intent. Never remove it because a later database or queue operation failed.
- Lock the user row while checking pending state and creating or reusing its intent, so concurrent requests cannot create separate request UUIDs.
- A repeat request while pending reuses the same object and request UUID. It creates no second accepted event or finalization job.
- The current access token is kept only for delete retries. All other access and refresh tokens are revoked at acceptance, and the final token is removed at completion.
- A pending user cannot sign in, refresh, request password recovery, read account data, sync, or access background endpoints. Only the retained token's delete retry is permitted.
- Do not hard delete the user or queue the completion email until all R2 media is removed and the account database transaction succeeds.
- R2 deletion is retried and verified after all previously issued upload URLs have expired. The account stays pending while any media remains.
- Accepted and success audit events use existing columns and the same request UUID. The reconciler and restore flow check the event type and outcome before creating one, and events contain no raw email, IP address, password, token, user agent, or arbitrary metadata.
- Previously queued auth messages follow the current encrypted queue policy. A password reset record is removed at acceptance, so an older reset link cannot change the pending account.
- The R2 intent has no bucket lifecycle expiry. The background object cleanup does not visit the `account-deletions/` prefix.
- The restore command applies suppression before it validates or approves the recovered target. A failed suppression blocks cutover.
- A restore target does not set `completedAt`. Only reconciliation against the active database can confirm the user is absent and start the retention clock.
- A manifest counts as a post deletion snapshot only when its `completed_at` is later than `completedAt` plus `backup.deadline_seconds`. This avoids counting a dump that began before deletion and finished afterward.
- Deletion removes active server data only. Audit and backup copies expire under their existing policies; local client storage is outside this API feature.
- The same normalized email may be used for registration after the original `users` row is hard deleted. No email tombstone is retained.
- If a durable intent exists but the database pending transaction failed, reconciliation may revoke every token because the request did not receive an accepted response and no caller token can be safely assumed.
- Log only the user ID, request UUID, operation, and safe error category for deletion failures. Do not log email, password, IP, token, or R2 object contents. No new alert provider is added at the current Prototype tier.

**Security model**:

Only a verified signed in account owner can initiate deletion, using a normal Sanctum bearer token with `account:delete` and a reentered password. The request cannot name another user. A pending account is blocked from all other account routes. The private R2 intent contains internal IDs and timestamps only; the bucket remains private and the object is never exposed to web or mobile clients. Email jobs remain encrypted and use the existing Resend idempotency mechanism. No named regulatory program or additional retention requirement was identified; sanitized audit events and encrypted backups follow the existing 90 day and backup retention policies.

**Configuration required**:

- No new environment variable or provider is required.
- Existing `BACKGROUND_R2_ACCESS_KEY_ID`, `BACKGROUND_R2_SECRET_ACCESS_KEY`, `BACKGROUND_R2_BUCKET`, and `BACKGROUND_R2_ENDPOINT` must be configured for the private background disk. Confirm no fixed lifecycle rule applies to `account-deletions/`.
- Keep `QUEUE_CONNECTION=database`; the protected system tick already drains jobs and runs the scheduler. The hourly reconciler must use overlap protection.
- Use existing Resend, sender, and encrypted `AuthEmail` configuration for the completion notice.
- Keep `AUTH_API_ENABLED=false` until the backup and restore gate is met. Apply the new `users.deletion_pending_at` migration with the existing direct migration connection only after that gate.
- The restore operator must provide the existing direct `DB_RESTORE_URL` for a new empty target and the existing private background R2 credentials.

**Critical test scenarios**:

- Happy path: authenticated owner submits the correct password, receives `202` with the request UUID, other credentials are revoked, pending routes are blocked, upload links expire, media is purged, the user is hard deleted, and the encrypted completion email is queued. Verify **AC-1** through **AC-6** and **AC-9**.
- Failure case: test wrong password, missing field, rate limit, R2 write failure, database failure after the R2 intent, queue insertion failure, and partial R2 deletion. Verify the selected status, retained intent, pending state, retries, and absence of premature success email. Verify **AC-2**, **AC-3**, **AC-4**, **AC-6**, and **AC-7**.
- Concurrency and retry: send simultaneous requests for one user and retry after losing the first response. Confirm one intent and request UUID, no duplicate work, and that only the retained delete token can retry. Verify **AC-5** and **AC-7**.
- Audit and email: verify accepted, failed, rate limited, and completed events; user reference nulling; 90 day retention; encrypted mail payload; stable provider idempotency; and the backup disclosure. Verify **AC-8** and **AC-9**.
- Restore and retention: restore a pre deletion archive into an isolated PostgreSQL target, apply pending migrations, suppress the account before checks, queue mail only for an incomplete intent with a restored user, and block on R2 or record failure. Test the 90 second backup deadline margin, old last verified archive, and pruning errors. Verify **AC-10** and **AC-11**.
- Scope and deployment: confirm no client local data is changed, a deleted email can be registered after hard deletion, disabled auth returns `503`, and persistent migration remains gated on a verified restore. Verify **AC-12** and **AC-13**.

## Build plan

Follow the backend Skateboard approach. Build one safe end to end deletion path across the API, database, R2, queue, and email, then add recovery and retention hardening. Do not enable the hosted endpoint until restore reconciliation and suppression retention are implemented and verified.

1. Add the nullable `deletion_pending_at` migration, the private R2 intent store, the `DELETE /api/account` route, `account:delete` token grants, password proof, rate limit, audit acceptance event, pending authorization rules, and idempotent `202` response. Test storage and database partial failure. Satisfies **AC-1** through **AC-5**, **AC-8**, and **AC-13**.
2. Add the retryable finalizer and hourly reconciler. Wait for upload URL expiry, purge and verify both media prefixes, hard delete user owned data, create the completion audit event, extend `AuthEmail` and `AuthEmailService` with the `account_deleted` purpose and subject, and queue the encrypted completion email in the same database transaction. Cover queue, R2, and mail failures. Satisfies **AC-5** through **AC-9** and **AC-12**.
3. Extend the existing restore service to verify the archive, migrate the isolated target, apply suppression records before validation, queue a completion email only for an incomplete record with a restored user, and fail closed on any reconciliation error. Satisfies **AC-10** and **AC-13**.
4. Extend the successful backup retention pass to prune only eligible suppression objects, using the active database check and backup deadline margin. Add PostgreSQL restore and retention coverage, then verify the hosted migration and R2 setup without enabling auth before the existing recovery gate. Satisfies **AC-11** and **AC-13**.

## Consequences

**Positive**:

- Account owners can delete their own active data without an administrator.
- R2 outages do not silently turn deletion into a partial success; the account remains pending and cleanup is retried.
- Durable suppression prevents an older full database backup from restoring a deleted account.
- The existing Laravel, Sanctum, queue, Resend, PostgreSQL, and R2 systems are reused without a new provider.

**Negative / tradeoffs**:

- The account may remain blocked with its database rows present while R2 is unavailable. The service records sanitized logs and failed jobs but adds no operator alert.
- A valid R2 intent can outlive a failed database update. Reconciliation may later complete a request that returned `503`, and there can be a short access window before the pending field is committed.
- The R2 record, backup restore path, and backup retention pass must stay consistent. Errors intentionally stop deletion completion or block recovery cutover.
- A previously queued auth email may still be delivered. Its password reset link is invalid, and failed encrypted mail jobs remain under the existing seven day policy.
- Database backups and audit events keep their existing retention, so deletion does not mean every historical copy disappears immediately.
- Web and mobile local data remain untouched, and this feature adds no deletion screen or local wipe behavior.

**Neutral**:

- The caller can reuse the same normalized email after hard deletion; the suppression object applies only to the original numeric user ID.
- A request with `202` means deletion was accepted, not that background media and database cleanup have completed.
- The completion email is the final user notice; no status endpoint is added.

## Follow-up

- [ ] Before enabling hosted deletion, configure and verify the existing private background R2 bucket, ensure the `account-deletions/` prefix has no fixed expiry, and confirm the restore operator can read and apply its records.
- [ ] After implementation, run the account deletion restore checklist against an isolated PostgreSQL target before applying the migration or enabling hosted account deletion.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).