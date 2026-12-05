# Rationale: Account data backup and recovery

## Context

> ⚠️ Premise note: A free scheduled workflow cannot guarantee a successful export within 24 hours, and daily full dumps can exhaust Neon Free transfer before its storage limit. This design is suitable only for the closed prototype; do not treat it as a production recovery guarantee or enable account sync until measured usage fits the limits or a human approves a stronger plan.

The Laravel backend uses one Neon PostgreSQL database for the hosted service. The current database has eight starter tables; auth migrations and future account data are gated until a backup and restore path is proven. Browser and mobile task data remains local and is not included in this feature. (basis: `docs/specs/_root/0003-production-database/index.md`, `docs/specs/backend/0002-auth-api/index.md`, and `backend/AGENTS.md`)

Neon Free is a closed prototype choice. Its six hour history and one manual snapshot are not an independent copy. The plan includes 1 GB of database storage and 5 GB of public network transfer per project each month. A daily full export reads the full database before local compression, so the transfer limit may become relevant before the storage limit. (basis: production database spec 0003 and current Neon plan documentation)

The root scope requires the export schedule, retention, protected storage, and a successful restore before hosted auth or sync depends on Neon. The project remains zero cost, the production host is not selected, and the existing protected system tick runs queued work and Laravel's fixed scheduler synchronously under a 120 second lock. The database contains personal account values and credential hashes, but the auth decision identifies no named regulatory program. (basis: root scope feature 7, production database spec 0003, `backend/app/Http/Controllers/Api/SystemTickController.php`, and the engineer's answers)

## Options considered

### Option 1: Neon recovery only

Rely on Neon's point in time history and manual snapshots without a second copy. This has the fewest moving parts and no export transfer, but it does not meet the root scope's independence requirement and leaves the project exposed to the provider's short free history. (basis: production database spec 0003 and the engineer's requirement for an independent copy)

**Pros**:

- Requires no new storage account, encryption key, package, or scheduled job.
- Avoids daily public transfer from Neon.

**Cons**:

- Keeps the only recovery copy inside the same database provider.
- The current free history is only six hours, with one manual snapshot, and has no independent restore proof.

### Option 2: Run the full backup directly from GitHub Actions

Have a scheduled GitHub runner connect to Neon, run the dump and encryption, and upload directly to R2. This removes the HTTP request and shared tick lock from the export, but requires Neon, R2, and encryption secrets in GitHub. (basis: existing GitHub Actions workflows, Neon direct connection guidance, and the engineer's zero cost and secret custody answers)

**Pros**:

- The export is not constrained by the backend system tick's 120 second lock.
- The runner can report its own command output and process status.

**Cons**:

- Exposes three highly sensitive credentials to a second secret boundary and to workflow code.
- Still depends on GitHub's best effort schedule and consumes included runner minutes.
- Does not remove Neon public transfer or free tier limits.

### Option 3: Use a dedicated paid scheduler or managed backup service

Run the export in a longer lived or dedicated job environment, or buy a managed backup service. This can provide more execution time and operational tooling, but adds recurring cost or another provider. (basis: the production database spec's zero dollar constraint and the backend's existing system tick)

**Pros**:

- Avoids placing a large database export inside an HTTP request lock.
- A managed service may offer stronger schedule monitoring and retention tools.

**Cons**:

- Conflicts with the accepted zero dollar prototype constraint unless the owner approves a cost change.
- Adds a new hosting or backup vendor and its credentials before workload requires it.
- A paid scheduler alone does not remove Neon transfer limits or prove a restore.

### Option 4: Encrypted R2 export through the existing protected tick

Use the backend's direct read only database credential to create an encrypted PostgreSQL archive, store it and its manifest in a private EU R2 bucket, and let GitHub Actions call the existing protected scheduler route once daily. This reuses the backend's secret boundary and existing scheduler, while keeping the job small enough for the current closed prototype. (basis: root scope feature 7, the existing system tick implementation, the R2 and Neon skills, and the engineer's selected options)

**Pros**:

- Keeps database, R2, and decryption secrets in the backend host rather than GitHub.
- Stores a separate encrypted recovery copy in an EU bucket with free standard storage and no egress charge.
- Needs no new database table or public product endpoint.

**Cons**:

- The full dump and upload must fit a 90 second deadline inside a 120 second system tick lock.
- GitHub's schedule is best effort, so the daily cadence cannot promise a hard 24 hour recovery point.
- Full exports consume Neon public transfer and the R2 free allowance is finite.

## Rationale

Option 4 is the smallest independent recovery path that respects the prototype's zero dollar constraint and uses the existing Laravel database, scheduler, and protected tick. The backend owns the high value credentials, while the R2 copy is private, encrypted before upload, and in the EU jurisdiction selected to match the Neon region. The custom PostgreSQL format remains portable and permits inspection before a restore. (basis: `docs/scope/_root/scope.md`, production database spec 0003, the installed Cloudflare R2, Neon, PostgreSQL, and Laravel skills)

The 120 second shared lock and GitHub schedule are real limits, not details to hide. The 90 second total command deadline bounds the synchronous work; the daily trigger remains best effort. This is acceptable only for the current closed prototype. Before account sync, measured transfer, archive size, storage, and runtime must remain within the free and time limits or the owner must explicitly approve a different design. (basis: `backend/app/Http/Controllers/Api/SystemTickController.php`, the engineer's answers, current Neon and GitHub documentation)

The manifest is stored outside Neon because recovery metadata must survive loss of the database. A fixed provider lifecycle rule cannot preserve the last verified archive when newer exports fail, so cleanup belongs in the application and must be tested with a failure simulation. The manifest is written last and records the ciphertext digest and key version. (basis: the engineer's approved data model, Cloudflare R2 skill, and PostgreSQL backup verification practice)

Manifest version `1` uses a fixed four byte unsigned big endian prefix for each ciphertext payload, and the length excludes the prefix. This makes frame boundaries deterministic and lets readers reject lengths outside the valid Sodium message size. The final data message carries `TAG_FINAL`, avoiding a separate terminator frame; empty input is one empty final message. The tradeoff is four framing bytes per message and a fixed 64 KiB plaintext chunk ceiling. Changing these rules later requires a new manifest version.

## References

**Project sources**:

- `AGENTS.md`, `backend/AGENTS.md`, root scope feature 7, `docs/specs/_root/0003-production-database/`, and `docs/specs/backend/0002-auth-api/index.md`.
- `backend/app/Http/Controllers/Api/SystemTickController.php`, `backend/routes/api.php`, `backend/routes/console.php`, `backend/config/filesystems.php`, `backend/config/database.php`, `backend/Dockerfile`, and `backend/composer.json`.
- Installed `cloudflare-r2`, `neon-postgres`, `postgres-best-practices`, and `laravel-best-practices` skills.

**Practices & standards**:

- PostgreSQL logical backup and restore validation with `pg_dump` and `pg_restore`.
- Least privilege database roles, client side authenticated encryption, immutable restore inputs, and preserving the last verified recovery point.
- Best effort scheduled workflows are not service level guarantees; a backup is proven only by a successful restore.

**Links**:

- Neon plans and limits: https://neon.com/docs/introduction/plans
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Cloudflare R2 data location and fixed bucket jurisdiction: https://developers.cloudflare.com/r2/reference/data-location/
- Cloudflare R2 S3 API compatibility: https://developers.cloudflare.com/r2/api/s3/api/
- GitHub Actions schedule event and delay behavior: https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#schedule