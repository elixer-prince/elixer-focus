# Tasks Feature Guidance

## Overview

The Tasks feature owns the shared task drawer, task data and actions, nested checklists, due dates, and the completed task archive. The timer Home and Calendar pages host its entry points, while Calendar scheduling remains a separate state managed by the Calendar coordinator.

## Key files

| File                                                           | Owns                                                                                |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `components/TaskDrawer/Index.tsx`                              | Shared drawer category navigation, search, sorting, archive, and Subtask navigation |
| `context/TaskDrawerContext.ts`, `context/useOpenTaskDrawer.ts` | Shared task drawer open control for app layouts and page entry points               |
| `stores/tasks-store.ts`                                        | Web task persistence adapter and task actions                                       |
| `stores/subtasks-store.ts`                                     | Separate subtask persistence adapter and subtask actions                            |
| `components/Task/Index.tsx`                                    | Shared task card, editing, due date display, and completion behavior                |
| `components/Task/SubtaskChecklist.tsx`                         | Nested checklist controls and subtask interaction                                   |
| `components/TaskArchive.tsx`                                   | Completed task archive and reopen behavior                                          |
| `web/src/features/calendar/services/calendar-coordinator.ts`   | Serialized task and subtask writes, persistence, and cross tab updates              |

## Commands

Run focused web tests from the repository root:

```bash
npm --prefix web run test -- --run <test-file>
```

## Conventions

- Import Task, Subtask, and domain helpers from `@elixer-focus/shared/tasks`. Keep browser persistence in the web adapters.
- Route every Task and Subtask mutation through `dispatchCalendarCommand()` in the Calendar coordinator. Do not write task state directly from a component.
- Keep Tasks in `tasks-storage` version 5 and Subtasks in the separate `subtasks-storage` version 1. Keep task store and coordinator versions aligned.
- Keep `Task.category` as the only priority classification. A due date is an optional fixed instant in epoch milliseconds, shown in the browser's local time.
- Treat due date sorting as temporary Task Drawer state. It must not replace saved task order, and drag sorting is disabled while due date sorting is active.
- Derive the archive from completed Tasks. Completing or reopening a Task must not change `archivedAt`, Calendar availability, recurrence, or Subtask completion.
- Dismissing a completed Task moves it into the store's `taskHistory` instead of deleting it, so Profile stats and badges keep counting it. Incomplete Tasks are still deleted outright.
- Keep Subtask completion independent from Task completion. Subtask creation and reordering stay within their parent tree and sibling group.
- Task Drawer search matches Task titles, descriptions, and Subtask titles across all categories. `filterTasksByQuery` accepts the Subtask list as an optional third argument.
- Keep Task feature tests in `__tests__/` beside the feature code. Drawer tests live beside the component, and app route tests live in their route directories.

## Gotchas

- The Calendar coordinator owns Task, Subtask, and Calendar persistence together. It persists before applying or broadcasting updates and reports failed writes as unsuccessful.
- Subtask controls depend on the coordinator support handshake. An older tab that owns the coordinator must not be treated as a successful Subtask write.
- Clearing a due date sends `null` through the update command, but the persisted Task omits `dueAt` when it has no deadline.

## Related specs

- [Nested subtasks](../../../../docs/specs/web/0013-subtasks/index.md)
- [Task completion archive](../../../../docs/specs/web/0014-task-completion-archive.md)
- [Task due dates and priority](../../../../docs/specs/web/0015-task-due-dates-priority/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
