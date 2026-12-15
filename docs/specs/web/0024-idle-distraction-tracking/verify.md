# Verify: idle distraction tracking · spec 0024 · updated 2026-12-15

_Steps derived from spec 0024 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

_The engineer manually reviewed the interface on 2026-12-15. The acceptance checks below remain open until verified._

## UI / manual

- [x] Review the built interface visually at a representative size; the engineer confirms this was done manually on 2026-12-15. → Manual review
- [ ] Load a version 4 history fixture and confirm sessions, intervals, reflection, and reminder progress are preserved; logs start empty and new flags are false. → AC-1
- [ ] Save several preset reasons to one idle interval with separate notes and a blank note; inspect that records have UUIDs, the selected interval ID, null local `userId`, and current timestamps, and blank notes become null. → Value source: Create a reason · AC-2
- [ ] Edit a reason and confirm its label, note, and update timestamp change while its interval link remains; reject duplicate labels and notes over 500 characters. → Value source: Edit a reason · AC-2, AC-3
- [ ] With an open interval, exercise the reminder delay with a valid Sleep Schedule and with no valid plan for the interval start date; test while visible and hidden, then reload or return after closing all tabs and confirm the panel appears without sending while no app page is open. → Value source: Show prompt · AC-4
- [ ] Select a local Journal day containing an idle interval and confirm the row uses the interval timestamps, current time for an open interval, formatted duration, and linked reason labels; check keyboard access and empty states. → Value source: Show Journal interval rows · AC-3, AC-6
- [ ] Confirm the Journal count includes each reason once per interval and includes that interval on every local day it overlaps. → Value source: Show Journal reason count · AC-6
- [ ] Confirm Journal duration splits at local midnight, uses raw idle time, and gives each selected label the full overlap without presenting totals as additive. → Value source: Show Journal reason duration · AC-6
- [ ] Confirm the Profile overview uses retained intervals through now, omits unrecorded labels, and orders by duration, count, then preset order. → Value source: Show Profile reason overview · AC-7
- [ ] Confirm Recent Activity includes idle events among the five newest, orders them by interval start, updates an open duration, shows reason labels but no notes, and explains the empty state. → Value source: Show Recent Activity · AC-7
- [ ] With an idle interval open during a paused countdown, confirm the live Idle title format, active countdown priority, current route title restoration, and no per second announcement. → Value source: Show browser tab title · AC-8
- [ ] Start Focus from the prompt in Pomodoro, Adaptive, and Stopwatch modes; confirm each mode and its settings remain unchanged and the idle interval closes. → Value source: Start Focus from panel · AC-3
- [ ] Confirm the existing notification status explains default, denied, unsupported, and failed permission or delivery states. → Value source: Show notification status · AC-5
- [ ] Reach the reminder while hidden, then hide after it is due while visible; confirm at most one generic notification, no reason text, no retry after failure, and click only focuses the existing app. → Value source: Send browser notification · AC-5, AC-10
- [ ] Force a local storage write failure; confirm the form retains unsaved reasons and notes, shows the error toast, and does not acknowledge the interval. → Value source: Report local write error · AC-9
- [ ] Submit the same reason from two tabs and confirm persistence precedes broadcast, duplicates are rejected, and unsupported coordination warns and falls back to one tab; confirm no account sync or external requests were added. → AC-9, AC-10

## Commands

- [ ] `cd web && npm run test -- --run --maxWorkers=1 src/features/countdown-timer/__tests__/stores/session-history-tracking.test.ts` → migration behavior passes. → AC-1
- [ ] `cd web && npm run test -- --run --maxWorkers=1 src/features/countdown-timer/__tests__/services/timer-coordinator.test.ts` → coordinated writes and reminder transitions pass. → AC-9
- [ ] `cd web && npm run build` → forced typecheck and production build pass.

## Acceptance-criteria coverage

- AC-1 covered by the migration fixture and session history tracking test.
- AC-2 covered by reason creation, editing, batch validation, and duplicate rejection.
- AC-3 covered by the accessible prompt and editor, retrospective edits, and Start Focus action.
- AC-4 covered by awake time, planned sleep, reminder persistence, and acknowledgement checks.
- AC-5 covered by one hidden notification attempt, permission reuse, failure feedback, and click behavior.
- AC-6 covered by Journal interval rows, local day counts, midnight splits, and associated duration.
- AC-7 covered by Profile reason summaries and Recent Activity.
- AC-8 covered by live title, countdown priority, paused timer, and route title restoration.
- AC-9 covered by coordinator writes, duplicate rejection, persistence failure, and single tab fallback.
- AC-10 covered by local only storage and generic notification behavior.