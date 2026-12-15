# 0024. Idle distraction tracking

**Date**: 2026-12-15
**Status**: In Progress

## Summary

Users can record preset reasons and short notes on individual idle intervals, then see how often each reason appears and how much idle time is linked to it. The design reuses the existing local session history, Journal, Profile, and timer coordination. Browser notifications can work while an app tab is open and permission is granted, but not after all app tabs close.

## Context

The web app records idle and overrun time as timestamped `TrackedInterval` entries in `session-history-storage`, the local persisted session history. The Journal derives daily idle totals from these intervals, and the Profile feed uses intervals to show session overrun. Idle periods can span route changes, reloads, a hidden tab, or a closed app. Their timestamps, not the current screen, define what happened.

There is no user supplied reason on an idle interval today. The requested review needs to compare repeated labels with idle time while preserving original intervals and local calendar day totals. A label can describe a full interval with more than one selected reason, so per reason duration cannot be treated as a partition of the day’s total.

The current idle reminder appears as a brief in app toast and uses visible awake time. Browser notifications need an open page and permission. The timer coordinator shares interval state among tabs, while the Sleep Schedule supplies planned sleep windows. There is no push service for a fully closed app.

## Requirements

**User stories**:

* As a user, I want to record reasons and optional notes on individual idle intervals so I can identify recurring patterns.
* As a user, I want to compare the count and associated idle time for each reason so I can understand what contributes to high idle time.
* As a user, I want a persistent prompt and a background notification so I can return to the timer while away from the app.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

* **AC-1**: Upgrading `session-history-storage` from version 4 to version 5 initializes `distractionLogs` to an empty list and adds `acknowledged` and `notificationAttempted` flags to reminder progress with a default of `false`. Existing sessions, intervals, reflection state, and reminder progress are preserved. No historical reason is inferred and no interval is rewritten.
* **AC-2**: A `DistractionLog` belongs to one `TrackedInterval` of kind `idle` and has a UUID, interval ID, one fixed reason code, an optional note of at most 500 characters, nullable `userId`, and creation and update timestamps. The fixed labels are Phone or social, Messages or calls, Web browsing, Unexpected interruption, Household task, Task switching, and Low energy. A reason code can appear at most once on an interval. A batch save is atomic, blank notes become null, and invalid or overlong values are rejected.
* **AC-3**: The persistent idle prompt is mounted in the shared app provider and remains available across routes. The prompt and Journal interval rows let a user add several reasons at once to the open interval or any recorded past idle interval. Each reason has its own optional note. Users can edit or remove a reason without changing the interval. The prompt also offers Start Focus; the action starts Focus with the selected timer mode and settings, without changing either, and closes the open interval through the existing timer flow. The prompt and reason editor are keyboard accessible, reason and note controls have accessible labels, and validation errors are linked to their fields. Live time changes are not announced every second.
* **AC-4**: The existing `idleReminderDelay` setting triggers from awake elapsed time even while the app tab is hidden. It defaults to 15 minutes and accepts 5 to 60 minutes in 5 minute steps. Planned sleep is excluded using the current Sleep Schedule rule. If no valid plan exists for the interval start date, elapsed time is counted. When the delay is reached, a nonblocking in app panel remains until a reason is saved, Focus starts, or the panel is dismissed. An unacknowledged panel survives reload and appears when the app returns after all tabs were closed. Saving a reason or dismissing the panel acknowledges both reminder surfaces for that interval.
* **AC-5**: When the delay has passed and the panel is unacknowledged, the app makes at most one OS notification attempt when the tab is hidden. It also makes that attempt if the delay passed while visible and the tab is hidden later. Permission is requested only through the existing timer start flow. If permission is denied, the API is unsupported, or notification creation fails, the in app panel remains available and no retry is made for that interval. When the app is visible, the panel uses the existing `NotificationStatus` to explain permission or delivery problems. Clicking a notification focuses the existing app window but does not start a timer or reopen a closed page. No notification is sent after all app tabs close.
* **AC-6**: The selected Journal day shows each idle interval that overlaps that local date, including its time, duration, and reason labels, with actions to add, edit, or remove reasons. Open intervals end at the current time. The daily reason summary shows occurrence count and associated idle duration per label that has a record, ordered by duration from highest to lowest, then count from highest to lowest, then fixed preset order. It counts one interval for a label on each local day the interval overlaps and splits duration at local midnight. Each selected reason receives the full interval overlap, so totals across labels are not additive. Journal reason durations use raw idle time, not planned awake time. When the selected day has no idle intervals or no logged reasons, show a clear empty state and keep available actions for intervals that do exist.
* **AC-7**: The Profile shows an all time reason overview for labels that have records, with occurrence count and associated idle duration per label, ordered by duration from highest to lowest, then count from highest to lowest, then fixed preset order. It includes open intervals through the current time and does not show note text. Recent Activity includes idle intervals among the five newest events across sessions, tasks, and idle intervals. It orders an idle event by its start time, updates the open interval duration live, and shows its reason labels without notes. When no reason or activity exists, show a clear empty state that includes idle activity as a source.
* **AC-8**: Whenever an idle interval is open, including while a countdown is paused, the browser tab title shows its live elapsed duration and an Idle label using the existing `formatTimeInMinutesAndSeconds` format. An actively running Focus or Break countdown title takes priority. When idle ends without an active timer, the title returns to the current route title; when Focus starts, its timer title takes over. Live time changes are not announced every second.
* **AC-9**: Writes to reasons and reminder progress use the existing timer coordinator, persist before broadcasting to same origin tabs, and enforce the one reason code per interval rule. If Web Locks or BroadcastChannel is unavailable, the app warns and supports one tab only. A failed local write is not reported as saved, retains the unsaved reason selections and notes in the form, and shows the existing error toast. A missing interval or an interval that is not idle cannot receive a reason.
* **AC-10**: Reason records and reminder state remain local to the current browser profile. This feature adds no HTTP endpoint, account sync, server storage, site or app monitoring, analytics, service worker, or closed app push delivery. Notification text does not include reason labels or notes.

