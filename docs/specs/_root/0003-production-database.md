# 0003. Production database

**Date**: 2026-11-28
**Status**: In Progress

## Summary

Use Neon Free, a managed PostgreSQL database, for the Laravel backend during closed prototyping. Web requests use Neon’s pooled connection (a relay that reuses database connections), while migrations use a separate direct connection. Local development and tests remain on SQLite, and valuable account data must not depend on Neon as its only copy until an independent export and restore plan is tested.

## Context

> ⚠️ Premise note: The scope calls this the production database, but the target is an early closed prototype, not a public launch. A free database tier with no uptime guarantee and only six hours of restore history would be a poor permanent home for irreplaceable synced data. This decision covers the prototype only and requires a separate backup and restore plan before future account sync relies on the database as the only copy.

The Laravel 12 backend is still a framework skeleton. Its migrations create user, password reset, session, cache, and queue support tables. Local development and PHPUnit use SQLite, and there are no product API routes or task and settings tables yet. Account access and task sync are separate planned features. (basis: `docs/scope/backend/scope.md`, `docs/scope/_root/scope.md`, `backend/.env.example`, `backend/database/migrations/`, `backend/phpunit.xml`)

The first hosted environment must fit a zero dollar budget and a small closed prototype. Early users are in Jamaica and Nigeria, there is no special data residency rule, and the API hosting platform is not selected. The owner also relies on the app daily, so the distinction between current local data and future hosted data matters. The current backend database does not contain the app’s task or timer data. (basis: the engineer’s answers in the design conversation and `docs/scope/_root/scope.md`)

## Requirements

**User stories**:

- As the backend developer, I want the hosted Laravel API to use PostgreSQL so that future account and device sync can build on a relational database.
- As the app owner, I want the prototype to stay free and simple without treating limited recovery as sufficient for valuable synced data.

**Acceptance criteria**:

- **AC-1**: The hosted Laravel environment connects to managed PostgreSQL on Neon Free, using one European region chosen to balance the initial users in Jamaica and Nigeria. The API host, when selected, is placed in the same region where possible.
- **AC-2**: Hosted application requests use Neon’s pooled PostgreSQL connection through `DB_URL`; migration commands use a separate direct connection through `DB_MIGRATION_URL`. Both require TLS (encrypted network transport).
- **AC-3**: Local development and PHPUnit continue to use SQLite. `backend/.env.example` documents the hosted variables without containing real credentials or changing the local default.
- **AC-4**: The existing Laravel migrations can create the eight current starter tables on a fresh PostgreSQL database without adding account or task sync tables or API endpoints.
- **AC-5**: The runtime database role can use current and future application tables created by the migration role through default privileges, but cannot change the schema. A separate migration role can apply schema changes. Neither credential is committed to the repository or exposed to web or mobile clients.
- **AC-6**: A connection failure does not fall back to SQLite or retry writes automatically. Laravel reports the failure and logs it without exposing credentials. Free tier limits do not trigger automatic paid upgrades, and a failed migration stops without destructive rollback.

## Options considered

### Option 1: Neon Free for the prototype

Use standard PostgreSQL as a managed service on Neon’s free plan. It provides a selectable European region and enough capacity for the current closed prototype, while accepting idle suspension, limited recovery, and no uptime SLA. (basis: the engineer’s zero dollar and early prototype constraints, Neon plan and scale to zero documentation)

**Pros**:

- Provides a real PostgreSQL target without a monthly database charge.
- The provider handles routine database operations, and a European region is available for the first users.
- PostgreSQL remains portable to another provider if the app outgrows the free plan.

**Cons**:

- Compute suspends after five idle minutes, which can delay the first request after inactivity.
- The free plan includes 1 GB of storage, 100 compute hours per project each month, six hours of point in time restore history, and one manual snapshot. It has no uptime SLA.
- Neon has no African region, and its free recovery is not enough to make it the only copy of valuable synced data.

### Option 2: Railway Free PostgreSQL

Use Railway’s free database as another managed PostgreSQL option. Its lower storage allowance and lack of free region selection are less suitable for the chosen regional balance. (basis: provider comparison in the design conversation and the engineer’s one region requirement)

**Pros**:

- Provides a managed PostgreSQL service without choosing a separate database operator.
- Could be convenient if the Laravel API later runs on the same platform.

