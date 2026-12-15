# Calendar Feature Guidance

Calendar behavior is governed by `docs/specs/web/0007-calendar-planner/index.md`.

The route is `web/src/app/routes/my/Calendar.tsx`. Persisted schedule data lives in `stores/calendar-store.ts`, and recurrence date generation lives in `utils/calendar-recurrence.ts`.

Render the planner with FullCalendar day grid and time grid plugins. Use `RRule` from `rrule` in `utils/calendar-recurrence.ts` to expand recurrence definitions.
Keep the Calendar at its full automatic height. In time grid views, wait for the now indicator position to settle across animation frames, then scroll the document instantly to it.

Send Calendar state changes through `dispatchCalendarCommand()` in `services/calendar-coordinator.ts`. The coordinator serializes writes, persists changes before broadcasting them, and uses single tab behavior when browser coordination APIs are unavailable.

The coordinator also owns Task and Subtask writes from `web/src/features/tasks/`. Keep their storage separate from Calendar data when changing the shared snapshot or persistence.

Use the local date helpers in `utils/calendar-date.ts` for calendar dates. Keep saved occurrence details independent from later task edits, as required by the Calendar spec.

Use `useTimeFormat()` from `@/stores/date` for FullCalendar axis and event formatters and for custom time labels, so Calendar time text follows the saved preference.

Calendar tests live in `__tests__/`. Run focused tests from the repository root with `npm --prefix web run test -- --run <test-file>`.

## Agent skills

- [temporal-date-api](../../../../.agents/skills/temporal-date-api/): `sensei85/skills`, JavaScript date and time design, time zones, daylight saving, and polyfill selection.
- [temporal-api](../../../../.agents/skills/temporal-api/): `blur94/skills`, Temporal types, conversions, arithmetic, and time zones.
- [migrate-to-temporal-api](../../../../.agents/skills/migrate-to-temporal-api/): `umami-creative-gmbh/agent-skills`, migration from `Date` and date libraries to Temporal.

MCP servers: `temporal-cortex/mcp` (recommended)
MCP servers: Tanod `expand_rrule` (recommended)
Declined: `@fullcalendar/react`, `rrule`
Declined: `temporal-polyfill`

_Drafted by /sync from the introducing change, worth a quick human pass._