## Options considered

### Option 1: Linked reason records in session history

Store one record per selected reason and link it to the existing idle interval. Keep the preset list fixed and derive reports from interval timestamps.

**Pros**:

* Each reason and its note can be edited independently without changing the tracked clock interval.
* Journal and Profile can derive their views from the same interval history.

**Cons**:

* The session history migration and coordinator need to maintain another collection.
* Duration is associated with each selected label, so totals across labels are not additive.

### Option 2: Embed reasons on each idle interval

Store the selected reason list and notes directly inside `TrackedInterval`.

**Pros**:

* An interval and all its reasons are read and written together.
* There is no separate list of linked records.

**Cons**:

* Every interval consumer must accept the expanded shape, even when it only needs time.
* Editing one reason requires replacing nested interval data and coordinating the whole record.

### Option 3: User managed reason catalog

Store reusable user managed reasons and link each idle interval to catalog entries.

**Pros**:

* Users can use their own labels and manage changes to their vocabulary.
* A catalog can keep repeated labels consistent across intervals.

**Cons**:

* Catalog editing, deletion rules, and migration add work not needed for the fixed preset list.
* It introduces another source of state without improving the requested local review.

## Decision

**Chosen option**: Option 1: Linked reason records in session history

Use fixed preset reason codes and a separate local record for each reason, linked to one idle interval. Keep `TrackedInterval` unchanged and derive Journal and Profile summaries from the existing timeline. Use a persistent nonblocking panel for the idle prompt, and reuse the current timer coordinator and browser notification permission flow.

## Rationale

`TrackedInterval` is already the source for idle duration and local day reporting. Separate records keep that clock data stable while allowing each selected reason and its note to be corrected independently. The selected fixed labels do not need a catalog, and the user selected local storage rather than account sync.

The full interval duration is associated with each selected reason because the user chose not to divide an interval among its possible causes. The interface must call this associated time and make clear that labels can overlap. It is not a causal measurement, and totals across reasons must not be presented as a partition of idle time.

## Feature design

**Data model sketch**:

