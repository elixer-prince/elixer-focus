# Account deletion rationale

## Context

The Laravel backend already serves web and mobile accounts through Sanctum bearer tokens. User owned sync data, auth records, settings, sessions, and private background media are stored across PostgreSQL and R2. The accepted Auth API contract does not include user initiated deletion.

The backup process stores full encrypted database snapshots. Recovery restores a complete snapshot, so a snapshot taken before deletion can contain the account and its credentials. Background upload URLs remain valid for ten minutes, auth mail is queued and encrypted, and the project has no account deletion alert service or separate client deletion screen.

The requested feature is the backend contract only. The product uses the existing Prototype rigor, has no named regulatory program or additional retention rule, and must preserve the current audit and backup policies. The account owner wants a permanent deletion and does not want recovery to restore the deleted account.

This is a new account deletion decision. It adds one narrowly scoped access token ability and deletion specific restore behavior without replacing the existing Auth API or general backup and recovery contracts.

## Options considered

### Option 1: Delete database rows in the request and clean media later

Delete the user and cascading rows in one request, then queue media cleanup.

**Pros**:
- The main database data disappears quickly, and the caller receives a simple completed response.
- The flow uses familiar database transactions and the existing media queue.

**Cons**:
- An older full database backup can restore the deleted user and tokens.
- Storage failure can leave private media behind after the account row is gone, with no durable restore suppression record.
- Lost responses are difficult to distinguish from failed deletion.

### Option 2: Wait for all deletion work in the request

Keep the request open until database records, signed upload URLs, and R2 objects are fully removed before returning.

**Pros**:
- The caller receives a completed response only after active data cleanup finishes.
- There is no pending state to explain to a client.

**Cons**:
- The ten minute upload URL lifetime and R2 availability make the request slow or likely to fail.
- A request timeout can still hide whether database and R2 operations completed.
- It does not prevent an older database backup from restoring the account.

### Option 3: Durable deletion intent with retry and restore suppression

Write a private R2 intent, block the account in PostgreSQL, retry cleanup in the existing queue, and apply the same intent during restore.

**Pros**:
- A deletion cannot be lost when a database update or queue dispatch fails after the intent is durable.
- The account stays blocked while cleanup retries, and an older database restore cannot revive it.
- Repeated requests and cleanup attempts can reuse the same request UUID and object key.
- The design reuses the existing R2 bucket, database queue, Sanctum tokens, audit events, and Resend mail path.

**Cons**:
- PostgreSQL and R2 do not share one transaction, so an intent can remain after a `503` and reconciliation may complete it later.
- The account and its database rows remain pending while media cleanup is unavailable.
- Restore, backup retention, and deletion intent handling must remain coordinated, which adds operational and test work.
- A pending operation has no new operator alert; the team uses sanitized logs and failed jobs.

## Rationale

Option 3 is the only option that meets the chosen requirement that a restored full database snapshot must not bring back a deleted account. It also fits the existing private R2 disk, database queue, request UUID, auth audit, and account email patterns without adding a provider.

The R2 object is written before the database pending state because an intent that exists only in PostgreSQL would be absent from an older restore. The database field blocks normal account routes without making every request depend on R2. If the database update fails after the intent write, the endpoint reports a temporary error, keeps the durable intent, and lets the hourly reconciler finish. This accepts a short access window rather than adding an R2 lookup to every authenticated request.

The completion timestamp is set only when the active database confirms the user is absent. A restore target can apply the intent before cutover, but it cannot start suppression retention by itself. The backup retention pass waits for a verified archive whose dump must have started after completion, and preserves the intent while any older restorable archive remains.