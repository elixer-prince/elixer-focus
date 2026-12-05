# Time Format Settings

## Overview

Settings page for choosing the app wide time display format. Users can select between 12 hour (AM/PM) and 24 hour formats. The choice is saved automatically and applied across all time displays including the navbar clock, timer, session history, and journal entries.

## Key files

| File                                                | Owns                                             |
| --------------------------------------------------- | ------------------------------------------------ |
| `Index.tsx`                                         | Page shell with radio selection and live preview |
| `components/TimeFormatContainer.tsx`                | Radio button group for format selection          |
| `components/__tests__/TimeFormatContainer.test.tsx` | Component tests                                  |

## Conventions

- Time format is stored in the date store (`web/src/stores/date.ts`) as a `TimeFormat` type (`"12h" | "24h"`).
- The date store uses `partialize` to persist only the `timeFormat` field, not the volatile `currentTime`.
- Changing the format immediately updates `currentTime` via the `setTimeFormat` action.
- The Navbar clock and any component using `useCurrentTime` automatically reflect the selected format.
- No explicit Save button needed; the change applies and persists on selection.

## Gotchas

- The `timeFormatPatterns` object in the date store maps each format to its dayjs pattern.
- Default is `12h` (AM/PM) to match user expectations.
- Tests mock `dayjs` and verify both the store behavior and component rendering.

_Drafted by /sync from the introducing change, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
