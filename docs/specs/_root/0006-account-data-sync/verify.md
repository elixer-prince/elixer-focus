# Verify: account data sync · spec 0006 · updated 2026-12-08

_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] Sign into the same account in two browsers, choose a supported theme in one, and confirm the other applies it within 10 seconds or on focus. Verify a guest theme choice stays local. → **AC-37**
- [ ] Use a browser with a different local theme and an account that already has a theme. Confirm the account value applies even when its `synced_at` is older than the browser cursor. Repeat with an account that has no theme row and confirm its first browser seeds the local value. → **AC-39**
- [ ] Delay the initial sync request, choose another theme after the request starts, and confirm the account response applies before the newer local choice is restored and sent as a regular update. Confirm its adjusted `updatedAt` is later than the account value. Fail the request once and confirm the selection remains queued for retry. → **AC-21**, **AC-40**
- [ ] Sign out and confirm the local theme returns to the store default while the account preference remains on the server. → **AC-12**
- [ ] Delete an account and confirm the server removes its `theme_settings` row. → **AC-13**
- [ ] Deploy the backend migration before the web client, then inspect the target database and confirm `theme_settings` has one row at most per `user_id` and cascades on account deletion. → **AC-20**
- [ ] Confirm an unsupported remote theme is ignored without blocking other sync data or changing the local theme to an unknown value. → **AC-38**

## Commands

- [ ] `php backend/vendor/bin/phpunit -c backend/phpunit.xml backend/tests/Feature/SyncApiTest.php backend/tests/Feature/SyncContractTest.php` → sync API, account isolation, validation, initial reconciliation, deletion, and wire contract tests pass. → **AC-5**, **AC-13**, **AC-20**, **AC-28**, **AC-38**, **AC-39**
- [ ] `npm --workspace web run test -- --run src/features/sync/__tests__/sync-registry.test.ts src/features/sync/__tests__/sync-integration.test.ts src/features/sync/__tests__/sync-contract.test.ts src/features/sync/__tests__/useSync.test.ts src/stores/theme.test.ts --reporter=dot` → adapter, migration, coordinator race, guest, and sign out tests pass. → **AC-12**, **AC-21**, **AC-28**, **AC-37**, **AC-38**, **AC-39**, **AC-40**
- [ ] `npm run typecheck:web` → web types pass. → **AC-37**, **AC-38**, **AC-39**, **AC-40**

## Acceptance-criteria coverage

- **AC-5**, **AC-20**, **AC-28**, **AC-38**, **AC-39** are covered by the sync contract and backend API tests.
- **AC-12**, **AC-13** are covered by sign out and account deletion tests, with a manual check for the deployed schema.
- **AC-21**, **AC-40** are covered by the coordinator race test and the delayed request manual check.
- **AC-37** is covered by the adapter integration tests and the two browser manual check.