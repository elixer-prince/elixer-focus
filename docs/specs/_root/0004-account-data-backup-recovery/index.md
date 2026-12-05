# 0004. Account data backup and recovery

**Date**: 2026-12-01
**Status**: In Progress

## Summary

Create an independent, encrypted copy of the complete hosted Laravel database and prove that an operator can restore it. Use private Cloudflare R2 storage in the EU, with a daily best effort trigger and a manual recovery runbook. Keep hosted authentication and account sync gated until the first restore succeeds.

## Requirements

**User stories**:

- As the app owner, I want a copy of hosted account data outside Neon so that a database loss does not make the only copy unavailable.
- As an authorized maintainer, I want a tested restore procedure so that I can recover the backend without replacing the damaged database before the replacement is checked.

**Acceptance criteria**:

- **AC-1**: The backup captures every schema and table in the active Laravel PostgreSQL database through a dedicated `focus_backup` role and direct connection named by `DB_BACKUP_URL`. The role has read only access to current and future application tables, requires TLS, and is separate from `DB_URL` and `DB_MIGRATION_URL`. It covers the whole application database, including framework and account tables, but not PostgreSQL cluster roles, hosting secrets, or local web and mobile data.
- **AC-2**: A backup uses PostgreSQL custom format through `pg_dump -Fc`, with a client version matching the Neon server major version. The archive is encrypted before it leaves the backend using PHP Sodium secretstream with XChaCha20 Poly1305. Manifest format version `1` defines the ciphertext framing as the Sodium secretstream header followed by frames, each containing an unsigned four byte big endian length and exactly that many ciphertext payload bytes; the length excludes its own prefix. Each plaintext message is at most 64 KiB. Mark the final data message with Sodium `TAG_FINAL`; for empty input, write one empty final message and no separate final frame. Reject incomplete prefixes or payloads, lengths that cannot encode a valid Sodium message with at most 64 KiB of plaintext, archives with no final message, and any bytes after the final message. The command verifies the archive structure before upload and never logs database contents or credentials.
- **AC-3**: Each completed backup has one encrypted archive object and one private JSON manifest in the EU jurisdiction Cloudflare R2 bucket. The required manifest fields are a UUID `backup_id`, UTC `completed_at`, unique `artifact_key`, a 64 character SHA 256 digest of the stored ciphertext, non negative `size_bytes`, `source_environment`, the latest applied Laravel `schema_migration`, `manifest_version` set to integer `1`, `encryption_algorithm` set to `sodium_crypto_secretstream_xchacha20poly1305`, and `encryption_key_id`. All fields are required. The manifest and archive have a one to one relationship. No relational database migration is added.
- **AC-4**: A GitHub Actions workflow targets 03:17 UTC daily and calls the existing protected `POST /api/system/tick` route. It sends only the configured tick URL and `SYSTEM_TICK_SECRET`; Neon, R2, and encryption credentials stay in the selected backend host secret store. The backup schedule remains best effort because GitHub may delay or drop scheduled runs. The one day recovery point objective is a target, not a guarantee.
- **AC-5**: Laravel exposes an operator only `backup:database` Artisan command for scheduled and manual exports. Both entry paths share one lock. A scheduled export becomes eligible after 03:17 UTC when there is no verified backup for the current UTC day. The command allows up to three total attempts for transient failures, with one second and then five second delays, inside a 90 second total deadline; otherwise it exits unsuccessfully. If the system tick returns `already_running`, the GitHub workflow retries every 15 seconds for up to 135 seconds, then exits unsuccessfully. A skipped tick is never counted as a backup success.
- **AC-6**: Retain verified backups for seven days. If a newer export fails, keep the last verified backup even when it is older than seven days. Write a manifest only after archive creation, structure validation, encryption, successful object upload, and an R2 object size check matching `size_bytes`. Do not prune any verified backup until a newer one is verified. Remove an uploaded object without a manifest only after it has remained orphaned for 24 hours, and only when doing so cannot remove the last verified recovery point.
- **AC-7**: The R2 bucket is private and uses Standard storage. The scheduled job uses a bucket scoped read and write token; restore uses a separate bucket scoped read only token. The encryption key is injected through the eventual backend host secret store and kept in an independent maintainer password manager. Keep each key version until every archive encrypted with it has expired.
- **AC-8**: Recovery is operator runbook based, with no new public API endpoint or admin UI. Restore the latest verified archive into a new empty PostgreSQL target, verify its checksum, decrypt it using the manifest key identifier, inspect it with `pg_restore --list`, restore it through a direct connection, compare its migration identifier, and run a backend database smoke check. Switch production connection secrets only after those checks pass; do not overwrite the source database in place.
- **AC-9**: The first complete restore succeeds before applying the persistent Auth API migrations or setting hosted `AUTH_API_ENABLED=true`, and before account sync relies on Neon as the only copy. Afterward, operators perform and log a complete restore drill monthly. Each restore drill targets a maximum four hour recovery time from restore start to backend readiness.
- **AC-10**: Backup or restore failures return a nonzero command or workflow result and write sanitized structured details to backend logs. A failed export does not publish a manifest or delete the last verified archive. Logs contain a backup identifier, duration, size, and safe error category, never credentials, encryption keys, account values, or archive contents.
- **AC-11**: Preserve the project's zero dollar constraint and do not automatically upgrade any plan. Check actual Neon transfer and R2 storage use. Before enabling account sync, hold the rollout for a human review if daily full exports approach Neon Free's 5 GB monthly public transfer allowance, the backup no longer fits the 90 second command deadline, or the R2 Standard free storage allowance cannot contain the retained set.

