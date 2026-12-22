# Countdown Timer

## Overview

Adaptive pomodoro timer: focus, short break, and long break sessions with a focus ring, session switching, alerts, and idle and overrun tracking. It coordinates across browser tabs so only one tab drives the timer, survives reloads and background throttling, and sends desktop notifications when a session ends.

## Key files

| File                                     | Owns                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `services/timer-coordinator.ts`          | Command router: Web Lock ownership plus BroadcastChannel, state recovery, and reflection resolution |
| `stores/countdown-store.ts`              | Volatile runtime timer state, persisted partially                                                   |
| `stores/session-store.ts`                | Shared timer settings and the web only idle reminder delay                                          |
| `stores/session-history-store.ts`        | Completed sessions, idle intervals, pending reflection, and separate idle reminder progress         |
| `hooks/`                                 | Timer lifecycle: interval, start, pause, reset, skip, alerts, notifications, and auto sync          |
| `hooks/useIdleReminder.ts`               | Visible and hidden awake time accounting, reminder notification attempts, and error reporting       |
| `components/IdleDistractionPrompt.tsx`   | Persistent idle reminder and reason capture                                                         |
| `components/DistractionReasonEditor.tsx` | Add, edit, and remove reasons for a tracked idle interval                                           |
| `utils/distraction-logs.ts`              | Local reason validation, daily interval rows, and summaries                                         |
| `components/`                            | Timer display, focus ring, session switcher, button controls, notification status, timer modal      |
| `utils/tracked-intervals.ts`             | Tracked interval aggregation with overlap union durations                                           |
| `utils/`                                 | Time calculations, checks, and tracked interval helpers                                             |

## Conventions

- Route every timer and reflection command through `dispatchTimerCommand()`. The coordinator acquires a Web Lock, persists state, then broadcasts through BroadcastChannel, and falls back to a single tab when either API is unavailable.
- Signed in active timer snapshots sync through the account `activeTimer` singleton. Update snapshots and client timestamps on commands and transitions, not display ticks; restore remote snapshots through the coordinator so stores update atomically and other tabs receive them. Guest timers stay local.
- Durations and `sessionCountLimit` live in `session-store.ts`, built on the shared timer slice from `@elixer-focus/shared/timer`. Validate the cycle count with `isValidSessionCountLimit` and the break ratio with `isValidAdaptiveBreakRatio`.
- Use `getUnionDurationMilliseconds()` when aggregating tracked interval spans so overlapping records do not inflate idle or overrun totals.
- Adaptive mode (`timerMode`, `adaptiveBreakRatio`, defaults in the shared slice) adds the `end-focus`, `set-timer-mode`, and `set-adaptive-break-ratio` coordinator commands. The proportional break is `computeAdaptiveBreak(actualFocus, ratio)` (60 second floor) carried by `adaptiveBreakOverride` on the countdown store in minutes. The next Short Break reset applies it, and it stays set for the whole Short Break session so `useAutoSyncTimer`, settings save, reloads, and other tabs keep the computed length; it clears when the timer moves to any other session. Adaptive never runs the long break cycle.
- An Adaptive Focus end never auto advances on its own: a naturally ended Focus waits for `resolve-reflection` to compute the break (elapsed focus plus open overrun) and advance, while the `end-focus` command and expired timer recovery compute the break and advance to Short Break immediately. `resolve-reflection` only advances when `currentSessionType` is still `Focus`, so an already advanced session never flips back. Spec [0017](../../../../docs/specs/web/0017-adaptive-timer-mode.md).
- Session advance lives only in the coordinator's `advanceSession`; do not add a parallel switch path in hooks. In Adaptive every break session (Short or Long) advances to Focus, and switching into Adaptive reconciles an idle Long Break session to Focus while a running or paused one finishes first. The expired while away fallback in `useCountdownHelpers` dispatches `timer-ended` (or `skip` when no run exists) through the coordinator so the ended session is still recorded.
- Volatile runtime fields are excluded from persistence with `partialize`, except `adaptiveBreakOverride`, which is persisted (and broadcast in the coordinator snapshot) so a reload or second tab keeps the computed Adaptive break; `timerEndTime` is saved separately so a reload or throttled tab can recover the correct remaining time.
- Completed sessions and idle or overrun time are tracked in `session-history-store.ts`. The reflection modal opens from `lastCompletedSession` and resolves through the coordinator.
- Total Focus selectors must not add running timer progress while `lastCompletedSession` is pending reflection, because the completed session is already included in history.
- Idle reminders are web only and coordinated through the timer coordinator. The persisted delay defaults to 15 minutes and is set through `set-idle-reminder-delay`; `idleReminderProgress` is keyed by the open idle interval and tracks awake time, the last accounted timestamp, reminder state, acknowledgement, and whether a notification was attempted. `useIdleReminder` accounts for visible and hidden awake time, while `utils/idle-reminder.ts` excludes planned sleep and counts normally when no valid sleep plan exists. Keep reminder progress separate from raw `TrackedInterval` records and account sync. Request notification permission for the idle prompt only through Start Focus; make at most one generic notification attempt for a due hidden reminder.
- Distraction logs are local, keyed to an idle interval, and excluded from account sync. Reason durations can overlap, so they are not a partition of idle time.
- `CountdownEndTime` uses the active snapshot's `endsAt` while running. While paused, it estimates the end from `pausedRemainingSeconds` and current time, refreshing each minute. It follows the saved time format and includes the date when the end is on another local day.
- In adaptive mode the Short Break reads "Derived Break" in user facing text (timer header, session switcher, end modal, notification, reflection modal) via `getSessionTypeLabel()` in `utils/session-label.ts`. The stored session type stays "Short Break" in history, sync, journal stats, and settings.
- Stopwatch button and ring clicks go through `useStopwatchCommand()` (`hooks/useStopwatchCommand.ts`), which plays the matching click sound before dispatching: on click for start and resume, off click for pause, reset sound for stop and reset. Sounds play only in the tab that received the click, matching the countdown hooks.
- Progress losing actions confirm through `useConfirm()` (`web/src/components/confirm/`): session switch while the timer runs, skip countdown, reset countdown, session count reset, and stopwatch stop and reset. Never use `window.confirm`.

