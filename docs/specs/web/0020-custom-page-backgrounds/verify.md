# Verify: Custom page backgrounds · spec 0020 · updated 2026-12-21

_Steps derived from spec 0020 acceptance criteria and value sources. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Open Theme settings as a guest. Confirm the sign in prompt appears, existing color themes remain selectable, and upload actions are unavailable. → AC-1
- [ ] Open Theme settings as a signed in user before initial sync finishes. Confirm the collection is loading and background actions stay disabled; retry after a sync error. → AC-9
- [ ] Upload a valid JPEG, PNG, or WebP under 10 MiB and 40 megapixels. Confirm it appears only after server verification, with a default title that omits its extension. → AC-2, AC-3
- [ ] Try an unsupported type, an image over 10 MiB, an image over 40 megapixels, a video over 50 MiB, and a video over 60 seconds. Confirm each failure names the reason and requires a corrected or replacement file. → AC-2, AC-4
- [ ] Rename an asset to 100 characters and use a duplicate title. Confirm both are accepted; confirm a title longer than 100 characters is rejected. → AC-3
- [ ] Start an upload and navigate to another route. Confirm the shell progress remains visible. Simulate a network interruption, expired URL, and transient R2 error; confirm retry keeps the file and title and obtains a fresh URL. → AC-4
- [ ] Sign out during an upload and reload during another. Confirm the in memory file is discarded in both cases and no file bytes or signed URLs appear in persistent browser storage. → AC-4, AC-9, AC-10
- [ ] Preview an asset across app routes. Confirm it does not change the saved choice until Apply, and Cancel or leaving Theme settings restores the prior choice. → AC-5
- [ ] Apply an asset, then clear the choice with the built in theme action. Confirm the active asset ID syncs account wide and null restores the built in theme. → AC-5, AC-9
- [ ] Navigate through Default, Settings, Auth, Error, and any registered Onboarding routes. Confirm the active asset appears after account state and media load, with the 500 millisecond transition and centered cover crop. → AC-6
- [ ] Let an active read URL approach expiry and confirm a fresh URL is requested. Simulate renewal failure and a missing object; confirm the built in theme appears and the asset error is visible without removing the saved asset. → AC-6, AC-7
- [ ] Measure normal text, large text, and key UI boundaries over light and dark backgrounds. Confirm contrast is at least 4.5:1 for normal text and 3:1 for large text and boundaries. → AC-7
- [ ] Preview a supported video. Confirm it plays muted and loops, pauses when the document is hidden, and shows a still frame without animation under reduced motion. Simulate an unsupported codec and confirm the account selection stays unchanged. → AC-8
- [ ] Use two signed in browsers. Set one browser's global sync cursor ahead before its first background sync; confirm it still receives the full collection and active setting. Change a title and selection offline, reconnect, and confirm sync applies them. → AC-9
- [ ] Use two accounts. Confirm the second account cannot upload to, read, complete, rename, select, or remove the first account's asset. Confirm guest sessions receive no private URL. → AC-10
- [ ] Remove an asset with the confirmation dialog while online. Simulate R2 deletion failure and confirm the asset and active choice remain; retry successfully and confirm a stale sync update cannot restore the tombstone. → AC-10
- [ ] In a disposable environment, create an incomplete upload and an unreferenced final object older than 24 hours, plus recent and referenced objects. Run the hourly cleanup command and confirm only eligible objects are removed, the next page resumes from its saved cursor, and each run is bounded. → AC-11
- [ ] Run the account purge job with R2 success and failure. Confirm local metadata is removed only after R2 confirms deletion, the job retries with the specified backoff, and failed cleanup remains available for operator retry. Confirm `AccountDeletionFinalizationTest.php` verifies the finalizer purges account media before hard deletion. → AC-11
- [ ] Configure R2 CORS with only the exact hosted origin from `CORS_ALLOWED_ORIGINS` and `http://localhost:5173`, the required methods, and `Content-Type` and `Range` headers. Confirm wildcard and public bucket access are disabled. → AC-10, AC-11

## Commands