## Decision

**Chosen option**: Option 4: Encrypted R2 exports through the protected system tick

Use the existing Laravel scheduler and `POST /api/system/tick`, triggered by a small GitHub Actions workflow at 03:17 UTC, to create daily custom format PostgreSQL dumps. Encrypt them with PHP Sodium, store them with manifests in a private EU R2 bucket, retain seven days plus the last verified backup, and restore only through an operator runbook. (basis: root scope feature 7, production database spec 0003, `backend/AGENTS.md`, and the engineer's confirmed design answers)

**Implementation skills**: `cloudflare-r2` (`bagelhole/devops-security-agent-skills`, `.agents/skills/cloudflare-r2/`) · `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`) · `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`)

## Feature design

**Data model sketch**:

| Entity | Primary key | Required fields | Nullable fields | Relationship |
| --- | --- | --- | --- | --- |
| Encrypted database archive object | Unique `artifact_key` object key | Encrypted PostgreSQL custom format bytes | None | One archive has exactly one manifest |
| Backup manifest object | `backup_id` UUID | `completed_at` UTC timestamp, `artifact_key` string, `sha256` 64 character ciphertext digest, `size_bytes` non negative integer, `source_environment` string, `schema_migration` string, `manifest_version` integer set to `1`, `encryption_algorithm` fixed string set to `sodium_crypto_secretstream_xchacha20poly1305`, `encryption_key_id` string | None | One manifest describes exactly one archive; one archive has exactly one manifest |

Both objects live in R2, not in Neon. The manifest's `schema_migration` is the latest successfully applied value from the Laravel `migrations` table. The archive does not contain Neon cluster roles or hosting secrets; recreate database roles from spec 0003 during recovery.

**State transitions**:

`pending` → `dumped` → `structure_checked` → `encrypted` → `uploaded` → `manifested_and_verified` → `retained` → `expired`.

Any failure before `manifested_and_verified` leaves no manifest. A failed attempt may leave an orphaned encrypted object, which is not a recovery point and is eligible for later cleanup. The previous last verified archive remains untouched.

**API surface**:

| Interface | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `backup:database` | CLI command | No arguments for manual or scheduled use | Sanitized run identifier, outcome, and process exit code | Authorized backend operator shell | Nonzero exit for database, encryption, storage, deadline, or validation failure; overlapping invocation reports `already_running` |
| Existing `/api/system/tick` | `POST` | `Authorization: Bearer <SYSTEM_TICK_SECRET>`; no request body | Existing API envelope with `completed` or `already_running` status | Configured system tick secret | `401`, `429`, `503`, or `500`; `already_running` is not proof that a backup ran |
| Operator restore runbook | Manual procedure | Verified backup manifest, R2 read only credential, key version, and a new direct PostgreSQL target | Restored database and a recorded drill result | Authorized maintainer only | Checksum, key, archive, schema, or smoke check failure blocks cutover |

