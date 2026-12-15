# Journal

## Overview

Daily writing space: a Markdown entry per day, session stats, a focus time chart, calendar navigation, quick notes, a streak counter, and the session reflection modal that opens when a focus session completes.

## Key files

| File                              | Owns                                                  |
| --------------------------------- | ----------------------------------------------------- |
| `stores/journal-store.ts`         | Entries and notes, persisted with immer and IndexedDB |
| `types/journal.ts`                | `DailyEntry`, `JournalNote`, and note types           |
| `components/DailyEntry/Index.tsx` | Daily entry view, stats, and the Markdown editor      |
| `components/Calendar/Index.tsx`   | Month calendar with day marking and navigation        |
| `components/Chart/Index.tsx`      | Focus time bar chart                                  |
| `components/Notes/Index.tsx`      | Quick note creation and editing                       |
| `components/SessionReflection/`   | Reflection modal shown after a session                |
| `components/Streak/Index.tsx`     | Focus streak counter                                  |

## Conventions

- Entries are keyed by a `yyyy-MM-dd` date string. Notes belong to a daily entry and carry a `noteType` of `quick` or `reflection`.
- Reflection notes dedupe by `sessionId`, so resolving the same session twice updates rather than duplicates.
- Notes and session reflections may include an optional emoji, persisted as `JournalNote` metadata.
- The Journal calendar marks dates with entry or note content and completed Focus sessions separately; show both markers when a date has both, using distinct theme-aware colors and a legend.
- `components/DailyEntry/IdleIntervals.tsx` shows idle intervals overlapping the selected local day and their linked distraction reasons. Split durations at local midnight, and treat each selected reason as associated with the full interval overlap rather than as an additive share.
- Journal persistence migrates the old `journal-storage` localStorage record to IndexedDB; keep the app and account sync gated until hydration finishes.
- If IndexedDB is unavailable, the storage adapter falls back to localStorage and reports the reduced storage capacity or save failure to the user.
- The Markdown editor is `@atomic-editor/editor`, controlled through `markdownSource` and `onMarkdownChange`. Pass a `documentId` that changes with the date to force a remount when switching days.
- The streak comes from `calculateFocusSessionStreak` over session history, anchored on today or yesterday.

## Gotchas

- The reflection note is written by the timer coordinator's `resolve-reflection` command, not by the modal directly. The modal only dispatches the command, so reflection saving stays consistent across tabs.
- `SessionReflection` stays mounted between sessions (it returns `null` when closed), so its local mood and image state would leak into the next session. A `useEffect` keyed on `session?.id` resets them; keep new per session local state in that reset.
- Backdrop clicks do not resolve or skip a reflection; keep drafts intact until the user chooses an explicit action.
- The chart registers Chart.js scales and elements on import and reads theme colors from CSS variables, so it follows the active theme.

## Related specs

- [0003](../../../../docs/specs/web/0003-journal.md): journal.
- [0024](../../../../docs/specs/web/0024-idle-distraction-tracking/index.md): idle interval reason capture and daily summaries.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
