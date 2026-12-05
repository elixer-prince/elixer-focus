# 0017. Adaptive timer mode

**Date**: 2026-12-05
**Status**: Accepted

## Summary

This adds a second timer mode called Adaptive, next to the existing Pomodoro mode. In Adaptive you set a maximum focus time, then stop whenever your mind is tired. The break that follows is worked out from how long you actually focused (one third of it by default), so the break fits the real effort instead of a fixed block. The mode is a saved setting, and the choice survives reloads and stays consistent across tabs.

## Context

The web countdown timer is an adaptive pomodoro today: it runs Focus, Short Break, and Long Break sessions from fixed durations, counts focus sessions toward a long break, and coordinates one driving tab across the browser. The durations and the cycle limit live in one persisted Zustand store built on the shared timer slice, and every timer change flows through a single coordinator so tabs agree.

The fixed block model does not fit how focus really feels. Some days a 25 minute block is too long and the user keeps going past it; other days fatigue hits early. Forcing focus into a fixed length either wastes a good stretch or pushes past the point of useful work. The product wants a mode where the user picks a ceiling, not a fixed length, and stops on their own read of their mental state, with the break scaled to the focus that actually happened.

The system already tracks the two values this needs. The countdown store knows elapsed focus time (and excludes paused stretches), and the session history store already records overrun past a session's end (spec 0005). So Adaptive can reuse the existing focus and overrun accounting rather than inventing a parallel clock. The gap is a mode switch, an early stop control, and a rule that turns actual focus into a proportional break.

## Requirements

**User stories**:
- As a user, I want a second timer mode where I set a maximum focus time and stop early when I am mentally tired, so my focus length matches my real state.
- As a user, I want the break after an Adaptive focus session to be a fraction of the time I actually focused, so the rest matches the effort I put in.
- As a user, I want my chosen mode to persist and stay consistent across tabs, so the shared timer follows my setting.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: Timer Settings provides a mode control that switches between Pomodoro and Adaptive. The selected mode persists in the existing session store across reloads, and the active mode is shown on the timer.
- **AC-2**: In Adaptive mode the Focus session counts down from the configured maximum (the existing Focus duration) and the timer shows an End focus control that is available while the timer is running and while it is paused.
- **AC-3**: Ending focus, or letting the countdown reach the maximum and then resolving the overrun, completes the current Focus session and records it in session history with its actual focus time.
- **AC-4**: Actual focus time is the elapsed focus time excluding paused stretches, plus any overrun seconds recorded past the maximum (for example a 25 minute maximum with 10 minutes over gives 35 minutes of actual focus).
- **AC-5**: The Adaptive break length is the actual focus time divided by the configured ratio (default one third, user settable within one quarter to one third), clamped to a minimum of 60 seconds, and it is applied as the next Short Break.
- **AC-6**: Adaptive mode uses only proportional Short Breaks and does not run the focus sessions before a long break cycle. Pomodoro mode keeps the existing long break cycle unchanged.
- **AC-7**: Changing the mode takes effect on the next session. A session already running keeps the mode it started with, so its break math stays consistent.
- **AC-8**: The mode, the ratio, and the End focus action all route through the timer coordinator. In supported multi tab operation the coordinator applies the change and broadcasts it, the last processed command wins, and the existing single tab fallback and warning remain when the coordination APIs are unavailable.
- **AC-9**: The Adaptive ratio is validated as a number within one quarter to one third. An invalid draft shows inline feedback, stays in the input for correction, and blocks the shared timer settings save, matching the existing settings draft behavior.

## Options considered

### Option 1: Extend the existing timer, settings, and coordinator

Add the mode and ratio to the current session store, add an End focus command and a mode branch to the coordinator, and apply the computed break through a short lived override on the next Short Break. Reuse the existing focus and overrun accounting for actual focus time.

**Pros**:
- Reuses the persisted store, the coordinator command queue, and the overrun tracking that already exist.
- Keeps one source of truth for durations, mode, and the cycle.
- A small, low risk change that follows the existing settings and cross tab patterns.

**Cons**:
- The coordinator gains a mode branch and an early stop path to test.
- The computed break needs a clean way to reach the next session without overwriting the user's saved Short Break duration.

### Option 2: A separate Adaptive store and scheduler

Give Adaptive its own persisted store and its own scheduling path beside the Pomodoro one.

**Pros**:
- Keeps Adaptive rules fully separate from the Pomodoro scheduler.
- Room to grow Adaptive behavior later without touching Pomodoro.

**Cons**:
- Duplicates persisted state and the coordinator wiring for values that overlap with the existing store.
- Two schedulers to keep in step, and a migration for state that mostly already exists.

### Option 3: Replace the scheduler with a unified one

Rewrite session scheduling so both modes share one new engine.

**Pros**:
- Could consolidate scheduling if broad timer behavior needs to change anyway.

**Cons**:
- Turns a new mode into a rewrite of working timer behavior.
- Raises regression risk on the timer the whole app depends on, with no need for it here.

