# Rationale: Production database

## Context

> ⚠️ Premise note: The scope calls this the production database, but the target is an early closed prototype, not a public launch. A free database tier with no uptime guarantee and only six hours of restore history would be a poor permanent home for irreplaceable synced data. This decision covers the prototype only and requires a separate backup and restore plan before future account sync relies on the database as the only copy.

The Laravel 12 backend is still a framework skeleton. Its migrations create user, password reset, session, cache, and queue support tables. Local development and PHPUnit use SQLite, and there are no product API routes or task and settings tables yet. Account access and task sync are separate planned features. (basis: `docs/scope/backend/scope.md`, `docs/scope/_root/scope.md`, `backend/.env.example`, `backend/database/migrations/`, `backend/phpunit.xml`)

The first hosted environment must fit a zero dollar budget and a small closed prototype. Early users are in Jamaica and Nigeria, there is no special data residency rule, and the API hosting platform is not selected. The owner also relies on the app daily, so the distinction between current local data and future hosted data matters. The current backend database does not contain the app’s task or timer data. (basis: the engineer’s answers in the design conversation and `docs/scope/_root/scope.md`)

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

## Rationale

The backend already uses Laravel’s database configuration and migrations, and the future data is relational. A managed PostgreSQL service fits that direction without adding another application backend. Neon Free meets the current zero dollar constraint, while the selected European region is a practical single region compromise for the early users in Jamaica and Nigeria. (basis: `backend/config/database.php`, the existing migrations, the engineer’s region and budget answers)

The pooled runtime connection follows Neon’s guidance for web traffic, while the direct migration connection avoids running schema changes through the pooler. Separate database roles limit the runtime credential to ordinary data access. These choices keep PostgreSQL portable and avoid Neon specific query features. (basis: the installed `neon-postgres` and `postgres-best-practices` skills, least privilege practice)

Neon Free is not suitable as a permanent reliability decision. Its idle suspension, quota limits, lack of an uptime SLA, and short restore window are acceptable only while the backend contains starter records and the prototype can tolerate interruption. Before account sync stores valuable app data in the database, an independent export and tested restore process must be designed. (basis: the engineer’s recovery and sync answers, Neon plan and restore documentation)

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