# 0021. Calendar timeline indicators

**Date**: 2026-12-15
**Status**: In Progress

## Summary

This spec adds a countdown to planned bedtime and duration labels for open time between scheduled tasks in Calendar. It derives both values from existing local data and uses the current recurrence materializer to include overnight tasks from the preceding date. The wider visual redesign for Tasks, the timer, and Calendar remains a later decision.

## Context

> ⚠️ Premise note: The original feature covers redesign work across task management, the timer, and Calendar. You chose to design the Calendar timeline indicators first and defer the shared visual redesign, so this spec covers only the Calendar slice.

Calendar has Day, Multi-Day, Week, and Month views. The time grid views show scheduled task intervals, planned sleep events, the awake progress rail, and the current time line. Scheduled occurrences own their date and time details, while Sleep Schedule owns planned bedtime settings.

Calendar does not currently show the time remaining until planned bedtime or the duration of open gaps between scheduled tasks. These values need to reflect the existing schedule as it changes, without changing task completion, timer behavior, or Sleep Schedule settings. The current recurrence materializer saves occurrences for the visible date range, so time grid ranges need to include one preceding date to account for overnight recurring tasks.

## Requirements

**User stories**:

- As a person using Elixer Focus, I want to see how long remains until planned bedtime and how much time is open between scheduled tasks so I can understand the shape of my day.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: Calendar selects the earliest canonical planned Go to Bed event strictly after current local time. At or after that event, the target becomes the next planned Go to Bed event. This uses valid Sleep Schedule settings and the browser's current local time zone, including automatic and overridden bedtimes. The countdown rounds up to whole minutes, uses the existing Calendar duration format, refreshes once per minute, and updates when Sleep Schedule settings change. If no valid schedule or wake time exists, Calendar shows no countdown.
- **AC-2**: Day, Multi-Day, and Week show the countdown when today's local date is in the visible range. Place it beside the target Go to Bed marker when that event is visible. If the target event is outside the visible range, show the countdown in the existing planner header, outside the existing live status text. Hide the countdown when today's date is not visible and in Month view. The countdown remains accessible text and does not announce each minute change automatically.
- **AC-3**: Day, Multi-Day, and Week show a duration for every positive gap between occupied scheduled task intervals on the same local date. Use valid timed occurrences, include completed occurrences, exclude skipped occurrences, and include the local date portion of occurrences that cross midnight. For the first visible date, include occurrences that begin on the preceding local date and intersect it. Extend the existing recurrence materialization range by one local date so those occurrences are available. The existing one to 1440 minute occurrence duration limit makes one preceding date sufficient. Merge overlapping or touching intervals before finding gaps. Do not show time before the first task, after the last task, or across local midnight. Calculate gaps from task intervals only, without removing planned sleep time.
- **AC-4**: Place gap durations inside their timeline gaps and format them with the existing Calendar duration formatter. Keep every positive gap represented. If a gap is too short for readable text, use a compact marker and expose its duration on hover or keyboard focus without covering task blocks. Month view has no gap labels.
- **AC-5**: Invalid occurrence intervals are excluded from gap calculations without changing their saved data or suppressing valid gaps on the same date. Calendar keeps its existing task, timer, sleep, current time line, and progress rail behavior. The indicators use existing theme and responsive conventions and add no stored indicator values, new coordinator command, HTTP endpoint, account rule, or configuration.

## Options considered

### Option 1: Derive indicators from existing local data

Calculate the countdown and task gaps from the current Sleep Schedule settings, scheduled occurrences, and local time whenever Calendar needs to render them.

**Pros**:

- Uses the existing source of truth for both sleep and task times.
- Needs no migration, stale value cleanup, or new server boundary.
- Responds to schedule changes and the existing minute time refresh.

**Cons**:

- The visible values must be recalculated as time and schedule data change.
- A very short gap needs a compact marker rather than a full visible label.

### Option 2: Persist per date indicator snapshots

Save calculated bedtime countdown and gap values alongside Calendar data, then refresh the saved values when inputs change.

**Pros**:

- Values could be read without recalculating the schedule intervals.
- Saved summaries could be reused by more than one view.

**Cons**:

- A countdown becomes stale as time passes unless it is continually rewritten.
- Every task or sleep setting change would need reliable invalidation and migration rules.
- It duplicates values already derivable from existing records.

### Option 3: Calculate indicators through a server endpoint

Send Calendar schedule data to a backend endpoint and return the countdown and gaps from the server.

**Pros**:

- A server could later provide a shared calculation for multiple clients.
- Calculation rules would be centralized outside the page.

**Cons**:

- The current Calendar and Sleep Schedule data are local to the browser profile.
- This adds a network dependency, endpoint, and account boundary for two display values.
- It would not make the local schedule available across devices by itself.

