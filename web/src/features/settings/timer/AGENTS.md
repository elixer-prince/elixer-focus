# Timer Settings

## Overview

Settings page for the countdown timer. Seven cards (Mode, Focus, Short Break, Long Break, Adaptive break ratio, Focus Cycle, Idle reminder) pick the Pomodoro, Adaptive, or Stopwatch mode, edit session durations, the adaptive break ratio, and the reminder delay, and choose how many focus sessions happen before a long break, plus a session overrun toggle. Edits are held as draft values with explicit Save and Reset, and only applied when the user saves.

## Key files

| File                                                                                                   | Owns                                                                                           |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `Index.tsx`                                                                                            | Card layout, the session overrun toggle, and Save and Reset buttons                            |
| `stores/Provider.tsx`, `stores/Context.tsx`                                                            | Draft string state for mode, ratio, duration, and idle reminder inputs                         |
| `hooks/useValidation.ts`                                                                               | Validation and `hasUnsavedChanges`                                                             |
| `hooks/useHandleSave.ts`                                                                               | Validate and persist timer settings, route coordinator commands, and auto update an idle timer |
| `hooks/useHandleReset.ts`                                                                              | Discard drafts back to stored values                                                           |
| `hooks/useInputInitialisation.ts`, `hooks/useTimerSettings.ts`                                         | Seed drafts and keep them synced with the timer                                                |
| `ModeContainer.tsx`, `RatioContainer.tsx`                                                              | Mode picker and adaptive ratio input cards                                                     |
| `IdleReminderContainer.tsx`                                                                            | Idle reminder delay input and validation feedback                                              |
| `FocusContainer.tsx`, `ShortBreakContainer.tsx`, `LongBreakContainer.tsx`, `SessionCountContainer.tsx` | Individual card inputs                                                                         |
| `types/timer-settings.ts`                                                                              | Draft context type                                                                             |

## Conventions

- Drafts are strings held in a local context, initialized from the countdown timer session store. Nothing is persisted until Save.
- Saving writes the three durations to the session store (persist middleware handles localStorage) and routes the focus session count, timer mode, and adaptive break ratio through `dispatchTimerCommand()` (`set-session-count-limit`, `set-timer-mode`, `set-adaptive-break-ratio`) so the active coordinator applies them and broadcasts to other tabs.
- The session overrun toggle also goes through `dispatchTimerCommand({ type: "set-overrun-attribution" })`, never a direct store write.
- Validation: focus and short break minimum 1 minute, long break minimum 5 minutes, focus session count a whole number from 1 to 8, adaptive break ratio a number from 0.25 to 0.3333 checked with `isValidAdaptiveBreakRatio` from `@elixer-focus/shared/timer`.
- The idle reminder delay defaults to 15 minutes and accepts whole values from 5 to 60 in 5 minute steps. Save validates it and dispatches `set-idle-reminder-delay` through the timer coordinator so tabs stay in sync. Reminder progress and reason records stay web local. A due prompt remains until a reason is saved, Focus starts, or it is dismissed; if hidden, it makes at most one generic notification attempt using permission requested through Start Focus. No notification is sent after all app tabs close.

## Gotchas

- Duration changes only auto apply to the timer when it is idle (not running, or paused). A running timer keeps its current duration until the next session starts. An idle Adaptive Short Break keeps its computed `adaptiveBreakOverride` length instead of the saved Short Break duration.
- The focus session count must go through the coordinator, not a direct store set, or other tabs will not stay in sync.
- Save is disabled until `hasUnsavedChanges` is true, and Reset only shows while there are unsaved changes.
- `Index.tsx` calls `useBlocker(hasUnsavedChanges)` and shows a confirm `Modal` (Stay calls `blocker.reset()`, Leave anyway calls `blocker.proceed()`), plus a `beforeunload` listener, so drafts cannot be lost by navigation or tab close.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