**Cons**:

- The free database has a 0.5 GB volume, sleeps when idle, and does not offer free region selection, so it is a weaker fit for the chosen regional balance.
- It still has free tier availability limits and would not remove the need for a future recovery plan.

### Option 3: Self hosted PostgreSQL

Run PostgreSQL on a server the project operates directly. This offers control over configuration but makes patching, backups, monitoring, and recovery the owner’s responsibility. (basis: the engineer chose a managed service and the project has no database operations team)

**Pros**:

- Full control over the database version, region, and operating configuration.
- Can be moved to a larger server when workload grows.

**Cons**:

- Requires the project owner to operate upgrades, backups, monitoring, and recovery.
- A zero cost host would still have hardware, availability, and maintenance limits.

### Option 4: Wait for a paid managed database

Keep the backend in development until a paid managed PostgreSQL plan with stronger recovery and availability fits the budget. (basis: the engineer’s stated zero dollar budget and acceptance of a closed prototype)

**Pros**:

- Avoids relying on a free tier for future valuable data.
- Allows provider selection to match the eventual API host and reliability needs.

**Cons**:

- Delays testing the hosted PostgreSQL path until a budget is available.
- Does not help the current closed prototype validate its migrations against PostgreSQL.

## Decision

**Chosen option**: Option 1: Neon Free for the prototype.

Use a single Neon PostgreSQL branch in a European region. Laravel web requests use the pooled URL in `DB_URL`; migration commands use the direct URL in `DB_MIGRATION_URL` through a named `pgsql_migrations` connection. Require TLS for both URLs, preserve SQLite for local development and tests, and review the plan before public launch or when free limits become relevant. Neon’s free plan is a prototype choice, not a long term availability commitment. (basis: `docs/scope/_root/scope.md`, `backend/config/database.php`, the engineer’s answers, and the installed `neon-postgres` skill)

**Implementation skills**: `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`) · `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`)

## Rationale

The backend already uses Laravel’s database configuration and migrations, and the future data is relational. A managed PostgreSQL service fits that direction without adding another application backend. Neon Free meets the current zero dollar constraint, while the selected European region is a practical single region compromise for the early users in Jamaica and Nigeria. (basis: `backend/config/database.php`, the existing migrations, the engineer’s region and budget answers)

The pooled runtime connection follows Neon’s guidance for web traffic, while the direct migration connection avoids running schema changes through the pooler. Separate database roles limit the runtime credential to ordinary data access. These choices keep PostgreSQL portable and avoid Neon specific query features. (basis: the installed `neon-postgres` and `postgres-best-practices` skills, least privilege practice)

Neon Free is not suitable as a permanent reliability decision. Its idle suspension, quota limits, lack of an uptime SLA, and short restore window are acceptable only while the backend contains starter records and the prototype can tolerate interruption. Before account sync stores valuable app data in the database, an independent export and tested restore process must be designed. (basis: the engineer’s recovery and sync answers, Neon plan and restore documentation)

## Feature design

**Data model sketch**:

The PostgreSQL schema mirrors the current Laravel starter migrations only. No account sync or product task tables are added by this decision. Primary keys, unique constraints, indexes, and nullability remain as currently defined. (basis: the engineer approved the existing migration model)

| Entity | Primary key | Other fields and constraints |
| --- | --- | --- |
| `users` | `id` big integer | Required `name`, unique required `email`, nullable `email_verified_at`, required `password`, nullable `remember_token`, nullable `created_at` and `updated_at` timestamps |
| `password_reset_tokens` | Required `email` string | Required `token`, nullable `created_at` timestamp |
| `sessions` | Required `id` string | Nullable indexed `user_id` big integer, nullable `ip_address` string of length 45, nullable `user_agent` text, required `payload` long text, required indexed `last_activity` integer |
| `cache` | Required `key` string | Required `value` medium text and required `expiration` integer |
| `cache_locks` | Required `key` string | Required `owner` string and required `expiration` integer |
| `jobs` | Auto incrementing `id` big integer | Required indexed `queue` string, required `payload` long text, required `attempts` unsigned tiny integer, nullable `reserved_at` unsigned integer, required `available_at` and `created_at` unsigned integers |
| `job_batches` | Required `id` string | Required `name` string, `total_jobs`, `pending_jobs`, and `failed_jobs` integers, `failed_job_ids` long text, nullable `options` medium text, nullable `cancelled_at` and `finished_at` integers, required `created_at` integer |
| `failed_jobs` | Auto incrementing `id` big integer | Unique required `uuid`, required `connection` and `queue` text, required `payload` and `exception` long text, required `failed_at` timestamp defaulting to the current time |

