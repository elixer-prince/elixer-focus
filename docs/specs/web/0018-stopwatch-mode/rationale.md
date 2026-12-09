## Context

The requested timer mode was clarified as Stopwatch, not Timelapse. It is a standalone count up timer, separate from Pomodoro and Adaptive scheduling. The user chose manual start, no completed run history, a final Stop value held until Reset, persistent live state, and preserved running or manually paused intent when switching modes.

## Options considered

- Stopwatch could replace Focus and Break sessions or run independently. The independent timer was chosen so it does not join the session cycle.
- Completed runs could be recorded as Focus sessions, stored separately, or not saved. No completed run records were chosen; only the current live state persists.
- Timer coordination could use a separate path or a unified engine. Extending the existing coordinator was chosen to retain its locking, persistence, recovery, and browser tab broadcasts without replacing established countdown behavior.
- Synced state could use scalar countdown columns or a separate singleton. A nullable nested JSON `stopwatchState` on the existing `activeTimer` singleton was chosen to leave countdown columns and checks unchanged.
- Stop could clear the value or resume from it. Stop holds the final value until Reset, which clears Stopwatch state only.

## Rationale

A dedicated live state keeps count up timing independent from countdown progress, session history, and break scheduling. Timestamp based elapsed calculation supports recovery after reloads and suspended tabs while allowing the display precision to change later. Mode return flags distinguish a deliberate Pause from a temporary suspension, preserving the user's prior intent for each timer.

The existing coordinator remains the single browser tab authority. The existing account sync singleton, client timestamps, and last write wins rule carry state across signed in devices. Keeping Stopwatch state nested avoids changing countdown status constraints or adding a new endpoint, table, or history relationship.

## References

- [Adaptive timer mode spec 0017](../0017-adaptive-timer-mode.md)
- [Account data sync spec 0006](../../_root/0006-account-data-sync/index.md)
- `web/src/features/countdown-timer/services/timer-coordinator.ts`
- `web/src/features/countdown-timer/stores/countdown-store.ts`
- `web/src/features/sync/services/sync-registry.ts`
- `backend/app/Services/SyncService.php`