## Decision

**Chosen option**: Option 1: Extend the existing timer, settings, and coordinator

Add `timerMode` and `adaptiveBreakRatio` to the shared timer slice, add an End focus command and a mode branch to the coordinator, and apply the computed Adaptive break through a volatile override that the next Short Break consumes. Reuse the existing focus and overrun stores for actual focus time.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`) · `playwright-best-practices` (`currents-dev/playwright-best-practices-skill`, `.agents/skills/playwright-best-practices/`)

## Rationale

The capability is a new mode on a timer that already stores durations, tracks elapsed focus, and records overrun. Extending the existing store and coordinator keeps one source of truth and avoids a second scheduler that would have to agree with the first. The existing overrun work in spec 0005 already produces the "time past the maximum" value the break needs, so actual focus time is a reuse, not a new clock.

A separate store and scheduler (Option 2) would duplicate persisted state and coordination for values that already live together, and a rewrite (Option 3) would risk the timer the whole app runs on for no gain. The one real design knot is getting a computed break into the next session without clobbering the user's saved Short Break duration; a volatile override field that the reset path consumes and clears solves that cleanly and keeps the saved setting intact for Pomodoro. A feature flag is not warranted for a local, reversible setting; the runner up is a flag, which would add branches without reducing the small rollout risk.

## Feature design

**Data model sketch**:

No new entity. The shared timer slice in `packages/shared/src/timer.ts` gains two fields, and the web session store inherits them:

| Field | Type and rules |
| --- | --- |
| `timerMode` | Required string, one of `"pomodoro"` or `"adaptive"`, default `"pomodoro"`. The saved mode setting. |
| `adaptiveBreakRatio` | Required number, from 0.25 through 0.3333 (one quarter to one third), default one third. The saved break ratio. |

The web `session-store.ts` bumps its persist version (currently 2) and adds both fields with their defaults in the migration, so existing users land on Pomodoro and one third with no data loss. Break length is derived at runtime and is never stored. A volatile, non persisted override field on the countdown store carries the computed break into the next Short Break and is cleared once consumed. No primary key, foreign keys, or entity relationships exist because this is a local singleton store.

**State transitions**:

| Event | Result |
| --- | --- |
| User saves a new mode or ratio | Persist through the coordinator without touching the active timer. The new mode is read when the next session is set up. |
| Adaptive Focus reaches its maximum | The session completes at the maximum, the existing overrun flow runs, and the overrun is resolved as today. |
| User presses End focus (running or paused) | Complete the Focus session now with actual focus time, then set up a Short Break. |
| A Focus session ends in Adaptive | Compute actual focus (elapsed focus plus overrun), then break = max(60, actual focus / ratio). Apply it as the next Short Break via the override and clear the override after use. |
| A Focus session ends in Pomodoro | Run the existing cycle logic unchanged (Short Break or Long Break by `sessionCountLimit`). |
| A Short Break ends in Adaptive | Set up Focus at the configured maximum. The long break cycle is not used. |
| Two tabs send changes | Apply in coordinator order; the last processed command wins. |
| Coordination APIs unavailable | Keep the existing single tab behavior and warning. |

**API surface**:

There are no backend endpoints. The feature extends the shared timer slice, the web session store, the timer settings form, the timer display, and the timer coordinator.

| Surface | Action and inputs | Output | Access and errors |
| --- | --- | --- | --- |
| Shared timer slice | New `timerMode` and `adaptiveBreakRatio` fields, setters, defaults, and an `isValidAdaptiveBreakRatio` guard plus a pure break computation helper | Validated settings and a derived break length | Package level, no browser APIs |
| Timer Settings | Choose a mode, edit the ratio within one quarter to one third, then Save changes or Reset | Draft or saved mode and ratio | Local browser setting. Invalid drafts stay visible and block the shared save. |
| Timer coordinator | Apply `set-timer-mode`, `set-adaptive-break-ratio`, and `end-focus` commands | Persisted mode and ratio, a completed session, and a state broadcast | Same origin tabs. Commands are serialized; unsupported coordination uses the existing single tab warning. |
| Timer display | Read `timerMode` and show End focus in Adaptive | Active mode label and the End focus control | Existing local session store values. |

**Value sourcing** (every value each action produces, computes, or displays names where it comes from):

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Initialize the mode control | Saved mode | `SessionState.timerMode`, default `"pomodoro"` in the shared slice |
| Initialize the ratio input | Saved ratio | `SessionState.adaptiveBreakRatio`, default one third |
| Validate a ratio draft | Number within one quarter to one third | User input, checked before the shared save with `isValidAdaptiveBreakRatio` |
| Show the active mode on the timer | Current mode | `SessionState.timerMode` |
| Maximum focus in Adaptive | The focus ceiling | `SessionState.focusDuration` (reused) |
| Actual focus time at session end | Elapsed focus plus overrun | Elapsed focus seconds from the countdown store plus overrun seconds from the session history store (spec 0005) |
| Break length | max(60, actual focus / ratio) | Derived from actual focus time and `SessionState.adaptiveBreakRatio`, floored at 60 seconds |
| Apply the break to the next session | The computed break duration | Volatile override field on the countdown store, consumed by the reset path and then cleared |
| Choose the next session type | Focus or Short Break | `SessionState.timerMode` and the current session type in the coordinator |
| Resolve simultaneous changes | Which saved value remains | The order the coordinator processes commands |

**Key invariants**:

- `timerMode` is `"pomodoro"` or `"adaptive"` and defaults to `"pomodoro"`.
- `adaptiveBreakRatio` is a number from 0.25 through 0.3333 and defaults to one third.
- Actual focus time excludes paused stretches and includes overrun past the maximum.
- The Adaptive break is `max(60, actual focus / ratio)` and never overwrites the saved `shortBreakDuration`.
- The long break cycle runs only in Pomodoro mode.
- A mode change affects the next session, never the running one.
- The coordinator is the only writer of mode, ratio, and End focus; its single tab fallback is the only guarantee when coordination APIs are missing.

**Security model**:

Local only. Settings live in the browser's local storage through the existing Zustand persist middleware. There are no new roles, server permissions, or backend data, and no regulated data is introduced. Same origin tabs share state through the existing coordinator.

**Configuration required**:

None. No new environment variables, credentials, or third party services are needed.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):
- Happy path: switch to Adaptive, start a focus session, press End focus partway, and confirm a Short Break of about one third of the elapsed focus (within rounding and the 60 second floor) begins and the session is recorded, verifies **AC-2**, **AC-3**, **AC-5**.
- Overrun path: let an Adaptive focus pass its maximum, resolve the overrun, and confirm actual focus is maximum plus overrun and the break uses that total, verifies **AC-4**, **AC-5**.
- Mode isolation: with a running Pomodoro session, switch to Adaptive and confirm the change applies only to the next session, verifies **AC-7**.
- Cycle behavior: confirm Adaptive never schedules a Long Break and Pomodoro still does at the limit, verifies **AC-6**.
- Invalid ratio: enter a blank, below one quarter, and above one third value and confirm inline feedback, retained draft, and no settings saved, verifies **AC-9**.
- Cross tab update: open two tabs, change mode from a non coordinator tab, and confirm the coordinator applies and broadcasts it; send different values and confirm the last processed command wins, verifies **AC-8**.
- Fallback: run without Web Locks or BroadcastChannel and confirm the local tab still applies the change with the existing single tab warning, verifies **AC-8**.
- Persistence: set Adaptive and a custom ratio, reload, and confirm both persist and the timer shows Adaptive, verifies **AC-1**.

## Build plan

Follow the Skateboard approach: deliver the thinnest complete Adaptive loop (mode, early stop, proportional break) end to end, then layer settings polish and cross tab coverage.

1. Extend the shared timer slice with `timerMode`, `adaptiveBreakRatio`, their defaults and setters, an `isValidAdaptiveBreakRatio` guard, and a pure break computation helper (`max(60, actualFocus / ratio)`), satisfies **AC-5**, **AC-9**.
2. Bump the web session store persist version and migrate both new fields with defaults, satisfies **AC-1**.
3. Add coordinator commands `set-timer-mode`, `set-adaptive-break-ratio`, and `end-focus`, branch `advanceSession` on `timerMode`, apply the computed break through a volatile countdown override that the reset path consumes and clears, and complete the session on early stop, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-8**.
4. Build the Timer Settings mode control and ratio input with draft, validation, shared Save changes, and Reset, and show the active mode on the timer, satisfies **AC-1**, **AC-9**.
5. Add the End focus control to the timer, available while running and paused, satisfies **AC-2**.
6. Add focused tests for the break math, early stop, overrun, mode isolation, cycle behavior, persistence, cross tab, and fallback, satisfies **AC-1** through **AC-9**.

## Consequences

**Positive**:
- Users get a focus mode that fits real mental state instead of a fixed block.
- The break scales to actual effort by reusing existing focus and overrun tracking.
- One store and one coordinator keep mode, durations, and the cycle in a single source of truth.

**Negative / tradeoffs**:
- The coordinator gains a mode branch and an early stop path to maintain and test.
- The computed break needs a volatile override field, which adds one more runtime value to reason about.
- The settings form gains a mode and a ratio draft with their own validation.

**Neutral**:
- A store version bump and migration run once; existing users default to Pomodoro and one third.
- The saved Short Break duration is left untouched for Pomodoro; the Adaptive break is applied per session.

## Follow-up

- [ ] Feature #34 "Adaptive duration logic" (suggesting durations from skip frequency and streaks) is a separate planned feature. Keep it out of this spec; design it on its own and let it read `timerMode` and session history.
- [ ] The timer settings layout will be restyled in FigCraft. Keep the mode and ratio controls in the settings draft and coordinator flow described here so the restyle does not change behavior.