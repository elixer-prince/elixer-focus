# Backend

## Overview

The Laravel application in this workspace provides the PHP API for the web and mobile clients. It runs Laravel 13 on PHP 8.3 or later, with a public `/api/health` endpoint, an exact origin CORS allowlist, and Sanctum bearer authentication. The Auth API implements registration, email verification, login, current user, logout, and password recovery. Auth routes fail closed while `AUTH_API_ENABLED` is false by default; hosted auth and applying the Sanctum token migration to persistent databases remain gated on a verified backup and restore path.

## Key files

| File                                                     | Owns                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| `composer.json`                                          | PHP and Laravel requirements, setup, development, and test scripts |
| `bootstrap/app.php`                                      | Route, middleware, exception, and health route registration        |
| `routes/web.php`                                         | Current web routes and the root JSON response                      |
| `routes/api.php`                                         | Public health endpoint and gated Auth API routes                   |
| `app/Http/Controllers/Api/AuthController.php`            | Registration, login, password recovery, current user, and logout   |
| `app/Http/Controllers/Api/AccountDeletionController.php` | Authenticated account deletion requests                            |
| `app/Services/AccountDeletionService.php`                | Pending state and durable deletion intent                          |
| `app/Services/AccountDeletionIntentStore.php`            | Private R2 deletion intent persistence                             |
| `app/Services/AccountDeletionJobDispatcher.php`          | Delayed account finalization dispatch                              |
| `app/Services/AccountDeletionReconciler.php`             | Reconcile durable intents and recover queued finalization          |
| `app/Services/AccountDeletionFinalizer.php`              | Delayed media purge and account hard deletion                      |
| `app/Services/AccountDeletionRestoreService.php`         | Suppression of deleted accounts during database restore            |
| `app/Services/AccountDeletionRetentionService.php`       | Safe retention pruning for deletion intents                        |
| `app/Http/Middleware/EnsureAccountNotPending.php`        | Reject authenticated API access while deletion is pending          |
| `app/Jobs/AccountDeletion/FinalizeAccountDeletion.php`   | Delayed account deletion finalization job                          |
| `app/Console/Commands/ReconcileAccountDeletions.php`     | Recover deletion intents that were not queued                      |
| `app/Http/Controllers/Api/SystemTickController.php`      | Protected queue and scheduler trigger                              |
| `app/Console/Commands/BackupDatabase.php`                | Scheduled and manual encrypted PostgreSQL backups                  |
| `app/Console/Commands/RestoreDatabaseBackup.php`         | Operator restore with archive and target validation                |
| `app/Services/DatabaseBackup/`                           | PostgreSQL export, Sodium framing, and R2 object storage           |
| `app/Http/Controllers/Api/VerifyEmailController.php`     | Signed email verification and fixed web redirects                  |
| `app/Http/Controllers/Api/SyncController.php`            | `POST /api/sync` entry point, rate limit, chunk reassembly         |
| `app/Services/SyncService.php`                           | Feature keyed merge engine, last write wins, versioned pull        |
| `app/Http/Middleware/EnsureAuthApiEnabled.php`           | Fail closed Auth API switch                                        |
| `app/Services/AuthEmailService.php`                      | Queued verification and password recovery email                    |
| `app/Services/AuthAuditLogger.php`                       | Structured account lifecycle audit events                          |
| `routes/console.php`                                     | Daily backup and auth cleanup/retention schedules                  |
| `app/Http/Controllers/ApiResponse.php`                   | Helpers for the shared API response envelope                       |
| `config/database.php`                                    | SQLite and PostgreSQL runtime and migration connections            |
| `config/filesystems.php`                                 | Private backup and background R2 disks                             |
| `config/backup.php`                                      | Backup source, storage, encryption, retry, and retention settings  |
| `phpunit.xml`                                            | PHPUnit suites and in memory SQLite test configuration             |
| `tests/Feature/DatabaseConfigurationTest.php`            | Database connection defaults and TLS requirements                  |

## Conventions

- Follow Laravel conventions and the four space indentation in `.editorconfig`. Laravel Pint is available for PHP formatting.
- Keep API responses aligned with the [API response envelope spec](../docs/specs/_root/0001-api-response-envelope.md) and the helpers in `ApiResponse`.
- Keep SQLite as the local and test database. PHPUnit uses in memory SQLite and feature tests use `Tests\TestCase`.
- Hosted PostgreSQL runtime traffic uses the pooled `DB_URL`; migrations use the separate direct `DB_MIGRATION_URL`. Both connections require `sslmode=require`. Keep these values private to the backend.
- Keep `POST /api/system/tick` limited to its configured bearer secret, a shared database cache lock, a bounded database queue drain, and Laravel's fixed `schedule:run`; never accept caller supplied commands.
- Keep version 1 archive framing and manifest fields aligned with the [backup and recovery spec](../docs/specs/_root/0004-account-data-backup-recovery/index.md); do not change either without a format decision.
- Restore only into a new empty direct PostgreSQL target, and require checksum, key version, migration, and smoke checks before any cutover. Follow the [backup and recovery runbook](../docs/runbooks/account-data-backup-recovery.md).
- Account deletion records an intent and marks access pending before dispatch. Finalization waits ten minutes, purges account media, then hard deletes; restore applies pending migrations and deletion suppression before final verification. Prune completed intents only when verified backup history makes older restores unsafe.
- Keep the API routes, `CORS_ALLOWED_ORIGINS` allowlist, and Sanctum bearer authentication aligned with the [API foundation spec](../docs/specs/backend/0001-laravel-api-foundation/index.md) and [Auth API spec](../docs/specs/backend/0002-auth-api/index.md). Browser cookie authentication is deferred until a shared domain or verified same origin proxy is available.
- Render signed action URLs literally in plain text email templates so Blade does not escape query separators; keep HTML email output escaped.
- Generate email verification links as absolute signed routes under `APP_URL`, validate their absolute signatures, and redirect only to the configured `WEB_APP_URL`.

