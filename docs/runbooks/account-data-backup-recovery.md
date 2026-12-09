# Account data backup and recovery

This runbook covers the first backup setup, manual checks, and operator restore drills for the hosted Laravel database. Keep `AUTH_API_ENABLED=false` and do not apply the persistent authentication API migrations or enable account sync until the first restore succeeds.

## Provision the backup role

1. In Neon SQL Editor, connected as `neondb_owner`, create `focus_backup` through SQL with `NOLOGIN`. Do not use the dashboard's Add role action because dashboard-created roles may inherit `neon_superuser` membership.

   ```sql
   CREATE ROLE focus_backup NOLOGIN;
   ```

2. Save a generated password privately. Neon may require an existing password before its dashboard reset action is available. If so, while the role is still `NOLOGIN`, set a disposable placeholder, then immediately reset it in Neon to a generated password. Never enable login with the placeholder.

   ```sql
   ALTER ROLE focus_backup NOLOGIN PASSWORD 'temporary-not-a-secret';
   ```

3. Grant the role connection access to the application database, schema usage, and read access to current application tables and sequences. For the `public` schema, use the following statements after replacing the database and migration role names:

   ```sql
   GRANT CONNECT ON DATABASE "<application_database>" TO focus_backup;
   GRANT USAGE ON SCHEMA public TO focus_backup;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO focus_backup;
   GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO focus_backup;
   ALTER DEFAULT PRIVILEGES FOR ROLE "<migration_role>" IN SCHEMA public
       GRANT SELECT ON TABLES TO focus_backup;
   ALTER DEFAULT PRIVILEGES FOR ROLE "<migration_role>" IN SCHEMA public
       GRANT SELECT ON SEQUENCES TO focus_backup;
   ```

4. Repeat the current grants and default privileges for every application schema. If a new schema is added later, grant schema usage and configure default privileges for the role that creates its tables.
5. Before enabling login, verify that `focus_backup` has no elevated role flags or membership, can connect and read the intended tables and sequences, and cannot create schema objects or write data. Then enable login with `ALTER ROLE focus_backup LOGIN;`.
6. Create `DB_BACKUP_URL` with the direct Neon host, the `focus_backup` login, the application database, and `sslmode=require`. Do not use the pooled `DB_URL` or the privileged migration URL.
7. If row level security is added to any application table, verify with the backup role that the export includes every intended row before relying on that archive.

## Configure the backend and storage

1. Create a Cloudflare R2 bucket in the EU jurisdiction. Keep it private, use Standard storage, and do not configure a lifecycle expiry rule.
2. Create one bucket scoped token for backup reads, writes, listing, and deletion. Create a separate bucket scoped read only token for restore drills. Never put either token in GitHub Actions.
3. Add `DB_BACKUP_URL`, `BACKUP_R2_ENDPOINT`, `BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`, and `BACKUP_R2_SECRET_ACCESS_KEY` to the backend host secret store.
4. Generate a 32 byte Sodium secretstream key, store its base64 value as `BACKUP_ENCRYPTION_KEY`, and set a stable `BACKUP_ENCRYPTION_KEY_ID`. Keep an independent copy of every retained key version in the maintainer password manager. Do not replace or discard an old key while any archive encrypted with it remains.
5. Set the hosted application environment to `production`. The image must contain `pg_dump`, `pg_restore`, and PHP Sodium. The backup command checks that `pg_dump` has the same major version as the source database and fails closed on a mismatch.
6. Confirm the selected host can reach the direct Neon endpoint and the EU R2 endpoint. Do not make a paid plan change automatically.

## Configure the protected daily trigger

1. Add the production API URL ending in `/api/system/tick` as the GitHub Actions variable `SYSTEM_TICK_URL`.
2. Add the existing bearer secret as the GitHub Actions secret `SYSTEM_TICK_SECRET`. Keep the same secret in the backend host. The workflow sends only these two values.
3. Confirm the default branch contains `.github/workflows/database-backup.yaml`. The workflow runs at 03:17 UTC, and Laravel checks again each minute after that time until it sees a verified backup for the UTC day.
4. The workflow retries only an `already_running` response, every 15 seconds for up to 135 seconds. A failed tick, missing current day manifest, or exhausted retry window fails visibly.

