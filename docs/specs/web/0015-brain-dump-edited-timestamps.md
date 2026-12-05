# 0015. Brain dump edited timestamps

**Date**: 2026-12-04
**Status**: Accepted

## Summary

The Brain dump cards show only a creation time, so after you edit a thought nothing on the card changes and the edit feels invisible. This adds a small "Edited" badge that shows how long ago the thought was last edited (for example "Edited 2m ago") and ages as time passes. The created time stays visible, and hovering either time reveals the exact date and time. No data or storage changes are needed, because the thought already stores both a created and an updated timestamp.

## Context

A `BrainDumpThought` already stores `createdAt` and `updatedAt` (epoch milliseconds). Editing updates `updatedAt` and leaves `createdAt` unchanged, and the list is ordered by `updatedAt` descending (spec 0009). The card, however, renders only `formatRelativeTime(thought.createdAt)` in view mode, so the visible time never changes when you edit. The one second ticker added earlier only makes that creation label advance over wall time, which does not show that an edit happened.

Spec 0009 deliberately deferred any edited cue to a separate feature ("an edited marker when `updatedAt` is newer than `createdAt`... This is a separate feature"). This spec is that feature. The goal is a clear, low noise signal that a thought was edited and how recently, without adding a second timestamp line or changing the data model.

## Requirements

**User stories**:

- As a user, I want to see that a thought was edited and how long ago, so I can tell fresh edits from older captures.
- As a user, I want the exact date and time available on hover, so the relative label stays short but precise.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: In view mode, each card shows the created time as relative text (for example `just now`, `5m ago`), and hovering it reveals the exact created date and time.
- **AC-2**: When a thought has been edited (`updatedAt` is newer than `createdAt`), the card shows an `Edited` badge whose relative time reflects `updatedAt` (for example `Edited 2m ago`) and ages as real time passes; hovering it reveals the exact edited date and time.
- **AC-3**: A thought that was never edited (`updatedAt` equals `createdAt`) shows no `Edited` badge.
- **AC-4**: While the inline editor is open, its header shows the created time, not the edited time.
- **AC-5**: The created time, the edited badge, and both hover values are accessible: each time is a `time` element with a machine readable `datetime`, the badge text is readable by assistive technology, and the exact values are available to keyboard and screen reader users (not hover only for AT).

## Options considered

### Option 1: Edited badge that folds in the edited time

Show the created time always, plus one dynamic `Edited <relative>` badge when the thought has been edited, aging via the existing ticker, with the exact edited date on hover.

**Pros**:
- One compact signal, no second timestamp line.
- Reuses the existing ticker and the existing `updatedAt` field, no data change.
- Answers both "was this edited" and "how long ago" at once.

**Cons**:
- The badge text changes over time, so it needs the ticker to stay current.

### Option 2: Separate created and edited date lines

Always show a created line and, once edited, a second edited line, each with its own relative time.

**Pros**:
- Both timestamps are always explicit and labeled.

**Cons**:
- Adds a second line to every edited card, more visual noise for a small inbox.
- The engineer rejected this in favor of the badge.

### Option 3: Edited marker only, no edited time

Show a static `Edited` tag with no relative time.

**Pros**:
- Simplest possible signal.

**Cons**:
- Does not tell you how recent the edit was, which is the useful part.

## Decision

**Chosen option**: Option 1: Edited badge that folds in the edited time