## Gotchas

- The Composer `setup` script runs `php artisan migrate --force`. Confirm the selected database before running it, especially while the Sanctum token table migration is meant to remain unapplied to persistent databases.
- The public `/api/health` route does not require the database. Confirm `CORS_ALLOWED_ORIGINS` includes the exact hosted frontend origin before deployment; wildcard origins and credentialed cookies are disabled.
- Production runs on Render Free from `backend/Dockerfile` (Apache on `$PORT`). There is no worker or scheduler service: cron-job.org calls `POST /api/system/tick` every minute, which drains the database queue and runs `schedule:run` under a shared cache lock. The Auth API is gated by `AUTH_API_ENABLED`; its routes return `503` until enabled.
- `backup:database` uses the dedicated direct `DB_BACKUP_URL`; restore credentials and `DB_RESTORE_URL` are temporary operator inputs, not persistent scheduled service variables.
- Render deploys do not run migrations; the Dockerfile only installs dependencies. After merging a migration, check `php artisan migrate:status --database=pgsql_migrations` and apply pending ones with `php artisan migrate --database=pgsql_migrations --force` using `DB_MIGRATION_URL` (the Neon direct URL) before the feature goes live, or requests fail on missing relations.
- Whenever a code change requires a hosted database migration, explicitly remind the user to apply it in the final report; never assume a deploy ran it.
- There is no Render shell access on the Free plan, so hosted migrations cannot run on Render while on it. Run them locally with the URL passed inline on the command, not stored in `.env`: `DB_MIGRATION_URL="postgresql://..." php artisan migrate --database=pgsql_migrations --force`. Keeping `DB_URL`/`DB_MIGRATION_URL` out of `.env` matters because setting `DB_URL` locally reroutes every default connection (including `sqlite`) to production Postgres.
- On PostgreSQL, `insertGetId` compiles to `returning "id"`; tables whose key column is not `id` (for example `sync_versions.version`) must pass the column name as the second argument. SQLite tests cannot catch this grammar difference; `tests/Feature/SyncPostgresIntegrationTest.php` covers the sync path when `SYNC_PGSQL_TEST_URL` points at a disposable database.
- `SyncController` decodes the sync payload from the raw request body (`$request->getContent()`), not the input bag: the global `ConvertEmptyStringsToNull` middleware rewrites `""` to `null`, which violates NOT NULL columns such as `journal_entries.content`. Service-level `SyncService` tests bypass middleware, so only HTTP feature tests (for example `SyncApiTest`) cover this path.
- Incremental sync pull is a server stamped change feed: `SyncService` sets `synced_at` on every upsert and `pull()` filters `synced_at > versionTimestamp`. `updated_at`/`deleted_at` stay client owned for last write wins; never filter pull on them, or rows written after a client's cursor with an older client timestamp (late offline flushes, first sign in migration) become invisible to every other device.
- Active countdown state uses the user owned `active_timers` singleton under the `activeTimer` wire key. Keep it separate from timer settings and history; its field map and state constraints are defined in spec 0006.
- `theme_settings` is a per user singleton. Requests carrying `initialSync` return an existing row regardless of the pull cursor and insert the local theme only when no row exists; the `user_id` primary key handles concurrent initialization and account deletion cascades.
- `composer test` clears Laravel's configuration before running the PHPUnit suite.

## Agent skills

- [laravel-best-practices](../.agents/skills/laravel-best-practices/): `laravel/boost`, Laravel configuration, migrations, security, and backend practices
- [cloudflare-r2](../.agents/skills/cloudflare-r2/): `bagelhole/devops-security-agent-skills`, Cloudflare R2 buckets, access controls, and lifecycle practices
- [laravel-sanctum-api-auth](../.agents/skills/laravel-sanctum-api-auth/): `neuraliq/laravel-sanctum-api-auth`, Sanctum bearer tokens and authentication patterns
- [resend](../.agents/skills/resend/): `resend/resend-skills`, Resend email delivery, templates, idempotency, and provider operations
- [email-best-practices](../.agents/skills/email-best-practices/): `resend/resend-skills`, transactional email security, deliverability, retries, and accessibility

MCP servers: `Resend MCP` (recommended)
MCP servers: `Render MCP` (recommended)
MCP servers: `Cloudflare Docs MCP` (recommended)

## Related specs

- [Backend scope](../docs/scope/backend/scope.md)
- [API foundation](../docs/specs/backend/0001-laravel-api-foundation/index.md)
- [Auth API](../docs/specs/backend/0002-auth-api/index.md)
- [Production database](../docs/specs/_root/0003-production-database/index.md)
- [Account data backup and recovery](../docs/specs/_root/0004-account-data-backup-recovery/index.md)
- [Account deletion](../docs/specs/backend/0003-account-deletion/index.md)
- [Account data sync](../docs/specs/_root/0006-account-data-sync/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