`users` has a logical one to many relationship to `sessions` through nullable `sessions.user_id`, with no foreign key. `password_reset_tokens.email` is a logical zero or one relationship to unique `users.email`, also without a foreign key. Cache and queue tables are independent. Their existing primary keys and indexes remain unchanged. (basis: the current backend migrations and the engineer’s model approval)

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| None added | Not applicable | None | None | Not applicable | No product API changes in this decision |

The database is accessed only by the Laravel backend. Account and task sync endpoints belong to their separate features. (basis: `docs/scope/backend/scope.md`, `docs/scope/_root/scope.md`)

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Hosted runtime database connection | PostgreSQL driver and pooled connection URL | Hosted environment sets `DB_CONNECTION=pgsql` and injects `DB_URL` from Neon as a secret; URL includes `sslmode=require` |
| Manual schema migration | Direct PostgreSQL connection URL | Hosted environment injects `DB_MIGRATION_URL` from Neon as a secret; `pgsql_migrations` uses it when Artisan runs migrations |
| Local development and tests | SQLite database connection | Existing local `DB_CONNECTION=sqlite` and the SQLite configuration in `backend/phpunit.xml` |
| Database region | One European region | Neon project provisioning selects an available European region; co locate the API host there when selected |

**Key invariants**:

- Hosted Laravel uses PostgreSQL. Local development and PHPUnit continue to use SQLite.
- Web requests use Neon’s pooled runtime URL. Schema migrations and database exports use a direct URL.
- No Neon specific SQL or database feature is required; the schema stays standard PostgreSQL.
- The runtime role has table read, insert, update, and delete access plus sequence access on current tables and future objects created by the migration role through default privileges. It has no schema change privileges. The migration role is used only for schema changes.
- After valuable data exists, test each later migration on a temporary Neon branch based on the current state before applying it to the prototype branch. Export an independent copy before destructive changes.
- No client receives database credentials. No task or settings data is moved into this database by this feature.
- Do not add a custom retention schedule now. Keep the existing Laravel session, cache, and queue behavior and review storage before public launch.
- Do not automatically retry database writes, fall back to SQLite, or move to a paid plan without a human decision.
- Use the Neon dashboard to review database health and free tier usage, and Laravel logs for application failures. Do not add an external monitoring service for the prototype.

**Security model**:

Only the Laravel backend may connect to Neon. Store the pooled runtime URL and direct migration URL in the eventual hosting platform’s secret store, never in source control, `.env.example`, web code, or mobile code. Require TLS on both URLs. The runtime role has no schema modification permission; grant it access to future tables and sequences through default privileges for objects created by the migration role. The separate migration role is used for deliberate Artisan migration commands. No special data residency or regulated data requirements were identified. IP allow listing depends on the API host and is deferred until that host is selected. (basis: the engineer’s answers, Laravel configuration and security guidance, PostgreSQL least privilege practice)

**Configuration required**:

- `DB_CONNECTION`: `pgsql` in the hosted environment; retain `sqlite` locally and in PHPUnit.
- `DB_URL`: Neon pooled URL for web requests, supplied as a secret and containing `sslmode=require`.
- `DB_MIGRATION_URL`: Neon direct URL for schema migrations, supplied as a separate secret and containing `sslmode=require`.
- `pgsql_migrations`: new Laravel connection in `backend/config/database.php` that reads `DB_MIGRATION_URL`; invoke `php artisan migrate --database=pgsql_migrations --force` for a deliberate hosted migration.
- `pdo_pgsql`: PHP extension enabled in the hosted PHP runtime.

**Critical test scenarios**:

- Happy path: apply all existing migrations to a fresh Neon database with the direct migration connection, then verify the pooled runtime role can connect and use the starter tables. This verifies **AC-1**, **AC-2**, and **AC-4**.
- Failure case: an unavailable or invalid Neon connection fails the operation, emits a Laravel log without secrets, and does not fall back to SQLite or retry a write. This verifies **AC-6**.
- Auth and permission: the runtime role can use current tables and a test table created by the migration role, but cannot create or alter schema; the migration role can apply migrations; no client configuration contains either URL. This verifies **AC-5**.

