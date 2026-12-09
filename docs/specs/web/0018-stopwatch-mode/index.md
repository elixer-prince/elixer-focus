# 0018. Stopwatch mode

**Date**: 2026-12-08
**Status**: Accepted

## Summary

This adds a standalone Stopwatch mode to the web timer. It counts up only after you start it, has no automatic end, and does not create session history. Stopwatch state and the existing countdown remain separate, while the existing timer coordinator owns mode transitions and browser tab coordination. This spec complements Adaptive timer mode in [0017](../0017-adaptive-timer-mode.md).

## Requirements

**User stories**:
- As a user, I want to time an open ended activity without a countdown or automatic alert.
- As a user, I want to switch between Stopwatch and the existing timer without losing either timer's progress or whether I had manually paused it.
- As a user, I want my current Stopwatch state to survive reloads, browser tabs, and signed in device changes, without saving completed runs as sessions.

**Acceptance criteria**:
- **AC-1**: Timer Settings offers Pomodoro, Adaptive, and Stopwatch. Pomodoro remains the default, and the selected mode persists through the existing settings flow.
- **AC-2**: Selecting Stopwatch shows an idle value of zero. It starts only when the user presses Start and counts upward without a limit or automatic end alert.
- **AC-3**: Stopwatch supports Start, Pause, Resume, Stop, and Reset. Stop holds the final value and prevents another run until Reset. Reset clears only Stopwatch state.
- **AC-4**: Switching from Pomodoro or Adaptive to Stopwatch pauses and preserves the countdown. Returning restores its prior running or manually paused intent. Switching away from Stopwatch pauses and preserves it in the same way. Only the selected mode runs. Pomodoro and Adaptive scheduling remains as defined in spec 0017.
- **AC-5**: Stopwatch does not create completed sessions, idle intervals, reflection prompts, session count changes, break scheduling, or end notifications. Idle tracking resumes after Stop.
- **AC-6**: Live Stopwatch state persists through reloads and across signed in devices. Browser tabs use the existing timer coordinator, signed in device conflicts use existing last write wins behavior, and guest data remains local.
- **AC-7**: The Stopwatch header shows a Stopwatch label without the Focus or Break switcher. The ring keeps its existing size and outline, has no dot or countdown arc, pulses only while running, and stays lit with a static glow in every state. The session count is hidden in both Adaptive and Stopwatch.
- **AC-8**: Elapsed time is stored in integer milliseconds. Final display precision, including hundredths, is deferred to the planned timer redesign.

## Decision

**Chosen option**: Extend the existing timer settings, countdown store, and coordinator.

Keep the Pomodoro and Adaptive countdown snapshot separate from one live Stopwatch state. Use the existing coordinator for commands, locking, persistence, recovery, and broadcasts. Do not add a separate timer engine, scheduler, completed run history, or sync endpoint.

**Implementation skills**: `vercel-react-best-practices` (`.junie/skills/vercel-react-best-practices/`)

## Feature design

**Data model sketch**:

Extend the shared `TimerSettings.timerMode` value to `pomodoro`, `adaptive`, or `stopwatch`, retaining the Pomodoro default. Persist one `StopwatchState` with the existing countdown state:

| Field | Type and rules |
| --- | --- |
| `status` | `idle`, `running`, `paused`, or `stopped`. |
| `elapsedMilliseconds` | Accumulated nonnegative integer milliseconds. |
| `segmentStartedAt` | Timestamp for the current running segment, otherwise `null`. |
| `resumeOnModeReturn` | Whether Stopwatch was running before a mode switch. False after a manual Pause. |
| `resumeCountdownOnReturn` | Whether the countdown was running before switching into Stopwatch. False if it was manually paused. |

While running, derive the displayed elapsed value from `elapsedMilliseconds` plus the time since `segmentStartedAt`. Persist on commands and mode transitions, not display ticks. Missing state in older local or server snapshots restores as idle at zero. Reset returns Stopwatch to idle at zero and does not change the countdown or its saved resume intent.

**State transitions**:

| Event | Result |
| --- | --- |
| Select Stopwatch | Pause a running countdown and save whether it should resume on return. Stopwatch remains at its current state, defaulting to idle at zero. |
| Start | From idle, set status to running and set `segmentStartedAt` to now. |
| Pause | Accumulate the current segment, set status to paused, clear `segmentStartedAt`, and do not set resume intent. |
| Resume | From paused, set status to running and set `segmentStartedAt` to now. |
| Stop | Accumulate the current segment, set status to stopped, clear `segmentStartedAt`, and lock the value until Reset. Resume ordinary idle tracking. |
| Reset | Set Stopwatch to idle at zero. Leave the countdown unchanged. |
| Return to a mode | Resume its timer only when its saved mode return flag is true, then clear that flag. A manually paused timer stays paused. |
| Countdown completion while Stopwatch is selected | Ignore the stale completion so it cannot complete a session or schedule a break. |
| Stopwatch runs or pauses | Do not create a completed session or idle interval. |
| Signed in state changes | Store Stopwatch state in nested `stopwatchState` on the existing `activeTimer` singleton. Keep countdown fields and checks unchanged. |

