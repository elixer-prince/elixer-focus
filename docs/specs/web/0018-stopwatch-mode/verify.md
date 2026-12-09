# Verify: Stopwatch mode · spec 0018 · updated 2026-12-08

_Steps derived from spec 0018 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [ ] In a fresh guest profile, confirm Pomodoro is selected by default. Choose Stopwatch in Timer Settings, Save, reload, and confirm the Stopwatch label and idle value of zero remain selected. → **AC-1**, **AC-2**, **AC-7**
- [ ] Start Stopwatch manually and confirm the displayed value increases. Inspect the persisted `stopwatchState` and confirm `elapsedMilliseconds` is an integer and a running `segmentStartedAt` is present. → **AC-2**, **AC-8**
- [ ] Pause and confirm the value holds, Resume and confirm it continues, Stop and confirm it stays locked, then Reset and confirm it returns to zero without changing the saved countdown. → **AC-3**
- [ ] Start a countdown, switch to Stopwatch, and return. Confirm the countdown resumes only if it was running before the switch. Repeat with a manually paused countdown and confirm it stays paused. → **AC-4**
- [ ] Start Stopwatch, switch to Pomodoro or Adaptive, and return. Confirm a previously running Stopwatch resumes and a manually paused Stopwatch remains paused. → **AC-4**
- [ ] While Stopwatch is running or paused, confirm it creates no completed session, idle interval, reflection prompt, session count change, break schedule, or end notification. Stop it and confirm ordinary idle tracking resumes. → **AC-5**
- [ ] Reload while Stopwatch is running and confirm elapsed time is recovered from its timestamp. Open another tab and a signed in device to confirm the same live state is restored; make conflicting signed in changes and confirm the latest client timestamp wins. Confirm guest state stays local. → **AC-6**
- [ ] Confirm the Stopwatch header has no Focus or Break switcher, the ring keeps its existing size and outline without an arc or dot, and it glows or pulses only while running. Confirm the session count is hidden in both Adaptive and Stopwatch. → **AC-7**

## Commands

- [ ] `npm run test:shared` → shared timer mode tests pass. → **AC-1**
- [ ] `npm --prefix web run test -- --reporter=dot src/features/countdown-timer/__tests__ src/features/settings/timer/__tests__ src/features/sync/__tests__/sync-registry.test.ts src/features/sync/__tests__/sync-contract.test.ts` → coordinator, store, settings, and adapter tests pass. → **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-8**
- [ ] `cd backend && php artisan test --filter=SyncApiTest && php artisan test --filter=SyncContractTest` → nested state validation, legacy payload compatibility, and sync round trips pass. → **AC-6**
- [ ] `npm run typecheck` → web, Expo, and shared workspaces typecheck. → **AC-1**, **AC-6**

## Acceptance-criteria coverage

- **AC-1** covered by the default and Save checks plus shared and settings tests.
- **AC-2** covered by the idle, manual start, advancing display, and millisecond source checks.
- **AC-3** covered by Pause, Resume, Stop, Reset, lock, and countdown preservation checks.
- **AC-4** covered by both directions of switching with running and manually paused states.
- **AC-5** covered by history, idle tracking, reflection, break, and notification checks.
- **AC-6** covered by reload, tab, device, legacy state, and last write wins checks.
- **AC-7** covered by label, switcher, ring, and session count checks.
- **AC-8** covered by inspecting the integer millisecond value and its segment timestamp.