| Record | Key fields and rules |
| --- | --- |
| Existing `TrackedInterval` | Unchanged. `DistractionLog.intervalId` refers to its ID and must point to a record whose `kind` is `idle`. The existing start and end timestamps remain the source of duration and local date. |
| `DistractionLog` | `id: string` UUID; `intervalId: string` required; `reasonCode` required and limited to the seven fixed labels in AC-2; `note: string | null`, maximum 500 characters; `userId: string | null`, always null in this local feature; `createdAt: number` and `updatedAt: number`, epoch milliseconds. Blank notes are stored as null. |
| `IdleReminderProgress` | Existing per interval record with `accumulatedAwakeMilliseconds`, `accountedThrough`, and `reminded`; add `acknowledged: boolean` and `notificationAttempted: boolean`, both defaulting to false. |

One idle interval has zero or more `DistractionLog` records. Each log belongs to exactly one interval. The pair `(intervalId, reasonCode)` is unique. There is no separate reason catalog or relational database foreign key.

Keep `distractionLogs` and reminder progress beside intervals in `session-history-storage`. Increment its current version from 4 to 5. Migration initializes the reason list to empty, preserves existing records and reminder values, and defaults the two new flags to false. Reason records are retained with their idle intervals and can be removed by the user. No interval duration or summary total is stored as a derived value.

**State transitions**:

| Event | Result |
| --- | --- |
| Idle interval opens | Existing interval tracking starts the interval. Reminder progress starts with zero accumulated awake time and false reminder flags. |
| Reminder delay is reached | Set `reminded` to true. Show the persistent nonblocking panel from the shared app provider when the app is visible, including across route changes. If the tab is hidden, make the single notification attempt. |
| Tab becomes hidden after the delay | If the interval is still open and unacknowledged, make one notification attempt and set `notificationAttempted`, including when the API is unavailable or permission is not granted. |
| A reason batch is saved | Persist all new records together and set `acknowledged` to true. Hide the prompt and suppress a later notification. |
| Prompt is dismissed | Set `acknowledged` to true. Do not show the prompt or send a later notification for this interval. |
| Focus starts | Use the existing timer coordinator to close the idle interval and clear its reminder progress. |
| App reloads or returns after all tabs close | Recalculate the open interval against persisted progress. Show a due prompt if it remains unacknowledged. Do not send a notification while no app page is open. |
| Notification is clicked | Focus the existing app window. Starting Focus still requires the separate in app action. |

**API surface**:

There are no HTTP endpoints. Reads use the existing session history state. Writes use the timer coordinator and existing Zustand persistence pattern.

| Local surface | Method | Key inputs | Key outputs | Access | Key errors |
| --- | --- | --- | --- | --- | --- |
| Save reasons | Write | `intervalId`; one or more `{ reasonCode, note }` values | Created logs and acknowledged reminder progress | Current browser profile | Interval missing or not idle; duplicate or invalid label; note over 500 characters; local write failure |
| Edit reason | Write | `logId`; optional `reasonCode` and `note` changes | Updated log with new `updatedAt` | Current browser profile | Log missing; duplicate label for interval; invalid note; local write failure |
| Remove reason | Write | `logId` | Removed log | Current browser profile | Log missing; local write failure |
| Dismiss prompt | Write | Open idle `intervalId` | Acknowledged reminder progress | Current browser profile | Interval is no longer open; local write failure |
| Start Focus from panel | Coordinator command | Existing timer mode and Focus settings | Focus started and idle interval closed | Current browser profile | Timer command failure; single tab behavior when coordination APIs are unavailable |
| Report reminder progress | Coordinator command | `intervalId`, `tabId`, `fromAt`, `toAt` | Persisted awake progress and one prompt or notification event | Current browser profile | Stale interval; coordination APIs unavailable, in which case single tab behavior applies |
| Read Journal day | Read | Selected local day boundaries | Idle interval rows and per reason count and duration | Current browser profile | Invalid date range or unavailable session history |
| Read Profile | Read | Current time | All time reason overview and five newest activity events | Current browser profile | Unavailable session history |
| Show notification status | Read | Current permission and delivery failure state | Existing `NotificationStatus` warning or instructions | Current app page | Status unavailable |
| Send idle notification | Browser notification | Open interval ID, hidden tab state, current permission | One generic notification attempt | Existing browser permission | Unsupported API, permission not granted, or notification creation failure |