## Check backup operation

1. Confirm `php artisan list --raw` includes `backup:database` and `backup:restore`.
2. After all backend secrets are set, run `php artisan backup:database` once from an authorized backend operator shell. The command uses the same lock as scheduled runs, writes the encrypted archive before its manifest, and returns a nonzero result if verification fails.
3. Confirm the backend log contains the backup UUID, duration, encrypted size, outcome, and only a safe error category. Never copy database URLs, keys, archive content, or account values into the drill record.
4. In the private R2 bucket, confirm the archive and its JSON manifest are both present. The manifest is written last. Confirm its key identifier, version, completion time, digest, and size match the object.
5. Do not create a bucket lifecycle rule. The application keeps verified backups for seven days, preserves the newest verified backup, and removes manifestless objects only after 24 hours.

## Perform a restore drill

1. In the private R2 console, select the newest valid manifest for the production environment and confirm its archive object exists. Record only the manifest UUID and safe metadata.
2. Create a new empty PostgreSQL target with a direct TLS connection. Never use the source database, a pooled endpoint, or an existing database with application objects.
3. For this one off operator run, provide `DB_RESTORE_URL`, `BACKUP_R2_RESTORE_ACCESS_KEY_ID`, `BACKUP_R2_RESTORE_SECRET_ACCESS_KEY`, `BACKUP_ENCRYPTION_KEY`, and `BACKUP_ENCRYPTION_KEY_ID` to the backend process. Use the key version named by the manifest. Keep these values out of the scheduled service and logs.
4. Run `php artisan backup:restore <backup_id>`. The command checks the stored ciphertext size and digest, requires a matching key identifier, validates the decrypted custom archive with `pg_restore --list`, verifies the target is empty, restores through a direct connection, compares the latest migration, and checks the Laravel database tables.
5. Treat any nonzero result as a failed drill. Do not switch production connection secrets or enable hosted authentication. Recreate the runtime, migration, and backup database roles from the production database runbook because PostgreSQL archives do not include cluster roles. A restore failure may leave partial objects only in the new target, which must be investigated or discarded by the operator.
6. Record the start and finish time, duration, backup UUID, manifest version, encrypted size, key identifier, migration match, and smoke check result. Do not record credentials, key material, account data, or SQL output.
7. Repeat a complete restore drill monthly. Each drill targets backend readiness within four hours of its recorded start.

### Initial recovery drill record

- Date: `2026-12-01`
- Backup: `f8947f3d-60a3-4804-9be5-711e28912c4d`, manifest version `1`, encrypted size `21691` bytes, key identifier `focus-backup-2026-12-01-v1`.
- Target: `focus_restore_drill_20261201` in Neon project `elixer-focus-db`, branch `main`; the source database was `neondb`.
- Restore: started `2026-12-01T22:12:43Z`, completed `2026-12-01T22:12:56Z`, elapsed `13` seconds.
- Result: `outcome=restored`; schema migration match and database smoke checks passed. No production connection cutover or auth migration was performed.
- Next monthly drill due: `2027-01-01`; use a fresh verified backup and a new empty target.

### Initial cost and schedule check

- Date: `2026-12-01`.
- Neon: Free plan; billing period `2026-12-01` through `2027-01-01`; project usage showed `950.6 kB` network transfer.
- R2: the archive was `21.69 kB` and the manifest was `579 B`, both in Standard storage. The metrics page showed `2.79 kB` average storage over the last 24 hours; this is an average, not the current retained object total.
- Current observed usage is well below the `5 GB` Neon transfer and `10 GB` R2 storage allowances. Recheck actual usage before enabling account sync.
- `SYSTEM_TICK_SECRET` is set in the backend and GitHub Actions, and `SYSTEM_TICK_URL` is set in GitHub Actions. The backend deployment is healthy; the first scheduled workflow run is not yet verified. The next run is scheduled for `2026-12-02T03:17:00Z`.

