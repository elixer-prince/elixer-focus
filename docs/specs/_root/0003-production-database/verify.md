# Verify: Production database · spec 0003 · updated 2026-11-28

_Steps derived from spec 0003 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Confirm the Neon Free project uses one European region, and place the API host in that region if one has been selected → the hosted environment uses the selected region → AC-1
- [ ] Confirm the hosted runtime secret `DB_URL` uses Neon’s pooled endpoint and includes `sslmode=require` → Laravel requests use the pooled PostgreSQL connection with TLS → AC-2
- [ ] Confirm `DB_MIGRATION_URL` uses Neon’s direct endpoint and includes `sslmode=require` → schema migration commands use the separate direct PostgreSQL connection with TLS → AC-2
- [x] Confirm `backend/.env.example` contains no real credentials and retains SQLite as its local default, and PHPUnit remains on in memory SQLite → local development and tests use SQLite → AC-3
- [x] On a fresh Neon branch, apply the existing migrations and inspect the schema → the eight starter tables and their current columns, keys, and indexes exist, with no task or account sync tables or endpoints → AC-4
- [x] On a temporary branch, create a test table with the migration role and check the runtime role → it can read and write current and future tables but cannot create or alter schema, while the migration role can apply schema changes; neither credential appears in source control or client code → AC-5
- [ ] On a temporary branch, test an invalid connection and a controlled migration failure → Laravel reports and logs failure without exposing credentials, falling back to SQLite, retrying writes, or destructively rolling back; no paid plan upgrade occurs → AC-6

## Commands

- [x] `php artisan migrate --database=pgsql_migrations --force` on a fresh Neon branch → migrations use the direct connection and create the approved starter schema → AC-2, AC-4
- [x] `php artisan test` → the backend test suite passes with PHPUnit using SQLite → AC-3

## Acceptance-criteria coverage

- AC-1 covered by the Neon project and region check
- AC-2 covered by the pooled runtime and direct migration connection checks
- AC-3 covered by the local configuration and test command
- AC-4 covered by applying and inspecting the starter schema
- AC-5 covered by the role permission and credential checks
- AC-6 covered by the connection and migration failure checks

## Execution notes · 2026-11-28

The local connection failure check was run from `backend/` after clearing Laravel's configuration cache. With `DB_CONNECTION=pgsql` and a deliberately invalid fake URL, `php artisan db:show` raised a PostgreSQL PDO connection error (`SQLSTATE[08006]`) during hostname resolution. It did not return SQLite output.

Laravel logged the fake test host. A local scan found no configured `DB_URL` or `DB_MIGRATION_URL` value or password in the logs. No connection values or passwords are recorded here.

On Neon `test-branch`, the runtime connection reported `focus_runtime` on `neondb`. The existing empty `permission_probe` table was owned by `focus_migrator` and had the expected `id` and `note` columns. Runtime insert, read, update, and delete checks passed, leaving zero rows; schema creation and table alteration attempts failed with PostgreSQL permission error `42501` and left no object changes. The runtime role had usage on the probe sequence. The probe was dropped through the migration connection after verifying its owner and empty state. The migration connection reported `focus_migrator` on `neondb`, and all three existing migrations were `Ran`. `backend/.env` is ignored and not tracked; the user confirmed no database URLs or passwords are in Vercel web or Expo/mobile settings. No credentials or connection strings are recorded here. The local `DB_URL` was direct rather than pooled; it and the direct migration URL resolved to the same endpoint and both specified `sslmode=require`. Hosted URL verification remains pending until the Laravel API host is selected. Automatic write retry is not directly testable until a product write endpoint exists.

The first backend test output showed `ExampleTest` failing, but the failure did not reproduce. A subsequent `./.tools/bin/php artisan test` run passed: 4 tests and 8 assertions.

On Neon `test-branch`, the disposable migration `2026_11_29_005244_create_production_database_failure_probe` failed with its intentional `RuntimeException`. A follow-up query found no probe table, no migration record, and the existing `users`, `cache`, and `jobs` tables still present. Laravel logged the expected failure; a safe scan found no PostgreSQL URL or database credential assignment in the log. No quota or billing prompt appeared, and no plan change was made. The user confirmed `test-branch` was deleted with `main` left untouched. Automatic write retry remains untested because there is no product write endpoint.

The Neon SQL checks were run directly through Laravel from the `backend/` workspace, using the private connection values already configured in `backend/.env`. The runtime and migration connections returned `focus_runtime` and `focus_migrator` on `neondb`; no Neon CLI or MCP connection was needed for those checks. The user had confirmed the configured endpoint was for temporary branch `test-branch`. Earlier reports that direct database checks were blocked because no Neon CLI or MCP was connected were incomplete. The available evidence does not establish that the earlier blocker was caused by a wrong workspace or branch.