No product API endpoint, admin screen, or user initiated restore is added. The system tick continues to accept only its existing fixed command path and never accepts caller supplied commands.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Select the source database | Direct PostgreSQL URL and database name | Backend secret `DB_BACKUP_URL`, with `sslmode=require`; use the URL database name and do not use pooled `DB_URL` or privileged `DB_MIGRATION_URL` |
| Identify a backup | UUID `backup_id` and R2 object key | Backend UUID generation plus the configured environment prefix |
| Record completion | `completed_at` timestamp | Backend system clock in UTC, written after archive upload succeeds |
| Identify the source | `source_environment` | Backend `APP_ENV`, required to be `production` for hosted exports |
| Record schema compatibility | `schema_migration` | Latest successfully applied `migration` value from the database `migrations` table |
| Record integrity | Ciphertext digest and size | SHA 256 and byte count computed over the encrypted archive; the R2 object size check must match before the manifest is written |
| Identify encryption | Algorithm and key identifier | Fixed Sodium secretstream algorithm identifier and `BACKUP_ENCRYPTION_KEY_ID` |
| Decide whether a scheduled run is due | Current day and latest successful backup time | UTC clock and the latest valid manifest in the R2 backup prefix |
| Decide object expiry | Seven day cutoff and protected recovery point | Manifest `completed_at`, configured seven day retention, and newest verified manifest |
| Restore an archive | Archive key, integrity digest, encryption key version, and schema marker | The selected R2 manifest; the decryption key comes from the matching backend secret version and offline password manager copy |
| Restore to a new target | Destination database URL | A temporary direct URL supplied by the authorized operator; never use the source database URL or pooled connection |
| Cut over the application | New runtime, migration, and backup URLs | Operator updates the selected host's `DB_URL`, `DB_MIGRATION_URL`, and `DB_BACKUP_URL` only after all restore checks pass |
| Trigger the schedule | Tick URL and bearer secret | GitHub Actions `SYSTEM_TICK_URL` and `SYSTEM_TICK_SECRET`; only these tick credentials enter GitHub |
| Measure restore time | Start, finish, and backend readiness | Operator runbook timestamps and the backend smoke check; no new restore audit table is introduced |

**Key invariants**:

- The active backend uses a dedicated direct backup role with read only access to current and future application tables. It cannot change schema or application data. Any future row security policy must be checked to ensure the export still includes every intended row.
- Every archive is client side encrypted before upload. The bucket remains private, uses the EU jurisdiction and `auto` S3 region, and has no public access or browser CORS requirement.
- The manifest is written after the encrypted archive is uploaded and checked. A checksum mismatch, wrong key, malformed archive, or missing manifest makes the object ineligible for restore.
- Manifest format version `1` begins with the Sodium secretstream header, followed by frames whose unsigned four byte big endian prefix counts only the following ciphertext payload bytes. Each payload decrypts to at most 64 KiB of plaintext, and the final data message carries Sodium `TAG_FINAL`; empty input is one empty final message, not a separate final frame. Readers reject incomplete prefixes or payloads, invalid lengths, a missing final message, and bytes after the final message. The checksum covers the full ciphertext including its header and framing.
- Manual and scheduled invocations share one backup lock. The 90 second deadline leaves time for the existing queue drain within the system tick's 120 second lock. If a backup cannot fit, do not lengthen the shared tick lock; hold account sync and revisit the runner.
- Retry transient export failures after one second and five seconds, up to three total attempts and within the command deadline. Retry an occupied system tick every 15 seconds for at most 135 seconds; then fail the workflow visibly.
- An uploaded archive without a manifest is an orphan, never a restore point. Keep it for 24 hours before cleanup so interrupted writes can be diagnosed.
- Retention is application managed. Do not use a fixed R2 lifecycle expiry because it could delete the only verified backup during an outage.
- Keep the newest verified archive and matching decryption key until a newer verified archive exists. Remove an archive and manifest together only after the retention test confirms another verified restore point remains.
- The GitHub workflow contains no Neon, R2, or archive encryption credentials. The backend host owns those secrets. Never log URLs, keys, plaintext database data, or decrypted archive content.
- The workflow is best effort. A missed or dropped GitHub schedule can exceed the one day recovery point objective; monthly restore drills and operator checks do not make that a hard service guarantee.
- Do not automatically buy or upgrade a service plan. Check Neon transfer and R2 storage before account sync or a data size increase.