## Decision

**Chosen option**: Option 1: Derive indicators from existing local data

Use the existing Calendar and Sleep Schedule stores and date calculations to derive the values when the time grid renders. Keep the existing visual system and limit this spec to the two Calendar timeline indicators.

## Rationale

The Calendar already holds scheduled occurrence intervals, and Sleep Schedule already calculates planned bedtime in the browser's current time zone. Reusing these sources keeps the indicators aligned with the visible plan and avoids a second copy of schedule data.

The values are inexpensive to calculate for the visible dates. Persisting them would create invalidation work, while a server endpoint would introduce infrastructure without a server owned schedule to calculate. The compact gap fallback preserves every positive gap without placing text over neighboring tasks.

## Feature design

**Data model sketch**:

| Entity | Key and fields used | Relationships and constraints |
| --- | --- | --- |
| Existing `SleepScheduleSettings` | Existing browser profile singleton. Use `wakeTime`, `targetSleepDurationMinutes`, and `bedTimeOverride`. | Sleep Schedule remains the only owner. Calculated bedtime is not stored. |
| Existing `ScheduledOccurrence` | Existing `id`, `date`, optional `startTime` and `durationMinutes`, `isSkipped`, and `isCompleted`. | Each occurrence keeps its existing Task relationship. Completed occurrences occupy time. Skipped occurrences do not. The existing recurrence materializer may save occurrences for one local date before the visible range. |
| Transient Calendar timeline values | Countdown target bedtime and remaining minutes; gap date, start, end, and duration. | Derived from the existing settings, occurrence intervals, visible date range, and current local time. Not persisted and has no key or foreign key. |

No new entity, field, relationship, index, migration, or retention rule is introduced. Use the existing occurrence interval helper, including its current validation and duration fallback. The existing recurrence materialization command covers one additional local date before the visible range for time grid views.

**API surface**:

There are no new HTTP endpoints or coordinator commands. Calendar reads the existing local stores and derives the display values in the web client. The existing recurrence materializer saves ordinary occurrence snapshots for one local date before the visible time grid range.

| Local surface | Method | Key inputs | Key outputs | Access | Key errors |
| --- | --- | --- | --- | --- | --- |
| Sleep Schedule settings | Read | Current local date, current time, existing settings | Next valid planned bedtime and remaining whole minutes | Current browser profile | Missing or invalid settings produce no countdown |
| Scheduled occurrences | Read and materialize | Existing occurrence records and time grid date range, starting one local date earlier | Valid occupied intervals and positive daily gaps | Current browser profile | Invalid intervals are excluded; skipped occurrences are excluded; existing coordinator write errors remain unchanged |
| Calendar timeline | Read and render | Current time, selected view, visible date range, derived values | Countdown by the visible target event or planner header, and gap markers in time grids | Existing Calendar page | No new error path; existing store behavior remains authoritative |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Choose the bedtime target | Earliest future planned bed event | `getPlannedSleepEvents` for today through the next local date, filtered to bed events strictly after Calendar's current time |
| Calculate remaining time | Whole minutes until the target | Target bed event timestamp and current local time from Calendar, rounded up to the next whole minute |
| Decide countdown visibility | Visible date column or header fallback | Current local date, Calendar view, and existing visible date range |
| Build task intervals | Start and end timestamps for each scheduled task | `ScheduledOccurrence` date, start time, duration, and existing `getOccurrenceTimeRange` helper. The existing recurrence materializer includes one prior local date for time grid views. |
| Find daily gaps | Positive duration between occupied spans | Valid non skipped task intervals clipped to each local date and merged when they overlap or touch |
| Format displayed durations | Human readable duration text | Existing Calendar `formatDuration` helper |
| Handle short gaps | Compact marker and full duration on hover or keyboard focus | Derived gap duration and existing accessible Calendar UI conventions |

**Key invariants**:

- Sleep Schedule remains the only source of planned bedtime. Actual sleep records do not change the countdown target.
- The browser's current local time zone supplies local dates and planned event dates through `formatLocalDate` and `getLocalDayRange`, following the existing Sleep Schedule rules for overrides and daylight saving time.
- At or after the target bed event, the next target is the next canonical planned bed event. A missing or invalid schedule produces no countdown.
- The countdown updates at the existing one minute cadence and does not use a live region for automatic announcements.
- Show the countdown only when today's date is visible in a Day, Multi-Day, or Week time grid. Use the target event when visible and the planner header when that target date is outside the visible range. Keep the header value outside the existing live status text. Month has no countdown.
- A task interval comes from its scheduled occurrence, not its Task due date or default duration. A completed occurrence still occupies its planned interval. A skipped occurrence does not.
- Include an overnight occurrence's actual interval segment on each local date it overlaps. Never create a gap spanning local midnight.
- Merge overlapping or touching task intervals before calculating gaps. Only positive time between resulting occupied spans is a gap.
- Do not create labels before the first occupied span or after the last one. Planned sleep time does not remove time from a task gap.
- Invalid task intervals do not change stored data and do not prevent valid gaps on the same date from appearing.
- Every positive gap remains represented. A compact marker with an accessible duration is used when the gap cannot contain readable text.
- The indicators use text so color is not the only way they communicate information. They do not change task actions or task completion, skip, timer, sleep record, current time line, or progress rail behavior. The existing recurrence materializer uses its current command, snapshot rules, and model, with the time grid range extended by one local date.

