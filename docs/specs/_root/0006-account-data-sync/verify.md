# Verify: account data sync · spec 0006 · updated 2026-12-08

_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands

- [x] `cd backend && composer test` → all pass (111 passed, 1 skipped) → AC-1, AC-2, AC-5, AC-6, AC-7, AC-14, AC-17, AC-19, AC-20, AC-23, AC-26
- [x] `npm run typecheck:web` → clean → web slice
- [x] `cd web && npx vitest --run src/features/sync` → store and adapter tests pass → AC-6, AC-8, AC-21, AC-24

## UI / manual

- [x] Guest with local tasks signs in → first sign in uploads with lastSyncVersion 0 → rows exist in the server `tasks` table → AC-1, AC-25
- [x] Edit a task on device A → pushes within 2 seconds → device B pulls the change → AC-3, AC-4
- [x] Open two web tabs → only the leader syncs and broadcasts SYNC_COMPLETE → AC-10, AC-22
- [x] Go offline, create a task, reconnect → outbox flushes in order → AC-8
- [x] Delete a task on A → server sets `deleted_at` → B pulls and removes it locally → AC-14
- [x] Sign out → local synced data is wiped (tasks cleared, sync store reset), server data intact → AC-12
- [x] Send 61 sync requests in one minute → 429 with Retry-After → AC-26
- [x] Set a device clock 2 minutes fast → serverTime offset stored as clockOffsetMs → AC-21
- [x] Set a device clock more than 30 seconds off → trigger a sync → expect a "Clock skew" console warning → AC-21
- [x] Same skewed device → edit a task → inspect the `POST /api/sync` payload → `updatedAt` shifted by the stored offset → AC-21
- [x] Accurate clock → sync → no warning, `updatedAt` unchanged → AC-21
- [x] First sign in on two devices with different timer settings → no unique violation, last write wins → AC-20
- [x] Contract test feeds every adapter's real `extract()` output through `POST /api/sync` and round trips losslessly → AC-28
- [x] Guest local data survives sign up, sign in, and page reloads (wipe only on authenticated to guest) → AC-12, AC-25
- [x] Create a task whose `dueAt` is in a non UTC timezone → `dueAt` round trips between epoch milliseconds and ISO → value sourcing (migration upload, pull)
- [ ] Force an adapter's local persistence to fail while applying an incremental response. Confirm the old `lastSyncVersion` remains and a later pull returns the change again → AC-6
- [ ] Return 429 with `Retry-After` longer than 60 seconds and confirm the client waits at least that long. Return a validation 4xx and confirm it fails fast; return a 5xx and confirm the migration retry policy → AC-25, AC-26
- [ ] Update the profile singleton and confirm it is not tombstoned. Confirm it is removed only when the account is deleted → AC-13, AC-14

## Active timer sync

- [ ] Round trip the `activeTimer` payload through `POST /api/sync`; confirm one `active_timers` row per user, user isolation, client timestamp preservation, and account deletion cascade → AC-29, AC-31, AC-33
- [ ] Reject invalid status and clock field combinations; round trip idle, running, and paused snapshots with ISO 8601 UTC timestamps and integer second values → AC-29, AC-32, AC-33
- [ ] Restore a running snapshot from `endsAt`, including an end time in the past, and restore a paused snapshot with its exact `pausedRemainingSeconds` → AC-32
- [ ] Apply a remote snapshot through the awaited timer coordinator restore; confirm its promise resolves after countdown and session stores persist atomically, wire timestamps remain unchanged, other tabs receive the broadcast, the remote apply creates no outbox mutation, and no notification or reflection UI is triggered → AC-30, AC-34
- [ ] Force an asynchronous adapter apply to fail; confirm `lastSyncVersion` stays unchanged and the next pull retries the same server state → AC-6, AC-34
- [ ] On first sign in, omit untouched timer defaults, merge a genuine local timer by `updatedAt`, and restore the account snapshot in a fresh browser with no local timer → AC-1, AC-25, AC-35
- [ ] Sign out and confirm local synced timer state clears while the server row remains; sign in again and confirm it restores, then delete the account and confirm the row is removed → AC-31
- [ ] Make conflicting offline timer changes and reconnect; confirm the latest client `updatedAt` wins while distinct transition IDs produce distinct history events → AC-7, AC-35, AC-36
- [ ] Observe one completed run and one tracked interval transition repeatedly; confirm one completed session keyed by `timerRunId` and one interval keyed by `transitionId` plus kind → AC-23, AC-36
- [ ] Advance display ticks without changing timer state and confirm no sync mutation; issue timer commands and transitions and confirm snapshots update → AC-32

## Acceptance-criteria coverage

- Backend covered: AC-1, AC-2, AC-5, AC-6, AC-7, AC-9, AC-14, AC-17, AC-19, AC-20, AC-21, AC-23, AC-26
- Web slice covered: AC-3, AC-4, AC-6, AC-8, AC-10, AC-12, AC-21, AC-22, AC-24, AC-25
- Mobile implementation is partial: the app registers tasks, subtasks, and timer settings only. Its outbox is persisted, but shared feature stores are memory only. Full mobile feature coverage and durable local entity storage remain unverified.
- Active timer verification remains pending: all scenarios in the section above are unchecked until the active timer implementation is built and tested. Covers AC-29 through AC-36.
- Remaining gaps: full mobile coverage for AC-1 and AC-11, durable offline entity storage for AC-8 and AC-12, account deletion behavior for AC-13, and a full round trip contract test for every mobile adapter under AC-28.
- Newly clarified behavior still needs verification: cursor rollback after adapter persistence failure, transient migration retry rules, `Retry-After` precedence, and profile deletion handling.
- Mobile 401 handling attempts credential based refresh in the active coordinator. No operating system background task is configured; verify AC-27 only for active foreground sync.

## Active timer implementation checks · added 2026-12-08

The implementation and automated checks are complete. The behavioral scenarios above remain unchecked until `/check verify` runs them.

### Commands

- [ ] `cd backend && php artisan test --filter='active_timer|SyncContractTest'` → active timer ownership, validation, last write wins, deletion cascade, and wire round trip pass → AC-29, AC-31, AC-33
- [ ] `npm run typecheck:web` → web timer and sync types pass → AC-34
- [ ] `cd web && npm run test -- --run src/features/countdown-timer/__tests__/services/timer-coordinator.test.ts src/features/countdown-timer/__tests__/stores/session-history-tracking.test.ts src/features/countdown-timer/__tests__/utils/timer-identities.test.ts src/features/sync/__tests__/sync-coordinator.test.ts src/features/sync/__tests__/sync-registry.test.ts src/features/sync/__tests__/sync-contract.test.ts` → restore, identity, persistence, and adapter tests pass → AC-32, AC-34, AC-36

### UI / manual

- [ ] In signed in web session A, start and pause the timer. Open session B for the same account and confirm it restores and controls the same countdown, including session type and cycle count → AC-29, AC-30, AC-32
- [ ] Sign out while the timer is running. Confirm the local synced snapshot clears, the local countdown remains usable, the server row stays intact, and signing in restores the account state → AC-31
- [ ] Compare an untouched first sign in with a genuine guest timer change. Confirm only the genuine snapshot participates in `updatedAt` last write wins and a fresh browser restores the account row → AC-1, AC-25, AC-35
- [ ] Leave the timer open through display ticks and a remote pull. Confirm `updatedAt` changes only after a command or transition, and a remote restore is not requeued → AC-32, AC-34
- [ ] Apply the same completed run and interval transition from two web sessions. Confirm one completed session and one interval remain, while distinct offline transition IDs create distinct history events → AC-35, AC-36