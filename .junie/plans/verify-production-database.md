---
sessionId: session-261128-150856-13nk
---

# Requirements

### Goal

Give you a safe, ordered way to finish the open production database checks in `docs/specs/_root/0003-production-database/verify.md`.

### Scope

1. Do not repeat the region, local SQLite, migration, starter schema, or full backend test checks already reported as passing.
2. Use a temporary Neon branch for database permission and failed migration checks. Keep `main` untouched.
3. Do not share either database URL or any password.
4. Leave the hosted `DB_URL` check pending until you choose a host for the Laravel API.

# Verification Guide

### Existing setup

`backend/config/database.php` reads pooled runtime traffic from `DB_URL` and migrations from `DB_MIGRATION_URL`; both PostgreSQL connections require TLS. `backend/phpunit.xml` sets PHPUnit to in memory SQLite. The production database spec has no product write endpoint yet.

### AC 5: Role permissions

1. Create or select a temporary Neon branch. Confirm the branch, database, and active role with `SELECT current_database(), current_user;` before making changes.
2. Switch to `focus_migrator` only if Neon permits it, then confirm `SELECT current_user;` returns `focus_migrator`. If it does not, stop rather than running the table creation as the owner.
3. As `focus_migrator`, create a disposable `permission_probe` table. This checks default privileges on a table created by the migration role.
4. Switch to the actual `focus_runtime` role and confirm `SELECT current_user;` reports that role. Check that it can read and write the probe table, but cannot create or alter a table. A query run as `neondb_owner` is not proof of runtime access.
5. As `focus_migrator`, drop only `permission_probe`. Confirm both roles can still be used for their intended purpose and keep their credentials out of source control and browser or mobile settings.

### AC 6: Connection and migration failures

1. From `backend/`, clear local cached configuration, then run `php artisan db:show` with a fake `DB_CONNECTION=pgsql` and a deliberately unreachable test `DB_URL`. Expect a connection error, not SQLite output. Use fake values only, never the Neon URL.
2. For the migration failure check, use a temporary Neon branch and a disposable test migration that creates a probe object, then deliberately throws an error. Expect the command to fail, the migration not to be recorded as run, existing starter tables to remain, and the probe object to be absent if PostgreSQL rolls back the migration transaction.
3. Remove the disposable migration and branch after recording the result. Do not run `migrate:rollback` against existing migrations.
4. Check Laravel logs for the failure and confirm they contain no real credentials. Keep the Neon plan on Free; if a quota or billing prompt appears, stop rather than upgrading.
5. Record that automatic write retry is not directly testable yet because this backend has no product write endpoint. Revisit that criterion when one exists.

### AC 2: Hosted connection values

When you select the Laravel API host, confirm its private `DB_URL` uses the pooled Neon host, includes `sslmode=require`, and is not exposed to browser or mobile code. Confirm its private `DB_MIGRATION_URL` uses the direct host without `-pooler` and also includes `sslmode=require`. Until the host is selected, leave the hosted runtime check open.

# Delivery Steps

### ✓ Step 1: Confirm connection setup and test context

The remaining checks are separated into what can be verified now and what must wait for hosting or a product write endpoint.

1. Use `backend/config/database.php` and `docs/specs/_root/0003-production-database/verify.md` to confirm which checks remain open.
2. Do not repeat the passing local test suite or starter schema inspection.
3. Keep private connection strings out of messages, screenshots, and source control.

### ✓ Step 2: Verify role permissions on a temporary branch

A temporary Neon branch confirms that the migration role creates schema and the runtime role can use, but not change, it.

1. Confirm the selected Neon branch and database before running SQL.
2. Verify the active SQL role is `focus_migrator` before creating a disposable probe table.
3. Verify runtime access as `focus_runtime`, including expected data access and denied schema creation.
4. Remove only the probe table, and stop if Neon cannot switch the session to the intended role.

### ✓ Step 3: Exercise safe failure behavior and record limits

A fake local connection and a disposable migration failure show how Laravel fails without touching the main Neon branch.

1. Run the invalid connection check locally with fake credentials and expect an explicit PostgreSQL connection error rather than SQLite output.
2. Run a deliberately failing migration only on a temporary Neon branch, then confirm existing tables remain and the migration is not marked complete.
3. Remove the temporary migration and branch, check logs for credential exposure, and note that write retry awaits a product write endpoint.
4. Leave hosted `DB_URL` verification open until the Laravel API host is chosen.