**Security model**:

The archive contains personal account information, password hashes, token hashes, audit records, and Laravel session, cache, and queue state. Local browser and mobile data are outside this feature. No named regulatory program was identified in the existing auth decision. The owner accepted normal seven day expiry and the exception that the last verified copy can remain longer when a newer export fails.

Only the backend backup command can read the source database and write backup objects. Its database identity is read only and direct. Its R2 token is limited to the backup bucket and has the object permissions required to list, upload, and prune. A different bucket scoped read only token is used for restore. Operators alone can decrypt or restore, using the key version in the manifest and the separately held key copy. The web and mobile clients receive no backup credentials or endpoints.

**Configuration required**:

- `DB_BACKUP_URL`: direct Neon connection for the dedicated read only backup role, with TLS required.
- `BACKUP_R2_ENDPOINT`: Cloudflare R2 endpoint for the EU jurisdiction.
- `BACKUP_R2_BUCKET`: private Standard storage bucket name.
- `BACKUP_R2_ACCESS_KEY_ID` and `BACKUP_R2_SECRET_ACCESS_KEY`: bucket scoped read and write token for scheduled exports and retention.
- `BACKUP_ENCRYPTION_KEY` and `BACKUP_ENCRYPTION_KEY_ID`: base64 encoded 32 byte Sodium secretstream key and stable key version identifier; keep a protected independent copy outside the host.
- `SYSTEM_TICK_URL`: GitHub Actions variable or secret for the selected production API's `/api/system/tick` URL, set only after the API host is selected.
- `SYSTEM_TICK_SECRET`: the existing system tick bearer secret, stored in the backend host and GitHub Actions secrets. Do not add any database, R2, or encryption secrets to GitHub.
- `DB_RESTORE_URL`: temporary direct connection for the new empty restore target, supplied by the operator during a drill or incident and not stored in the scheduled service.
- `postgresql-client` and PHP Sodium: install the PostgreSQL client tools matching the Neon server major version and enable the Sodium extension in the backend image and CI test runtime.
- `league/flysystem-aws-s3-v3`: Composer adapter for Laravel's existing S3 filesystem support, configured as a dedicated private R2 disk with region `auto`.

**Critical test scenarios**:

- Happy path: back up a disposable PostgreSQL database, inspect the custom archive, and round trip plaintext inputs of zero bytes, exactly 64 KiB, and 64 KiB plus one byte. Confirm each prefix counts only the following ciphertext bytes, no plaintext message exceeds 64 KiB, the final data message carries Sodium `TAG_FINAL`, and empty input uses one empty final message with no separate frame. Then upload it, validate its manifest and checksum, restore it into a fresh target, and run the backend smoke check, verifies **AC-1**, **AC-2**, **AC-3**, **AC-8**, and **AC-9**.
- Failure case: inject a database, storage, encryption, checksum, object size, timeout, and manifest write failure. Also test a truncated four byte prefix, a payload shorter than its declared length, an invalid ciphertext length, a stream with no final message, and bytes after the final message. Confirm malformed archives are rejected and failures do not log secrets, prune the prior verified archive, or publish a partial manifest, verifies **AC-2**, **AC-5**, **AC-6**, and **AC-10**.
- Concurrency and schedule: run manual and scheduled invocations together, exercise an `already_running` tick response and a delayed workflow, and prove only one backup is created and a late tick can still detect the missing daily manifest, verifies **AC-4** and **AC-5**.
- Retention and key rotation: expire ordinary objects, retain the last verified archive beyond seven days after newer failures, and decrypt archives using their recorded key versions, verifies **AC-3**, **AC-6**, and **AC-7**.
- Authorization: prove a runtime role, mobile client, and public API caller cannot read, list, decrypt, or restore backup objects; prove the backup role cannot write database rows or alter schema, verifies **AC-1**, **AC-7**, and **AC-8**.
- Production gate and cost: keep hosted auth disabled until a real restore passes; measure Neon transfer and R2 storage and block account sync when the free tier or runtime gate is at risk, verifies **AC-9** and **AC-11**.

## Build plan