- [ ] `cd web && npm run build` → TypeScript and the production web build pass. → AC-1, AC-6
- [ ] `cd web && npm run test -- --run --coverage.enabled=false --maxWorkers=1 src/features/backgrounds/__tests__ src/features/sync/__tests__/sync-api.test.ts src/features/sync/__tests__/sync-contract.test.ts src/features/sync/__tests__/sync-registry.test.ts src/features/sync/__tests__/sync-coordinator.test.ts` → background and sync regression tests pass. → AC-2, AC-3, AC-4, AC-5, AC-6, AC-8, AC-9, AC-10
- [ ] `cd web && npm run test -- --run --coverage.enabled=false --maxWorkers=1 src/features/sync/__tests__/sync-integration.test.ts` → account sync regression tests pass. → AC-9
- [ ] `cd web && npm run test -- --run --coverage.enabled=false --maxWorkers=1 src/features/settings/theme/__tests__/components/ThemeSettings.test.tsx` → Theme settings tests pass. → AC-1
- [ ] `cd backend && composer test` → backend tests pass; PostgreSQL integration tests run when a disposable database is configured. → AC-2, AC-3, AC-9, AC-10, AC-11
- [ ] `cd backend && ./vendor/bin/pint --test app/Http/Controllers/Api/BackgroundAssetController.php app/Http/Controllers/Api/SyncController.php app/Services/Backgrounds/BackgroundAssetException.php app/Services/Backgrounds/BackgroundAssetService.php app/Services/Backgrounds/BackgroundObjectStore.php app/Services/Backgrounds/BackgroundStorageException.php app/Services/SyncService.php app/Console/Commands/CleanupBackgroundObjects.php app/Jobs/Backgrounds/PurgeBackgroundAccountMedia.php database/migrations/2026_12_14_000000_create_background_assets_and_settings_tables.php routes/api.php routes/console.php tests/Feature/BackgroundAssetCleanupTest.php tests/Feature/BackgroundAssetsApiTest.php tests/Feature/BackgroundSyncTest.php tests/Feature/SyncContractTest.php` → changed PHP files pass Laravel Pint. → AC-2, AC-3, AC-10, AC-11
- [ ] After setting a disposable direct `DB_MIGRATION_URL` and clearing the hosted Auth API gate, run `php artisan migrate --database=pgsql_migrations --force` and verify both background tables, owner indexes, and foreign keys in PostgreSQL. → AC-1, AC-10

## Acceptance-criteria coverage

- AC-1: guest and signed in Theme settings states; color themes remain independent.
- AC-2: image and video types, size limits, image dimensions, browser duration, and server verification.
- AC-3: title source and limit, duplicate titles, ten asset cap, and completion recheck.
- AC-4: transfer progress, route persistence, retry, validation failure, sign out, reload, and staging cleanup.
- AC-5: temporary preview, Apply, Cancel, leave page, and account wide selection.
- AC-6: shared route rendering, loading, read URL renewal, transition, crop, and fallback.
- AC-7: text and boundary contrast, missing media reporting, and fallback.
- AC-8: muted loop, hidden tab pause, reduced motion, and device specific fallback.
- AC-9: full first reconciliation despite cursor, offline outbox, multiple browsers, and sign out reset.
- AC-10: owner only access, private URLs, R2 deletion ordering, tombstones, and no persistent file or URL state.
- AC-11: 24 hour retention, bounded hourly sweep, account purge, retry schedule, and pending operator recovery.

## Value sourcing coverage

1. Choose a file and compare the client UUID, MIME type, and byte size with `crypto.randomUUID()` and the selected browser `File` values. → AC-2
2. Select `landscape.png`; confirm the title starts as `landscape`, remains editable, permits duplicate names, and stops at 100 characters. → AC-3
3. Request an upload URL and confirm the temporary object path is derived from authenticated `user_id`, asset UUID, and server generated attempt UUID, with expiry at 600 seconds. → AC-4, AC-10
4. Upload files with valid and mismatched content. Confirm R2 byte metadata, PHP `finfo`, and image dimensions determine saved media fields; confirm video duration comes from browser metadata only. → AC-2
5. Complete an upload and compare asset ID, title, `createdAt`, and `updatedAt` with the request after `clockOffsetMs`; confirm verified media metadata comes from stored bytes and no object key enters sync. → AC-3, AC-9
6. Confirm `deletedAt` and `updatedAt` come from user confirmation time adjusted by `clockOffsetMs` and are sent only to the delete endpoint. → AC-10
7. Activate or preview one asset; confirm the owner checked read URL expires after 3600 seconds, is refreshed after expiry, and remains in memory only. → AC-6, AC-10
8. Compare `background_settings.active_background_id` with its non deleted `background_assets` row for the authenticated owner. → AC-5, AC-10
9. Apply an asset and clear it; confirm the stored active ID comes from the explicit user action and null comes from clearing or removing the active asset. → AC-5
10. Add assets to an account and confirm the non deleted row count is checked transactionally at completion with a maximum of ten. → AC-3
11. Start a first sync with a cursor ahead; confirm `backgroundSyncInitialized` and `backgroundInitialSync` trigger a full collection before later incremental `lastSyncVersion` updates. → AC-9
12. Vary authentication, active ID, reduced motion, read URL success, and playback support; confirm each value selects the correct built in or media fallback. → AC-6, AC-7, AC-8
13. Vary R2 `LastModified`, derived owner key, and age around 24 hours; confirm the bounded hourly sweep deletes only eligible objects and advances its cursor. → AC-11
14. Verify the allowed production origin is the exact frontend origin in `CORS_ALLOWED_ORIGINS`, with only the local Vite origin added for development. → AC-10, AC-11
15. Confirm account purge derives pending and final keys from the account `user_id` and saved asset UUIDs, and only removes metadata after R2 confirms deletion. → AC-11