## Build plan

The project uses the Skateboard approach. Build the smallest complete hosted PostgreSQL path first, then preserve the existing local and test workflow. The initial migration check is part of the end to end slice, not a separate CI project. (basis: `docs/scope/_root/scope.md`)

1. Provision one Neon Free project branch in a European region, choose the current stable PostgreSQL version offered by Neon, create separate runtime and migration roles, grant default table and sequence privileges to the runtime role for objects created by the migration role, and store their pooled and direct URLs as backend secrets, satisfies **AC-1**, **AC-5**.
2. Add the hosted PostgreSQL and named migration connections in `backend/config/database.php`; document `DB_URL` and `DB_MIGRATION_URL` without credentials in `backend/.env.example`; retain SQLite defaults for local development and PHPUnit; ensure the hosted PHP runtime has `pdo_pgsql`, satisfies **AC-2**, **AC-3**, **AC-5**.
3. Use the direct migration connection to apply the existing schema to Neon, verify runtime access to current and future tables, verify the migration role’s schema access, and run the existing SQLite test suite. Adjust only PostgreSQL compatibility issues without changing the approved fields or relationships; confirm failures stop safely and do not expose credentials, satisfies **AC-4**, **AC-5**, **AC-6**.

## Consequences

**Positive**:

- The backend can validate its existing Laravel schema on standard PostgreSQL before account and task sync are designed.
- The initial database has no monthly cost and routine server operations are handled by the provider.
- SQLite remains available for fast local development and tests.

**Negative / tradeoffs**:

- The free plan has 1 GB of storage and 100 compute hours per project each month, may suspend after five idle minutes, and provides no uptime SLA. Exceeding plan limits can make the database unavailable until a human reviews the plan.
- The six hour restore history and one manual snapshot do not replace an independent backup. Data must not rely on Neon as its only copy until a separate restore process is tested.
- A European region is a compromise for Jamaica and Nigeria, not an African region. The API host is not selected, so cross region latency remains possible until it is co located.
- Separate runtime and migration credentials plus pooled and direct URLs add configuration work.

**Neutral**:

- The current app’s task and timer data remains outside this backend. This database decision does not migrate or back up local app data.
- The database uses Laravel’s existing session, cache, and queue tables, with no new product schema or API endpoints.

## Follow-up

- [ ] Before account or task sync makes Neon the only copy of valuable data, define an independent export schedule, retention, protected storage, and restore procedure, then test a restore. Test later migrations on a temporary branch based on the current data before applying them to the prototype branch, and export an independent copy before destructive changes.
- [ ] Reassess cost, recovery, availability, region, and connection limits before public launch or when approaching Neon Free limits. Do not enable automatic paid upgrades.
- [ ] When the Laravel API host is selected, co locate it with Neon in Europe where possible and decide whether its network supports a Neon IP allow list.
- [ ] The later account authentication design must store a one way password hash in `users.password`, never a plain text password.
- [ ] Configure the Neon MCP in agent settings with a restricted project scope and read only access where available. It was selected but is not connected in this session.
- [ ] Record the installed `neon-postgres`, `postgres-best-practices`, and `laravel-best-practices` skills in the backend agent context through the project’s context maintenance workflow; they are not yet listed in `AGENTS.md`.

## References

**Project sources**:

- `AGENTS.md`, `docs/scope/_root/scope.md`, `docs/scope/backend/scope.md`, `backend/config/database.php`, `backend/.env.example`, `backend/phpunit.xml`, and the current backend migrations.
- Installed `neon-postgres`, `postgres-best-practices`, and `laravel-best-practices` skills.

**Practices & standards**:

- PostgreSQL portability, least privilege database roles, immutable deployed migrations, and independent backup restore testing.

**Links**:

- Neon plans and limits: https://neon.com/docs/introduction/plans.md
- Neon scale to zero: https://neon.com/docs/introduction/scale-to-zero.md
- Neon point in time restore: https://neon.com/docs/introduction/branch-restore.md
- Neon pooled and direct connections: https://neon.com/docs/connect/connection-pooling.md