Follow the root Skateboard approach. First complete one small end to end backup and restore with the current starter database. Then add safe scheduling, retention, retries, and the pre sync cost gate; there is no relational schema migration because the manifest is an R2 object.

1. Add the direct backup connection, read only database role grants, PostgreSQL client tools, Sodium extension, and Laravel S3 adapter. Implement `backup:database` to create a custom format dump, check its structure, encrypt it, upload it to a private R2 test bucket, and write its manifest last. Verify a fresh target restore before adding scheduling, satisfies **AC-1**, **AC-2**, **AC-3**, and **AC-8**.
2. Add the shared backup lock, daily due check, one second and five second retry delays, 90 second command deadline, safe failure status, application managed seven day cleanup, 24 hour orphan grace period, and last verified protection. Cover partial uploads, object size mismatch, checksum mismatch, and key versions, satisfies **AC-5**, **AC-6**, **AC-7**, and **AC-10**.
3. Add the GitHub Actions schedule at 03:17 UTC to call the existing protected system tick, poll an `already_running` response every 15 seconds for up to 135 seconds, and keep all database and R2 credentials in the selected backend host. Exercise delayed and failed workflow calls after the production API host is configured, satisfies **AC-4** and **AC-10**.
4. Write and execute the operator restore runbook against a fresh target, complete the first restore before persistent auth migrations or hosted auth, then run monthly drills and add the Neon transfer and R2 capacity review before account sync. Satisfies **AC-8**, **AC-9**, and **AC-11**.

## Consequences

**Positive**:

- Hosted data has an encrypted copy outside Neon before account and task sync depend on it.
- The archive is standard PostgreSQL custom format and can be restored without relying on Neon's short history window.
- Operators can verify both archive integrity and application readiness before changing production connections.
- The scheduler stores only a limited tick credential in GitHub Actions; database, R2, and encryption credentials remain with the backend host.

**Negative / tradeoffs**:

- A full daily `pg_dump` transfers the full database from Neon. Neon Free allows 5 GB of public transfer per project each month, so a database near 170 MB can approach that allowance over 30 daily exports. Exhausting it can suspend the project until the next billing period or a human approved plan change.
- The existing system tick holds a 120 second lock and runs queue work before the scheduler. The 90 second command deadline limits database size and leaves little room for slow storage or future growth.
- GitHub scheduled workflows can be delayed or dropped. The one day recovery point target is not guaranteed, and there is no independent missed run monitor in this zero cost design.
- The seven day history cannot recover data corruption discovered after every clean copy has expired. The last good copy can stay longer only while newer exports are failing.
- Losing the separate encryption key makes retained archives unusable. R2, Neon, GitHub Actions, and the operator still require human configuration and periodic review.

**Neutral**:

- No application database table, user interface, or product endpoint is added.
- Restore drills are manual and recorded in sanitized operator logs; there is no restore audit table.
- Local web and mobile data remain local and are not backed up by this feature.

## Follow-up

- [ ] Choose the production API host, then set `SYSTEM_TICK_URL` and `SYSTEM_TICK_SECRET` in GitHub Actions and the backend host. Confirm the scheduled workflow uses only included GitHub Actions minutes and runs from the default branch.
- [ ] The daily backup workflow does not provide the timely queue worker or daily auth retention schedule required by the Auth API. Complete the separate protected queue and scheduler setup under production web sign in before enabling hosted authentication.
- [ ] Before account sync, measure actual database size, monthly Neon public transfer, R2 Standard storage, and full command duration. Hold sync if the 5 GB transfer allowance, the 10 GB month storage allowance, or the 90 second deadline is at risk; obtain a human approved plan or revised backup design first.
- [ ] Add the installed `cloudflare-r2` conventions to `backend/AGENTS.md` and record the Cloudflare Docs MCP in the backend context through the project's context maintenance workflow. The selected documentation MCP endpoint is `https://docs.mcp.cloudflare.com/mcp`; it is not connected by this task and does not operate buckets.
- [ ] Complete the initial real restore and monthly restore drills before marking this feature done. Keep `AUTH_API_ENABLED=false` and do not apply persistent auth migrations until the initial restore succeeds.

## Rationale

Reasoning, alternatives, and sources: see [rationale.md](rationale.md).