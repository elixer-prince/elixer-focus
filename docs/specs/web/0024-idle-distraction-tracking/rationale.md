# 0024 · Idle distraction tracking · Rationale

## Context

The web app records idle and overrun time as timestamped `TrackedInterval` entries in `session-history-storage`, the local persisted session history. The Journal derives daily idle totals from these intervals, and the Profile feed uses intervals to show session overrun. Idle periods can span route changes, reloads, a hidden tab, or a closed app. Their timestamps, not the current screen, define what happened.

There is no user supplied reason on an idle interval today. The requested review needs to compare repeated labels with idle time while preserving original intervals and local calendar day totals. A label can describe a full interval with more than one selected reason, so per reason duration cannot be treated as a partition of the day’s total.

The current idle reminder appears as a brief in app toast and uses visible awake time. Browser notifications need an open page and permission. The timer coordinator shares interval state among tabs, while the Sleep Schedule supplies planned sleep windows. There is no push service for a fully closed app.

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

## Rationale

`TrackedInterval` is already the source for idle duration and local day reporting. Separate records keep that clock data stable while allowing each selected reason and its note to be corrected independently. The selected fixed labels do not need a catalog, and the user selected local storage rather than account sync.

The full interval duration is associated with each selected reason because the user chose not to divide an interval among its possible causes. The interface must call this associated time and make clear that labels can overlap. It is not a causal measurement, and totals across reasons must not be presented as a partition of idle time.