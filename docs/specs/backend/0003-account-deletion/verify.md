# Account deletion verification

Use an isolated test database and a private test R2 bucket. Do not use production account data or credentials. Keep `AUTH_API_ENABLED=false` for hosted environments until the existing backup and restore gate has passed.

## Request and authorization

- [ ] A valid verified user with an `account:delete` access token and correct `password` receives `202` in the standard envelope with `status: pending` and the generated request UUID.
- [ ] The user ID comes from the authenticated token. A request cannot choose another user's ID or email.
- [ ] Missing password returns `422`; a wrong password returns `403`; neither writes an R2 marker or changes any database row.
- [ ] Missing, expired, or revoked tokens return `401`; an access token without `account:delete` returns `403`.
- [ ] Login and refresh issue `account:delete` only on normal access tokens. Refresh tokens remain limited to `refresh`. A pre change access token must refresh or sign in again.
- [ ] Five password attempts per minute for the same user and IP are accepted at most; the next request returns `429` with `Retry-After` and records a sanitized rate limit event.
- [ ] `AUTH_API_ENABLED=false` returns the existing generic `503` envelope and does not write an intent or send email.

## Pending state and retries

- [ ] The intent object has one stable key per user and contains `userId`, UTC `requestedAt`, `requestUuid`, and nullable `completedAt`, with no email, password, or token.
- [ ] A repeated request from the retained delete token returns the same request UUID without requiring a password or adding duplicate events or work.
- [ ] Initial acceptance and completion events are idempotent by request UUID; finalizer and restore retries do not add duplicate success events.
- [ ] All other access and refresh tokens, password reset rows, and session rows are removed when the pending state commits. Pending users cannot use user, sync, background, login, refresh, or password recovery routes.
- [ ] If R2 cannot store the intent, the endpoint returns `503` and database state remains unchanged.
- [ ] If R2 stored the intent but the pending database transaction fails, the endpoint returns `503`, keeps the intent, and the hourly reconciler later blocks and deletes the account.
- [ ] Queue dispatch failure after pending state is durable does not lose the intent; hourly reconciliation requeues it.

## Media and completion

- [ ] Finalization waits until ten minutes after `requestedAt`; no account media is declared removed before all previously issued upload URLs have expired.
- [ ] Purge enumerates both user prefixes through all pages, deletes in supported batches, and verifies that both prefixes are empty.
- [ ] Inject partial R2 failure. The user remains pending, database rows remain, the completion email is not queued, and a later retry can finish idempotently.
- [ ] After media removal, hard deletion cascades user owned rows, removes the final token, nulls the audit user reference, records completion, and queues one encrypted email in the same database transaction.
- [ ] A failure to queue the completion email rolls back the hard deletion and leaves the user pending for retry.
- [ ] The completion email is sent only after completion, uses the verified address from the user row, has purpose `account_deleted`, the account deletion subject, no action link, and the backup retention disclosure. Its Resend idempotency key is `auth-email/{AuthAuditEvent.id}`. A provider failure does not restore the account.
- [ ] Previously queued reset mail may still send, but its reset row is gone and the link cannot change the pending account. Failed mail jobs follow existing retention.

## Audit, restore, and retention

- [ ] Acceptance and success audit events share the request UUID; rejected passwords and rate limits use existing fields and do not store IP, email, password, or token values.
- [ ] Restore a pre deletion archive into an isolated PostgreSQL target. Verify the archive schema marker, apply pending migrations to that target, then confirm suppression removes the matching user and media before final validation.
- [ ] A pending suppression record with a restored user queues the completion email in the restore target. A completed record does not queue a duplicate email.
- [ ] `backup:restore` fails and does not approve cutover if an intent object is unreadable, malformed, or cannot be applied.
- [ ] Restore reconciliation leaves `completedAt` null until the active database confirms the user is absent after cutover.
- [ ] Suppression pruning keeps objects with null `completedAt`, any retained pre completion archive, no verified post deletion archive, a matching user in the active database, or an uncertain backup listing.
- [ ] A manifest counts only when `completed_at` is later than `completedAt` plus the configured 90 second backup deadline. Test a dump that started before deletion but finished afterward.
- [ ] A last verified backup remains protected during newer backup failures, and its related suppression objects are not pruned.

## Scope and release gate

- [ ] No web or mobile local storage is changed by this backend feature.
- [ ] The normalized email becomes available for registration only after the original user row is hard deleted.
- [ ] Apply the persistent PostgreSQL migration only after a successful isolated restore, and keep hosted auth disabled until R2, queue, mail, and restore handling are verified.