The existing timer start action requests notification permission from a user gesture. The idle reminder does not request permission while hidden. All reason changes and prompt acknowledgement persist before the coordinator broadcasts them. If coordination is unavailable, use the existing single tab warning and fallback.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Create a reason | `id`, `intervalId`, `reasonCode`, `note`, `userId`, `createdAt`, and `updatedAt` | UUID generation; selected interval and fixed label list; optional form note; null local `userId`; current wall clock for timestamps |
| Edit a reason | Updated label, note, and timestamp | User input validated against the fixed list and 500 character limit; current wall clock for `updatedAt` |
| Show prompt | Idle elapsed time and panel visibility | Open `TrackedInterval`; existing `idleReminderDelay`, default 15 minutes and valid from 5 to 60 minutes in 5 minute steps; persisted awake progress; current time; planned awake windows from Sleep Schedule and the browser local time zone; shared app provider keeps it available across routes |
| Show Journal interval rows | Start time, end time, formatted duration, and reason labels for the selected date | Idle `TrackedInterval` values overlapping the selected browser local day; an open interval ends at current time; linked `DistractionLog` values provide labels; existing `formatElapsedTime` formats duration |
| Show Journal reason count | Number of idle intervals associated with each label on the selected date | Unique `(intervalId, reasonCode)` records whose idle interval overlaps the selected local day; labels without records are omitted |
| Show Journal reason duration | Formatted associated duration per label | Each linked interval's elapsed overlap with local day boundaries. Every selected label receives that full overlap. `formatElapsedTime` formats the result. |
| Show Profile reason overview | All time count and formatted associated duration per label | All retained idle intervals and linked logs; an open interval ends at current time; labels without records are omitted; `formatElapsedTime` formats duration |
| Show Recent Activity | Event title, detail, timestamp, and ordering | Existing session and task completion times; idle interval start time, current elapsed duration, and linked reason labels; existing `formatElapsedTime` formats duration; merged newest first and limited to five |
| Show browser tab title | Live idle duration and Idle label | Open idle interval start time and current time; existing `formatTimeInMinutesAndSeconds` formats duration. An actively running Focus or Break countdown takes priority; a paused countdown uses the idle interval title. |
| Start Focus from panel | Started timer state | Existing selected timer mode and Focus settings; user action in the panel |
| Show notification status | Permission and delivery feedback | Live `Notification.permission` and notification failure state rendered by the existing `NotificationStatus` component |
| Send browser notification | Generic reminder text and click action | Current tab visibility, live `Notification.permission`, and fixed message copy; clicking focuses the app without starting a timer |
| Report local write error | Error feedback and retained input | Session history persistence result; existing `useErrorToast`; unsaved reason selections and notes remain in the open form |

Journal day boundaries and activity dates use the browser's current local time zone. Daily reason duration uses raw idle time and is split at local midnight. Profile duration uses the full elapsed interval. Both are associated values and may overlap across labels.

**Key invariants**:

* A reason can only refer to an existing idle interval, never an overrun interval.
* An interval has no more than one record for each fixed reason code.
* A batch save is all or nothing. It acknowledges the prompt only after persistence succeeds. A failed write keeps the unsaved form values and shows the existing error toast.
* Editing or deleting a reason never changes an interval or another reason.
* `acknowledged` suppresses both reminder surfaces. `notificationAttempted` prevents a second notification attempt for the same interval, including after a failure.
* Local day duration is the interval overlap with that day. Per reason values are not additive, and no reason proves causation.
* The prompt and editor are keyboard accessible, every reason and note control has a label, and live time values are not announced every second.
* Reason writes use the existing timer coordinator, which persists before broadcasting. Browsers without Web Locks or BroadcastChannel have only single tab guarantees.
* No reason, note, or interval is sent to a server or third party.

**Security model**:

Reason labels, optional notes, and reminder progress are personal data in local browser storage. The records are readable by same origin app code and are not encrypted at rest. There is no account authorization, server access, cross device sync, or analytics. Browser notification text is generic and does not expose a reason or note. The user grants notification permission through the existing timer start flow. The feature does not monitor websites or other apps and does not introduce a regulated data claim.

