# Countdown Timer

## Overview

Adaptive pomodoro timer: focus, short break, and long break sessions with a focus ring, session switching, alerts, and idle and overrun tracking. It coordinates across browser tabs so only one tab drives the timer, survives reloads and background throttling, and sends desktop notifications when a session ends.

## Key files

| File                              | Owns                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `services/timer-coordinator.ts`   | Command router: Web Lock ownership plus BroadcastChannel, state recovery, and reflection resolution             |
| `stores/countdown-store.ts`       | Volatile runtime timer state, persisted partially                                                               |
| `stores/session-store.ts`         | Durations, session cycle count, and overrun attribution (shared timer slice)                                    |
| `stores/session-history-store.ts` | Completed sessions, idle intervals, and the pending reflection                                                  |
| `hooks/`                          | Timer lifecycle: interval, start, pause, reset, skip, alerts, notifications, tab throttle prevention, auto sync |
| `components/`                     | Timer display, focus ring, session switcher, button controls, notification status, timer modal                  |
| `utils/`                          | Time calculations, checks, and tracked interval helpers                                                         |

## Conventions

- Route every timer and reflection command through `dispatchTimerCommand()`. The coordinator acquires a Web Lock, persists state, then broadcasts through BroadcastChannel, and falls back to a single tab when either API is unavailable.
- Durations and `sessionCountLimit` live in `session-store.ts`, built on the shared timer slice from `@elixer-focus/shared/timer`. Validate the cycle count with `isValidSessionCountLimit`.
- Volatile runtime fields are excluded from persistence with `partialize`; `timerEndTime` is saved separately so a reload or throttled tab can recover the correct remaining time.
- Completed sessions and idle or overrun time are tracked in `session-history-store.ts`. The reflection modal opens from `lastCompletedSession` and resolves through the coordinator.

## Gotchas

- `usePreventTabThrottling` plays a nearly silent oscillator while the timer runs so the browser does not throttle `setInterval` in a background tab. Without it the end beep and state updates stall.
- `useNotification` sends an OS notification when a session ends. Permission is requested on start, and the `tag` deduplicates notifications.
- The focus ring pulses through the `focus-ring-pulse` CSS class. When pulsing, omit the inline `filter` style (spread it out) so the CSS animation is not blocked.
- A running timer keeps its current duration until the next session. Idle only auto apply lives in the timer settings save flow.

## Related specs

- [0005](../../../../docs/specs/web/0005-idle-session-overrun/index.md): idle and session overrun tracking.
- [0006](../../../../docs/specs/web/0006-focus-sessions-before-long-break.md): focus sessions before a long break.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