## Hold the zero cost rollout gate

Before enabling account sync, review actual Neon public transfer and R2 Standard storage use in their provider dashboards. A full export transfers the database each time, so estimate monthly Neon transfer as the current database size multiplied by the number of daily exports, then compare it with actual usage and the 5 GB monthly Free allowance. In Neon, measure the database with `SELECT pg_size_pretty(pg_database_size(current_database()));`. Estimate R2 storage from the retained archive set, including the newest protected copy and any recent orphan, and compare it with the 10 GB month free storage allowance.

Hold account sync for human review if full exports approach the Neon allowance, a backup no longer fits the 90 second command deadline, or the retained R2 set approaches its free storage allowance. Do not automatically upgrade either service. Keep hosted authentication and account sync gated until the first complete restore has passed.

## Recovery gate status

This section records the completed operator evidence for feature 7 (account data backup and recovery). It is refreshed by the maintainer after each restore drill and cost review; it does not replace re-running the drill.

### Proven recovery path
- Initial restore drill: `2026-12-01`, backup `f8947f3d-60a3-4804-9be5-711e28912c4d`, manifest version `1`, encrypted size `21691` bytes, key identifier `focus-backup-2026-12-01-v1`.
- Target: `focus_restore_drill_20261201` in Neon project `elixer-focus-db`, branch `main`; the source database was `neondb`. The restore ran through a direct connection into a new empty PostgreSQL target; the source database was not modified.
- Restore started `2026-12-01T22:12:43Z`, completed `2026-12-01T22:12:56Z`, elapsed `13` seconds.
- Result: `outcome=restored`; schema migration match and Laravel database smoke checks passed. Recovery finished within the four hour recovery target.
- No production connection cutover was performed and hosted authentication remains disabled.

### Auth and sync gates
- The backup gate passed on `2026-12-05` with a verified scheduled backup, and `AUTH_API_ENABLED` was set to `true` for the alpha site test afterwards. The Render Free cutover completed the same day; the GitHub workflow's `SYSTEM_TICK_URL` and `SYSTEM_TICK_SECRET` now target Render.
- Account data sync is not enabled and does not rely on Neon as the only copy of valuable data.
- Keep the sync gate closed until its separate readiness requirements are met.

### Cost review (`2026-12-01`)
- Neon Free plan, billing period `2026-12-01` through `2027-01-01`: `950.6 kB` network transfer.
- R2 Standard: archive `21.69 kB`, manifest `579 B`; `2.79 kB` average storage over the last 24 hours (an average, not the current retained object total).
- Observed usage is well below the `5 GB` Neon transfer and `10 GB` R2 monthly free allowances.
- Decision: `GO` for continuing daily verified backups. Hold account sync for human review if full exports approach the Neon allowance, a backup no longer fits the 90 second command deadline, or retained R2 storage approaches the free allowance. Do not automatically upgrade either service.

### Monthly drill cadence
- Next monthly drill due: `2027-01-01`, using a fresh verified backup and a new empty target.
- Each drill targets backend readiness within four hours of its recorded start.
- Record each drill outcome in this runbook, including recovery time and smoke check result.

### Remaining operator checks
- Scheduled trigger verified `2026-12-05`: a manual `backup:database` run completed (`c49e4214-6174-456b-9bb6-53d629576501`, 32885 bytes) and the GitHub Actions workflow dispatch passed with a verified manifest for UTC day `2026-12-05`. The workflow file reached `main` via PR #66 on `2026-12-05`, so no cron runs occurred on December 2 to 4; the first scheduled run is `2026-12-06T03:17:00Z`. Confirm it produces a verified manifest; a missed or failed run is an unresolved blocker, not a successful backup.
- Incident `2026-12-05`: backups failed with `error_category=database` because post drill migrations created new tables and sequences (for example `auth_audit_events_id_seq`) that `focus_backup` could not read. Fixed by re granting `SELECT` on all tables and sequences and setting `ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner` so future objects are covered automatically.
- Recheck Neon public transfer and R2 retained storage before enabling account sync.