**Configuration required**:

None. No new environment variables, credentials, or third party services are needed.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

* Migration: upgrade version 4 data and verify sessions, intervals, reflections, and existing progress are preserved, the reason list is empty, and new flags are false, verifies **AC-1**.
* Capture: save several preset reasons with separate notes to an open interval, edit one, remove another, start Focus without changing timer settings, and verify a duplicate label or overlong note is rejected without a partial save, verifies **AC-2**, **AC-3**, **AC-9**.
* Journal: annotate a past interval, then verify daily rows, counts, duration formatting and ordering, an open interval through now, correct splitting across local midnight, empty states, and keyboard access, verifies **AC-3**, **AC-6**.
* Profile: verify all time reason counts and associated durations, labels without notes in Recent Activity, five newest events, a live open idle duration, and empty states, verifies **AC-7**.
* Reminder lifecycle: verify planned sleep is excluded, hidden time counts, missing plans count elapsed time, the nonblocking panel survives reload, Focus closes the interval, and dismissal suppresses both panel and notification, verifies **AC-4**.
* Notification: verify one notification at the hidden threshold or first later hide, timer start permission reuse, click to focus without starting, and in app fallback with visible status and no retry when denied, unsupported, or failed, verifies **AC-5**, **AC-10**.
* Browser title: verify the open idle duration uses the existing time format, updates during a paused countdown, is not announced every second, and returns to the route title when idle ends without a timer, verifies **AC-8**.
* Coordination and storage: submit the same reason from two tabs, verify no duplicate, verify persist before broadcast, single tab warning without coordination APIs, and retained unsaved values plus error feedback after a failed write, verifies **AC-1**, **AC-2**, **AC-9**.

## Build plan

Follow the Skateboard approach by first shipping a usable capture and selected day review loop, then extending it to the Profile and background reminders. The versioned store and coordinator are foundations, not a shippable slice by themselves.

1. Add the version 5 session history migration, `DistractionLog` types, fixed reason validation, atomic add, edit, and delete actions, and the two reminder progress flags. Route writes through the existing coordinator and preserve all interval data, satisfies **AC-1**, **AC-2**, **AC-9**.
2. Build the persistent nonblocking in app panel in the shared provider and Journal interval rows. Add the accessible batch reason editor, prompt acknowledgement, Start Focus action, retrospective edits, selected day reason count and duration summary, and empty states. This is the first usable end to end capture and review loop, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-6**, **AC-9**.
3. Add the all time Profile reason overview, idle entries in Recent Activity, and live idle browser title while preserving the existing five event limit, existing time formats, and Focus or Break title behavior, satisfies **AC-7**, **AC-8**.
4. Extend reminder accounting to hidden awake time, add one hidden tab notification attempt using the existing permission flow, reuse `NotificationStatus`, and handle dismissal, reload, closed app return, and notification failure without adding push infrastructure, satisfies **AC-4**, **AC-5**, **AC-10**.
5. Verify migration, local day boundaries, overlapping reason duration, open intervals, multi tab duplicate writes, unsupported coordination, denied notification permission, and local storage failure, satisfies **AC-1**, **AC-2**, **AC-5**, **AC-6**, **AC-9**, **AC-10**.

## Consequences

**Positive**:

* Users can connect their own words to the exact idle periods they already track.
* Journal and Profile derive summaries from one local timeline without rewriting interval history.
* The persistent prompt and browser notification reuse timer settings and permission behavior.

**Negative / tradeoffs**:

* Associated duration is non additive across reasons and does not prove that a label caused the full interval.
* Browser notifications need permission and an open app page. Browser throttling can delay them, and no notification can be sent after all tabs close.
* Local storage is not encrypted and clearing browser data removes these records. They do not sync across devices.
* The versioned session history, coordinator, reminder state, and several UI surfaces need coordinated tests.

**Neutral**:

* The migration adds a reason list and reminder flags while preserving existing intervals.
* The seven preset labels are fixed. User managed labels remain outside this feature.
* Existing account sync does not include idle intervals or these reason records.

## Follow-up

* Design account sync for idle intervals and their linked reason records together before sending either to a server.