Show the created time always, and when `updatedAt` is newer than `createdAt` show one `Edited <relative>` badge that ages via the existing one second ticker, with exact date and time on hover for both values.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`) · `web-design-guidelines` (`vercel-labs/agent-skills`, `.agents/skills/web-design-guidelines/`)

## Rationale

The inbox is intentionally low noise, so a second timestamp line (Option 2) works against that, and a marker with no time (Option 3) drops the most useful detail. Folding the edited time into one badge (Option 1) gives the signal and the recency in a single compact element, reusing the `updatedAt` value already on the record and the ticker already on the page, so there is no data model or storage change and no migration. Hover keeps the relative text short while keeping the exact value available.

## Feature design

**Data model sketch**:

No change. `BrainDumpThought` already has `createdAt: number` and `updatedAt: number` (epoch milliseconds). The badge is derived from `updatedAt` versus `createdAt`; nothing is persisted.

**State transitions**:

| Current state | Event | Result |
| --- | --- | --- |
| Never edited (`updatedAt === createdAt`) | Render | Show created time only, no badge. |
| Edited (`updatedAt > createdAt`) | Render | Show created time and an `Edited <relative>` badge based on `updatedAt`. |
| Any | One second passes | The existing ticker re-renders, so both relative labels recompute. |
| Editing (inline editor open) | Render | Header shows the created time only. |

**API surface**:

No change. Reads come from the feature store; there are no HTTP endpoints. The badge is derived in the card from fields already in the store.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Show created time | Created relative label | `formatRelativeTime(createdAt)` |
| Show created time | Exact created date and time (hover and AT) | `createdAt` formatted with the browser locale (`Intl.DateTimeFormat`) |
| Show edited badge | Badge relative time | `formatRelativeTime(updatedAt)` |
| Show edited badge | Exact edited date and time (hover and AT) | `updatedAt` formatted with the browser locale (`Intl.DateTimeFormat`) |
| Show edited badge | Whether to show the badge | `updatedAt > createdAt` |
| Age the labels | Re-render tick | The existing one second `now` ticker on the page (`Date.now()` interval) |
| Editor header | Time shown while editing | `createdAt` |

**Key invariants**:

- The badge appears if and only if `updatedAt` is strictly greater than `createdAt`.
- `createdAt` is always shown in view mode; the badge never replaces it.
- The relative labels are derived, never stored, and recompute on each ticker render.
- The editor header always uses `createdAt`.

**Security model**:

No change. Thoughts stay private to the current browser profile, no account or server is involved, and no new data leaves the browser.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- View an unedited thought: created relative time shows, no badge, hover title present, verifies **AC-1**, **AC-3**, **AC-5**.
- Edit a thought, then view it: an `Edited just now` badge appears, created time still shows, verifies **AC-2**, **AC-4**.
- Advance the ticker on an edited thought: the badge relative time ages (for example `Edited 2m ago`), verifies **AC-2**.
- Open the inline editor: the header shows the created time, verifies **AC-4**.
- Accessibility pass: each time is a `time` element with `datetime`, the badge text is reachable without hover, verifies **AC-5**.

## Build plan

Follow the Skateboard approach: ship the smallest visible win first (the created time with an exact hover value), then add the edited badge on top. No schema or storage task is needed.

1. In `ThoughtCard` view mode, render the created time as relative text wrapped in a `time` element with a `datetime` attribute and an exact date and time hover title. Satisfies **AC-1**, **AC-5**.
2. Add the `Edited <relative>` badge, shown only when `updatedAt > createdAt`, using `formatRelativeTime(updatedAt)` so it ages via the existing ticker, with an exact edited date and time hover title. Satisfies **AC-2**, **AC-3**, **AC-5**.
3. Confirm the inline editor header keeps showing the created time. Satisfies **AC-4**.
4. Add component tests in `__tests__/components/` for the created label and hover value, the badge appearing and aging, no badge when unedited, and the editor header using created time. Satisfies **AC-1** through **AC-5**.

## Consequences

**Positive**:

- An edit is now visible at a glance, with recency, and no extra timestamp line.
- No data model, storage, or migration change.

**Negative / tradeoffs**:

- The badge text changes over time, so it relies on the ticker to stay accurate.
- Hover only reveals the exact value for mouse users; the exact value must also be exposed to assistive tech (covered by AC-5) rather than hover alone.

**Neutral**:

- Reuses the existing `formatRelativeTime` helper and the page ticker, so no new dependencies.
- Spec 0009's Follow-up item for an edited marker is satisfied by this feature.

## Follow-up

- [ ] When account sync is designed (spec 0009 follow-up), revisit whether edited timestamps should sync across devices.
- [ ] If the badge proves too noisy in real use, consider showing it only for edits made in the last day.