**Security model**:

The indicators read the same private local browser profile data as Calendar and Sleep Schedule. They add no account access, server request, external service, or new handling of sleep records. The existing local storage privacy limits remain unchanged; this is not a clinical feature.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Configure a valid automatic bedtime and an override, including a planned event that falls on the next local date, then confirm the earliest future planned bed event is the target and the displayed remaining time rounds up and refreshes once per minute. Change the settings and confirm the target updates. Verifies **AC-1**.
- Test the instant bedtime is reached and confirm the target rolls to tomorrow. Confirm the marker is used when visible, the header is used when the target date is outside the visible range, and the countdown is absent when today is not visible or Month is selected. Verifies **AC-1** and **AC-2**.
- Remove or invalidate the wake schedule and confirm no countdown appears while Calendar remains usable. Verifies **AC-1** and **AC-5**.
- Create consecutive tasks with a positive gap, completed tasks, a skipped occurrence, an overnight one time occurrence, an overnight recurring occurrence that starts before the visible range, overlapping tasks, and a task during planned sleep. Confirm the existing recurrence materializer supplies the preceding date, only positive same date gaps between merged task spans are represented, and there are no gaps before the first or after the last task or across midnight. Confirm planned sleep does not remove task time. Verifies **AC-3**.
- Create an invalid occurrence interval alongside valid tasks and confirm it is ignored without changing saved data or hiding valid gaps. Confirm Day, Multi-Day, and Week show labels and Month does not. Verifies **AC-3**, **AC-4**, and **AC-5**.
- Use a gap too short for readable text and confirm its marker does not cover task blocks, its duration is available on hover and keyboard focus, and the countdown is accessible without automatic minute announcements. Verifies **AC-2** and **AC-4**.
- Confirm the feature adds no indicator fields, new coordinator command, HTTP request, account rule, or configuration. Confirm the preceding date's ordinary recurrence snapshots use the existing coordinator and that task, timer, sleep rail, and current time line behavior remains unchanged. Verifies **AC-5**.

## Build plan

Follow the Skateboard approach by deriving the two values from existing data first, then adding them to the Calendar time grid without changing the schedule model.

1. Add and test the pure Calendar projections by reusing `getPlannedSleepEvents`, `getLocalDayRange`, and `getOccurrenceTimeRange`. Extend the existing time grid recurrence materialization range by one preceding local date. Cover future bedtime selection, interval clipping, overlap merging, skipped items, invalid intervals, and overnight occurrences. No migration is needed. Satisfies **AC-1** and **AC-3**.
2. Render the countdown in the existing Calendar time grid, including its minute refresh, next day rollover, target marker placement, header fallback, and no schedule state. Satisfies **AC-1**, **AC-2**, and **AC-5**.
3. Render gap durations inside Day, Multi-Day, and Week gaps, including the compact accessible fallback for short gaps. Add focused regression coverage for Month and existing task, timer, sleep rail, and current time line behavior. Satisfies **AC-3**, **AC-4**, and **AC-5**.

## Consequences

**Positive**:

- Calendar makes planned bedtime and open task time visible without creating another schedule source.
- Settings and occurrence changes remain immediately reflected in derived values.
- The existing Calendar and Sleep Schedule models and coordinator command remain unchanged. The recurrence materializer saves ordinary snapshots for one additional prior local date in time grid views.

**Negative / tradeoffs**:

- The values are recalculated as time or schedule data changes rather than read from saved summaries.
- Time grid views may materialize scheduled occurrences for one additional prior local date so overnight recurrences can be represented at the start of the visible range.
- Very short gaps need a compact marker and interaction to expose the full duration.
- The countdown uses the browser's current local time zone and remains local to the browser profile.

**Neutral**:

- The current Calendar visual system remains in place. This spec does not redesign the shared task drawer or timer dashboard.
- No schema migration, new coordinator command, server endpoint, feature flag, or new package is needed.

## Follow-up

- [ ] When ready, run a separate architect pass for the broader visual redesign across task management, the timer, and Calendar.