The account sync contract is defined in [0006 account data sync](../../_root/0006-account-data-sync/index.md). The nullable nested field is validated and round trips through the existing sync endpoint. Older payloads without it remain valid. Cross device conflicts use client timestamps and last write wins.

**API surface**:

There are no new endpoints. Extend the shared timer mode type, existing persisted countdown state, coordinator commands and snapshots, timer settings flow, and active timer sync adapter. The server stores the nested state as nullable JSON on the existing active timer row.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Initialize the selected mode | Saved mode, or Pomodoro for an older settings snapshot | Existing timer settings state and its default |
| Initialize Stopwatch | Idle with zero elapsed time | `StopwatchState` or the legacy snapshot fallback |
| Display elapsed time | Accumulated milliseconds plus the running segment duration | `elapsedMilliseconds`, `segmentStartedAt`, and current time |
| Decide whether to resume after a mode switch | Whether the selected timer was running before the switch | Its saved mode return flag |
| Sync signed in Stopwatch state | Current nested live state | Coordinator snapshot and existing `activeTimer` sync singleton |
| Resolve signed in device conflicts | Winning live state | Existing client timestamp last write wins rule |
| Show the active timer label | Stopwatch or the existing countdown session label | Saved `timerMode` and current countdown session type |

**Key invariants**:

- Only the selected timer mode runs.
- Manual Pause is distinguishable from suspension caused by a mode switch.
- Stopwatch Stop is final until Reset, and Reset does not alter countdown state.
- Stopwatch does not create session or idle history, and cannot trigger countdown completion behavior.
- Existing Pomodoro and Adaptive behavior remains governed by spec 0017.
- Countdown status and session type fields and database checks remain unchanged.
- Browser tab commands use the existing timer coordinator. Signed in device sync uses the existing active timer singleton and conflict rule.

**Security model**:

Guest state remains local. Signed in state remains user scoped through the existing account sync service. No new permissions or endpoints are added.

**Configuration required**:

None.

**Critical test scenarios**:
- Start from idle, Pause, Resume, Stop, and verify Stop locks the final value until Reset, covering **AC-2** and **AC-3**.
- Switch from a running countdown to Stopwatch and back, then repeat with a manually paused countdown; verify only the previously running timer resumes, covering **AC-4**.
- Switch away from a running Stopwatch and return, verifying elapsed time is preserved and resumes; verify a manually paused Stopwatch stays paused, covering **AC-4**.
- Deliver a stale countdown completion after switching to Stopwatch and verify no session, break, reflection, idle interval, or notification is created, covering **AC-4** and **AC-5**.
- Reload a running Stopwatch and verify timestamp recovery; restore an older snapshot without Stopwatch state and verify idle at zero, covering **AC-6** and **AC-8**.
- Verify elapsed time is stored as milliseconds and display precision is not fixed by this spec, covering **AC-8**.

## Build plan

Follow the Skateboard approach. Build and verify the live timer state and transitions first, then account sync, settings, and the user interface in the approved delivery plan.

1. Add the shared Stopwatch mode and persisted runtime state, migration, coordinator commands, and transition tests, covering **AC-2**, **AC-3**, **AC-4**, and **AC-5**.
2. Extend the existing account sync singleton with nullable nested Stopwatch state and verify compatibility, validation, and last write wins, covering **AC-6**.
3. Expose Stopwatch in the existing settings draft and save flow, covering **AC-1**.
4. Add Stopwatch controls and mode specific display behavior, covering **AC-2**, **AC-3**, **AC-5**, **AC-7**, and **AC-8**.

## Consequences

**Positive**:
- Stopwatch reuses the established coordinator and sync behavior while retaining separate elapsed state.
- Switching modes preserves both timer values and manual pause intent.
- Stopwatch runs never become completed sessions or idle records.

**Negative / tradeoffs**:
- The coordinator snapshot and account sync contract gain a second live timer state.
- Mode switching must preserve resume intent independently for both timers.

**Neutral**:
- Existing countdown storage and scheduling rules remain unchanged.
- The elapsed state is ready for hundredths display, but the display precision is deferred to the timer redesign.

## Follow-up

- Implement the sync contract before signed in clients send `stopwatchState`.
- Add the mobile interface only if a separate feature requests it.

## Rationale

See [rationale.md](rationale.md) for context, considered options, and the reasoning behind these decisions.