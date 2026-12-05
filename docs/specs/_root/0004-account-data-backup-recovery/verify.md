# Verify: Account data backup and recovery · spec 0004

_Steps derived from the feature acceptance criteria. Run against disposable data and a fresh restore target, never against a destructive production restore target._

## Preconditions

- [ ] `AUTH_API_ENABLED` is false and persistent auth migrations have not been applied before the first restore gate → **AC-9**
- [ ] The chosen backend host has private `DB_BACKUP_URL`, R2 writer credentials, encryption key and key identifier; GitHub Actions has only the tick URL and tick secret → **AC-1**, **AC-4**, **AC-7**
- [ ] The R2 bucket is private, Standard storage, and in the EU jurisdiction. Confirm the selected host and workflow URL before the scheduled workflow is enabled → **AC-3**, **AC-7**

## Commands and backup checks

- [ ] Run `php artisan backup:database` against a disposable PostgreSQL database → a custom format archive is created, structurally checked, encrypted, uploaded, and represented by one complete manifest → **AC-1**, **AC-2**, **AC-3**, **AC-5**
- [ ] Read the manifest and verify the UUID, UTC completion time, environment, latest migration, object key, ciphertext checksum, size, format version, algorithm, key identifier, and 64 KiB stream framing → **AC-3**
- [ ] Confirm R2 reports the same object size as the local ciphertext before the manifest is written → **AC-3**, **AC-6**
- [ ] Verify `pg_dump` uses the direct TLS backup URL and the backup role cannot insert, update, delete, or change schema → **AC-1**
- [ ] Invoke a manual and scheduled backup concurrently → one holds the shared backup lock, the other reports an overlap without creating a duplicate or pruning the verified archive → **AC-5**, **AC-6**
- [ ] Simulate a database error, encryption error, interrupted upload, checksum mismatch, object size mismatch, manifest write failure, and 90 second deadline → nonzero result, sanitized logs, no false manifest, and the prior last verified backup remains → **AC-5**, **AC-6**, **AC-10**
- [ ] Simulate an uploaded object without a manifest → it is not restored or pruned before 24 hours; after that grace period it can be removed while the last verified pair remains → **AC-6**
- [ ] Simulate an expired archive with a newer successful export, then a failure that leaves only an old verified export → ordinary objects expire after seven days, but the last verified pair remains until replaced → **AC-6**
- [ ] Send a test request to the protected system tick while its lock is held → the caller retries every 15 seconds for up to 135 seconds and fails visibly if it cannot trigger a run, rather than counting a skipped tick as a backup → **AC-4**, **AC-5**, **AC-10**

## Restore drill

- [ ] Select the latest verified manifest and use its object key, digest, encryption algorithm, and key identifier → **AC-8**
- [ ] Download with the separate read only R2 credential, verify the SHA 256 digest before decryption, decrypt with the matching offline key copy, and inspect with `pg_restore --list` → **AC-7**, **AC-8**
- [ ] Restore into a newly created empty PostgreSQL target through a direct connection; do not overwrite the source → **AC-8**
- [ ] Compare the restored latest migration with the manifest, confirm Laravel can connect, and run the backend database smoke check → **AC-8**
- [ ] Record the backup identifier, start time, end time, outcome, and sanitized error category. The drill must finish within four hours → **AC-9**, **AC-10**
- [ ] Complete the first successful drill before applying persistent auth migrations or enabling hosted authentication; repeat monthly afterward → **AC-9**
- [ ] Update runtime, migration, and backup connection secrets only after the fresh target passes all checks. Keep the source database untouched until cutover is verified → **AC-8**, **AC-9**

## Cost and operations

- [ ] Confirm R2 Standard storage and the GitHub Actions workflow remain within included allowances, with no automatic paid upgrade → **AC-11**
- [ ] Measure Neon public transfer and total dump, encryption, and upload duration before account sync. Hold sync if daily exports approach 5 GB per month or exceed the 90 second backup deadline → **AC-11**
- [ ] Confirm missed or delayed GitHub schedules are treated as best effort, not as a guaranteed 24 hour recovery point → **AC-4**, **AC-11**

## Manual workflow dispatch

- [ ] Dispatch the backup workflow before 03:17 UTC with no verified manifest for the current UTC day → it fails and reports that the backup is not due and no verified backup exists → **AC-4**, **AC-5**, **AC-10**
- [ ] Dispatch the backup workflow when a verified manifest exists for the current UTC day → it succeeds only when the system tick response sets `backup_verified` to `true` and `backup_day` matches today's UTC date → **AC-4**, **AC-5**, **AC-10**
- [ ] Return a completed system tick response without verification proof or with a different `backup_day` → the workflow fails → **AC-5**, **AC-10**