## Gotchas

- Do not add a Web Audio oscillator to keep the timer tab awake. Browser throttling can suspend background pages regardless of audio, and earlier experiments caused noise without reliably preventing throttling; timer state restores from its saved end time when the page becomes active.
- `useNotification` sends an OS notification when a session ends. Permission is requested on start, and the `tag` deduplicates notifications.
- The focus ring pulses through the `focus-ring-pulse` CSS class on the `.focus-ring-glow` wrapper `div` in `FocusRing/Index.tsx`. When pulsing, omit the inline `filter` style so the CSS animation is not blocked. In Stopwatch mode the ring is always lit with a static `0.4rem` glow (the pulse peak) and pulses only while `status === "running"`; countdown modes keep the faint `0.25rem` glow whenever they are not pulsing. Only the colored ring elements sit inside the glow wrapper; the dim track renders in a separate unfiltered svg. Keep the glow on the HTML wrapper: Safari does not paint CSS `filter` on the inner `<circle>` elements, and on the outer `<svg>` the drop shadow follows the square viewport box.
- Rotate `EndDot` around the SVG view box center with `transformBox: "view-box"` and `transformOrigin: "center"`; keep the explicit one second linear transform transition so the dot follows the arc on reset and timer restoration.
- A running timer keeps its current duration until the next session. Idle only auto apply lives in the timer settings save flow.

## Related specs

- [0005](../../../../docs/specs/web/0005-idle-session-overrun/index.md): idle and session overrun tracking.
- [0006](../../../../docs/specs/web/0006-focus-sessions-before-long-break.md): focus sessions before a long break.
- [0024](../../../../docs/specs/web/0024-idle-distraction-tracking/index.md): idle distraction tracking.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
