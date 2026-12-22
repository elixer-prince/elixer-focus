# Journal

## Overview

Daily writing space: a Markdown entry per day, session stats and time totals, a weekly Focus, Break, and Idle chart, calendar navigation, quick notes, a streak counter, and the session reflection modal that opens when a focus session completes.

## Key files

| File                                      | Owns                                                 |
| ----------------------------------------- | ---------------------------------------------------- |
| `stores/journal-store.ts`                 | Entries and notes, persisted with immer in IndexedDB |
| `types/journal.ts`                        | `DailyEntry`, `JournalNote`, and note types          |
| `components/DailyEntry/Index.tsx`         | Daily entry view, stats, and the Markdown editor     |
| `components/DailyEntry/IdleIntervals.tsx` | Daily idle interval history and linked reasons       |
| `components/Calendar/Index.tsx`           | Month calendar with day marking and navigation       |
| `components/Chart/Index.tsx`              | Weekly Focus, Break, and Idle chart                  |
| `utils/journal-time-totals.ts`            | Daily Focus, Break, and capped Idle totals           |
| `components/Notes/Index.tsx`              | Quick note creation and editing                      |
| `components/SessionReflection/`           | Reflection modal shown after a session               |
| `components/Streak/Index.tsx`             | Focus streak counter                                 |

## Conventions

- Entries are keyed by a `yyyy-MM-dd` date string. Notes belong to a daily entry and carry a `noteType` of `quick` or `reflection`.
- The store uses `createIndexedDbStorage()` to migrate existing `journal-storage` data from localStorage and fall back when IndexedDB is unavailable. Preserve its storage issue reporting.
- Reflection notes dedupe by `sessionId`, so resolving the same session twice updates rather than duplicates.
- Notes and session reflections may include an optional emoji, persisted as `JournalNote` metadata.
- The Markdown editor is `@atomic-editor/editor`, controlled through `markdownSource` and `onMarkdownChange`. Pass a `documentId` that changes with the date to force a remount when switching days.
- Keep Markdown keyboard shortcuts in the editable daily entry's CodeMirror keymap; do not attach them to the read only preview, quick notes, or reflections.
- The read only preview hides Markdown comments, including comment only lines and their surrounding blank lines. Keep the saved Markdown and edit mode unchanged, and preserve comment markers inside code.
- Double clicking the read only preview enters editing only. When comments are hidden, map the clicked preview text to its Markdown source offset and keep the caret visible after the transition.
- Obsidian `%%...%%` comments use the `cm-obsidian-comment` CodeMirror decoration for muted italic styling, and code ranges are excluded.
- The streak comes from `calculateFocusSessionStreak` over session history, anchored on today or yesterday.
- Daily stats and the weekly chart use `getJournalTimeTotalsForRange()` to include overruns and cap combined totals at 24 hours or the shorter local day duration, allocating time to Focus first, then Break, then Idle.
- When the daily display budget reduces a category, show the capped totals notice in daily stats and the weekly chart, identify affected weekdays, and explain that the displayed category split may not match the original time allocation.
- Idle interval history reads tracked intervals and local distraction logs from the countdown session history store. Reason durations may overlap and are not a split of idle time.
- Keep Focus Stats and Idle Intervals collapsed by default, and render Idle Intervals below the Journal entry text.

## Gotchas

- The reflection note is written by the timer coordinator's `resolve-reflection` command, not by the modal directly. The modal only dispatches the command, so reflection saving stays consistent across tabs.
- `SessionReflection` stays mounted between sessions (it returns `null` when closed), so its local mood and image state would leak into the next session. A `useEffect` keyed on `session?.id` resets them; keep new per session local state in that reset.
- The chart registers Chart.js scales and elements on import and reads theme colors from CSS variables, so it follows the active theme.

## Related specs

- [0003](../../../../docs/specs/web/0003-journal.md): journal.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
