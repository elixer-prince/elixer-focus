# 0012. Personal URL structure

**Date**: 2026-12-09
**Status**: Accepted

## Summary

Keep the timer dashboard at `/` and the personal pages under `/my/`, while moving task management into one shared drawer on the timer dashboard and Calendar. Retire the separate Tasks page, keep old task links useful by redirecting them to the timer with the drawer open, and preserve the existing Task and Subtask data and behavior.

## Context

The web app uses React Router, the browser navigation library, under a shared default layout. The timer dashboard is `/`, and the personal pages use `/my/` paths. Tasks currently have a dedicated page at `/my/tasks`, while the Home page shows one active task category and Calendar reads the same Task data.

The current Tasks page uses fixed category columns and inline nested checklists. Their fixed height makes Subtasks difficult to see, and the page is rarely used. The task data, due date behavior, completed archive, nested checklist, and coordinator writes already have separate accepted decisions. This is a prototype, and the broader visual redesign can happen later.

The new layout must keep task management available where the timer and Calendar are used without duplicating data or changing scheduling and timer behavior. Retiring the page also changes one part of the accepted URL contract. Other personal routes, authentication, settings, and future public pages remain outside this decision.

## Requirements

**User stories**:

* As a user, I want to manage shared Tasks from the timer and Calendar so I can work with them where I already plan and focus.
* As a user, I want to open a Task or Subtask's children in a focused drawer so nested work is visible without fixed height task cards.
* As a user, I want old Tasks links to take me to task management rather than a missing page.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

* **AC-1**: `/` remains the timer dashboard. A task drawer toggle is available on `/` and `/my/calendar`. Both entry points open the same drawer and read and update the same Task and Subtask records. The drawer is closed by default on ordinary direct navigation, and the Home page no longer renders a permanent Task column.
* **AC-2**: On desktop, the drawer slides in from the right over the current page. On narrow screens, it fills the screen. It has a labelled close button, closes on Escape and backdrop activation, keeps keyboard focus inside while open, and returns focus to the control that opened it when closed.
* **AC-3**: The drawer shows one tab for each value in the existing `TASK_CATEGORY_ORDER`, including the four Eisenhower categories and `uncategorised`. Tabs use the existing `TASK_CATEGORY_LABELS`. Each opening starts on the category returned by `getHighestPriorityActiveCategory()` for current Tasks.
* **AC-4**: The selected category shows its active Tasks in saved order. Creating a Task from a category tab assigns that tab's category. Task rows grow to fit their content, and Subtasks are not rendered inline inside a fixed height Task row.
* **AC-5**: Search matches active Task titles, descriptions, and Subtask titles across all categories, regardless of the selected category tab. Results identify each Task's category. The archive is not filtered by search. Search state clears when the drawer closes.
* **AC-6**: Manual order is the default. The existing due date sort remains available and sorts Tasks within their category using the rules in spec 0015. Sorting does not change saved order, and the sort resets to manual when the drawer closes.
* **AC-7**: Each category tab has a collapsed completed Task archive below its active Tasks. It contains only completed Tasks in that category and preserves the ordering, reopen behavior, and Calendar independence in spec 0014. Search does not filter the archive.
* **AC-8**: Existing Task actions remain available in the drawer, including completion and reopening, title and description editing, due date editing, deletion, and reordering within a category. Reordering is disabled while due date sort is active. The Task completion, archive, and due date rules remain unchanged.
* **AC-9**: An active Task has an explicit Move to category action. When its category changes, it updates the existing `category` and refreshes the existing `updatedAt` from the Task timestamp provider, then places the Task at the end of the destination category's saved order. No other Task fields change: its Subtasks, due date, completion state, timer behavior, and Calendar scheduling remain unchanged. The timestamp follows the existing account sync last write wins rule (the edit with the newer timestamp wins) in [spec 0006, AC-2 and AC-7](../../_root/0006-account-data-sync/index.md); a newer remote edit in the same second must not be overwritten. Cross category drag is not used.
* **AC-10**: Every Task and Subtask has an explicit Open subtasks control. It replaces the drawer's current list with only that node's direct children, ordered by their existing sibling positions. The drawer header identifies the current parent and has a Back control that returns one level. The same drawer is reused at every depth, with no application imposed nesting limit.
* **AC-11**: At any open Subtask level, existing add, edit, completion, delete, and sibling reorder actions remain available. A node with no children shows an empty state and the existing child creation control. Parent completion stays independent from child completion, and parent progress counts only direct children, as defined in spec 0013.
* **AC-12**: Task and Subtask mutations use the existing Calendar and Tasks coordinator. Successful changes appear in the timer drawer and Calendar drawer from the same shared state and continue to broadcast across tabs. Failed writes are not shown as saved and use the existing error feedback.
* **AC-13**: `/my/tasks` redirects to `/` with history replacement and opens the task drawer. `/tasks` also redirects directly to `/` with history replacement and opens the drawer. The redirect does not carry an old `taskSearch` query into the drawer.
* **AC-14**: `/my/profile`, `/my/journal`, `/my/brain-dump`, and `/my/calendar` continue to render their existing pages. `/profile`, `/journal`, and `/calendar` keep their existing redirects. `/my` continues to redirect to `/my/profile`; unknown `/my/` children keep the existing not found behavior.
* **AC-15**: Desktop and mobile navigation remove the Tasks page link. Other links keep their current labels, order, and destinations. The timer and Calendar drawer toggles are available on their respective pages.
* **AC-16**: Authentication and settings routes remain unchanged. No username routes, public data access, Task or Subtask schema changes, new persistence keys, or HTTP endpoints are added.

## Options considered

### Option 1: Keep the matrix and improve it

Keep `/my/tasks` and refine the current category columns and Task rows.

**Pros**:

* Preserves the current route and the existing cross category drag interaction.
* Requires the smallest change to navigation and page composition.

**Cons**:

* Keeps a separate page the user rarely opens.
* Inline nested checklists and fixed height columns continue to compete for space.

### Option 2: Keep the page beside the drawer

Add the drawer to the timer and Calendar while retaining `/my/tasks` as a full management page during and after the change.

**Pros**:

* Lets people try the drawer without losing the existing full page.
* Keeps the matrix available for cross category drag and dense review.

**Cons**:

* Maintains two task interfaces and increases the chance that controls behave differently.
* Does not remove the navigation and page surface the user does not find useful.

### Option 3: Replace the page with a shared drawer

Use one toggleable drawer from the timer and Calendar, then redirect both old Tasks paths to the timer with the drawer open.

**Pros**:

* Keeps tasks close to the timer and scheduling without taking permanent page space.
* Reuses the existing Task and Subtask state, coordinator, and persistence.
* Gives old bookmarks a useful destination while removing the dedicated route.

**Cons**:

* Task browsing uses an overlay rather than a persistent overview.
* Category changes need an explicit action because tasks can no longer be dragged between matrix columns.
* Search, sort, archive, and nested editing must fit within a smaller panel.

## Decision

**Chosen option**: Option 3: Replace the page with a shared drawer

Mount one shared task drawer in the default application layout, with open controls on the timer dashboard and Calendar. Retire `/my/tasks` and its navigation link, redirect old task paths to `/` with the drawer open, and preserve task behavior through the existing stores and coordinator.

## Rationale

The user rarely uses the fixed height matrix page and cannot comfortably see its nested Subtasks. A toggleable drawer puts the same Tasks beside the timer and Calendar without adding permanent layout weight or creating another data source. This is a prototype with no schema migration, so replacing the page in one change is lower risk than maintaining two full task interfaces.

The category tabs preserve the existing classification and make room for `uncategorised`. An explicit category action replaces cross column drag in a way that also works with touch and keyboard. Moving a Task to the end of its destination category keeps the remaining manual order stable without adding another order field. Refreshing the existing `updatedAt` makes the category change visible to account sync without adding Task fields or changing the sync wire format.

## Feature design

**Data model sketch**:

| Record | Fields used | Relationships and constraints |
|---|---|---|
| Existing `Task` | Existing `id`, `title`, optional `description`, `category`, `isCompleted`, `isSelected`, optional `completedAt`, optional `archivedAt`, `updatedAt`, optional `dueAt`, and saved array order. No fields are added. | Existing Task storage and update contract remain unchanged. A Task can own Subtasks through the existing `taskId` relationship. |
| Existing `Subtask` | Existing `id`, `taskId`, `parentSubtaskId`, `title`, `isCompleted`, `position`, and timestamps. No fields are added. | Existing flat Subtask collection forms the nested tree. Sibling order and parent relationships remain unchanged. |
| Drawer view state | Temporary `isOpen`, `selectedCategory`, `parentPath`, `searchQuery`, `sortMode`, and `archiveExpanded` values. | Held in the shared interface while open only. It is not written to Task or Subtask storage, URL query, or account sync. |

**State transitions**:

| Action | State change | Result |
|---|---|---|
| Open from timer or Calendar | `isOpen` becomes true, `parentPath` is empty, search is empty, sort is manual, and archive is collapsed. | Select the category from `getHighestPriorityActiveCategory()` and show its active Tasks. |
| Open old task URL | Router redirects to `/` with a one time navigation state flag. | The shared drawer opens at its root category and the old path is replaced in browser history. |
| Select category | Update temporary `selectedCategory`. | Show the selected category's active Tasks and its collapsed archive. |
| Search | Update temporary `searchQuery`. | Show matching active Tasks from all categories with a category label. |
| Open children | Append the selected Task or Subtask ID to `parentPath`. | Show only its direct children in the same drawer. |
| Go back | Remove the last ID from `parentPath`. | Show the previous level. |
| Close drawer | Clear the path and search, reset sorting to manual, and collapse the archive. | The next opening starts at the highest priority active category. |
| Move Task | Update the selected active Task's existing `category` through the coordinator and refresh `updatedAt` from the Task timestamp provider when the category changes. | Remove it from the current category and append it to the destination category. |

**API surface**:

There are no HTTP endpoints or new coordinator commands. Read Task and Subtask data through the existing stores. Send all Task and Subtask mutations through `dispatchCalendarCommand()` and retain existing command results and error feedback.

| Path | Result |
|---|---|
| `/` | Render the timer dashboard with a task drawer toggle. |
| `/my/calendar` | Render Calendar with a task drawer toggle. |
| `/my/tasks` and `/tasks` | Replace history with `/` and open the drawer using transient navigation state. |
| `/my/profile`, `/my/journal`, `/my/brain-dump` | Render the existing personal pages. |
| `/profile`, `/journal`, `/calendar` | Keep their existing redirects to the matching `/my/` paths. |
| `/my` | Keep the existing redirect to `/my/profile`. |
| Unknown `/my/` child | Render the existing not found page. |

| Interface action | Inputs | Output | Auth | Key errors |
|---|---|---|---|---|
| Open drawer | Timer or Calendar toggle, or one time redirect state | Shared drawer open state and selected root category | Existing app access | No new error path |
| Read category | Selected `TaskCategory` and current Task list | Active Tasks in saved order and completed Tasks for the collapsed archive | Existing app access | Existing store availability |
| Search | Search text and existing Task and Subtask collections | Matching active Tasks with category labels | Existing app access | Empty results use the drawer empty state |
| Move Task | Active Task ID and destination `TaskCategory` | Updated Task category, `updatedAt`, and destination order | Existing app access | Existing coordinator failure feedback |
| Read child level | Current Task or Subtask ID | Direct children ordered by sibling `position` | Existing app access | Missing parent returns to the root category view |
| Mutate Task or Subtask | Existing store command inputs | Existing coordinator result and updated shared state | Existing app access | Existing validation, legacy coordinator, and persistence errors |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| Render personal pages | Page component | Existing route component mapping in `web/src/app/router.tsx` |
| Redirect task paths | Destination `/` and open drawer flag | Fixed route mapping for `/tasks` and `/my/tasks`; transient React Router navigation state opens the shared drawer |
| Render desktop and mobile navigation | Labels, order, and destinations | Shared `defaultLinks` in `web/src/features/ui/navigation/Sidebar/Default/constants/links.tsx`, with the Tasks link removed |
| Render category tabs | Category values and labels | `TASK_CATEGORY_ORDER` and `TASK_CATEGORY_LABELS` |
| Select initial category | Highest priority active category | Existing `getHighestPriorityActiveCategory()` helper and current Task collection |
| Render active Tasks | Task details and order | Existing Task records filtered by `category` and `isCompleted`, preserving saved array order |
| Create a Task | Title and category | The drawer input and currently selected category tab |
| Search Tasks | Matching Tasks and category label | Existing Task title and description, Subtask titles, and each Task's `category` |
| Sort Tasks | Manual or due date order | Temporary `sortMode`, existing `Task.dueAt`, and the existing due date sort rules in spec 0015 |
| Render completed archive | Completed Task, category, completion date, and order | Existing Task completion fields and archive rules in spec 0014 |
| Move a Task | Destination category, new relative order, and `updatedAt` | Explicit category action and selected destination; the existing Task timestamp provider supplies `updatedAt` when the category changes; destination category's current saved order |
| Render Subtasks | Direct children and sibling order | Existing Subtask records matching the selected parent's `taskId` and `parentSubtaskId`, ordered by `position` |
| Render progress | Completed child count and total direct child count | Direct children and their existing `isCompleted` values, per spec 0013 |
| Return to parent | Previous parent ID | The temporary `parentPath` stack |
| Report a failed change | Error feedback and unchanged saved data | Existing coordinator result and error toast behavior |

**Key invariants**:

* `/` remains the timer dashboard. `/my/calendar` remains the Calendar page. The drawer overlays either page and does not replace its timer or calendar behavior.
* Both drawer entry points use the same Task and Subtask stores and coordinator. There is no copied Task state.
* `Task` and `Subtask` schemas, storage keys, versions, sync wire format, and coordinator command contracts do not change. A category move uses the existing `Task.updatedAt` field and account sync last write wins rule in spec 0006.
* Category values and order come from the shared Task model. The tabs include all four Eisenhower categories and `uncategorised`.
* Search is global across active Tasks and Subtask titles, even when a category tab is selected. It never filters the completed archive and clears on close.
* Manual task order remains saved state. Due date sorting is temporary and never writes task order. A category move changes the Task category and `updatedAt`, then places it after existing Tasks in the destination category; it leaves the Task's other fields unchanged.
* A Task category move does not change its Subtasks, completion, deadline, timer behavior, or Calendar scheduling. Archived Tasks remain in the category where they were completed until reopened.
* At each nested level, only direct children are shown. Parent and child completion remain independent and progress counts direct children only.
* A stale parent path after a coordinated delete or cross tab update returns the drawer to its root category instead of showing an invalid child level.
* A failed coordinator write is not treated as successful. Existing Task and Subtask error behavior remains in force.
* `/my/` remains an organizational route prefix, not an access rule. No username route or public data access is added.

**Security model**:

No authentication or authorization behavior changes. The drawer uses the same Task and Subtask visibility and persistence as the existing pages. It adds no endpoint, external provider, or new data exposure.

**Configuration required**:

None.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

* Open the drawer from `/` and `/my/calendar`; verify both show the same current Tasks, the Home page has no permanent Task column, and the timer and Calendar remain usable, verifies **AC-1**, **AC-2**, and **AC-12**.
* Verify desktop slide in, phone full screen, close button, Escape, backdrop close, focus containment, and focus return, verifies **AC-2**.
* Verify all five category tabs, initial highest priority category, saved order, category aware creation, and empty category behavior, verifies **AC-3** and **AC-4**.
* Search for a Task title, description, and nested Subtask title from different selected tabs. Verify global matches include category labels, archive results are unaffected, and search clears after close, verifies **AC-5** and **AC-7**.
* Sort by due date within a category and verify the existing due date ordering, unchanged saved order, disabled drag, and manual sort after close, verifies **AC-6** and **AC-8**.
* Expand the archive for a category, verify only its completed Tasks appear in the existing order, reopen one, and verify Calendar state remains unchanged, verifies **AC-7** and **AC-8**.
* Move an active Task to each destination category. Verify its category and destination position change, its `updatedAt` comes from the existing Task timestamp provider, and its other Task fields, Subtasks, and Calendar scheduling remain unchanged. Sync an older category move after a newer remote edit made in the same second and verify the remote edit wins, verifies **AC-9** and spec 0006 **AC-7**.
* Navigate a multi level Task tree with Open subtasks and Back. Verify only direct children appear at each level, empty parents can add children, progress counts direct children, and deleting a parent returns safely to the root, verifies **AC-10** and **AC-11**.
* Complete, edit, delete, reorder, and reopen Tasks and Subtasks. Verify existing validation, independent completion, confirmation, and sibling order rules remain in force, verifies **AC-8**, **AC-11**, and **AC-12**.
* Fail a coordinator persistence write and update from another tab. Verify errors are visible, failed data is not shown as saved, and successful updates appear in both drawer entry points, verifies **AC-12**.
* Visit `/my/tasks` and `/tasks`. Verify each replaces history with `/`, opens the drawer with an empty search, and does not leave a Tasks navigation link, verifies **AC-13** and **AC-15**.
* Open each remaining canonical personal route and old redirect, `/my`, an unknown `/my/` child, an authentication route, and a settings route. Verify their existing destinations and behavior, verifies **AC-14** and **AC-16**.

## Build plan

Follow the Skateboard approach by making one usable shared drawer first, then moving the full task workflow into it while keeping existing data and actions.

1. Add the shared drawer shell, accessible open and close behavior, responsive presentation, category tabs, and entry controls on the timer and Calendar. Read existing Task state and show the selected category without changing the route contract yet, satisfies **AC-1**, **AC-2**, and **AC-3**.
2. Move active Task listing and creation into the drawer. Add category aware creation, global search, due date sorting, archive, editing, completion, deletion, reordering, and the explicit category move action that refreshes the existing `updatedAt`, satisfies **AC-4** through **AC-9**.
3. Add direct child views with Open subtasks and Back controls in the same drawer. Preserve Subtask creation, editing, completion, deletion, sibling ordering, and direct child progress, satisfies **AC-10** and **AC-11**.
4. Remove the permanent Home Task column, retire the Tasks page route and navigation link, and redirect `/my/tasks` and `/tasks` to `/` with the drawer open. Keep all other personal routes unchanged and add route and navigation regression coverage, satisfies **AC-1**, **AC-12** through **AC-16**.

## Consequences

**Positive**:

* Tasks are available beside the timer and Calendar without occupying permanent space.
* Nested Subtasks are readable one level at a time instead of being clipped inside fixed height cards.
* Existing Task and Subtask persistence, timer behavior, and Calendar scheduling remain intact.
* Old task links continue to reach task management.

**Negative / tradeoffs**:

* The drawer cannot show the whole category matrix at once, and cross category drag is replaced by a separate action.
* Search results across categories need category labels, and the archive remains a separate collapsed section inside each category.
* A deep Subtask tree requires repeated navigation and Back actions.

**Neutral**:

* No data migration, API, new store, external asset, or environment setting is required.
* The existing route, navigation, task, subtask, timer, and Calendar tests need updated expectations or coverage.

## Follow-up

* [ ] Revisit the wider visual redesign of Tasks, the timer, and Calendar after the prototype has been tried.
* [ ] Design identity, access rules, and public visibility before adding `/:username/profile` or `/:username/calendar` routes.
* [ ] Revisit the `/` home route after Feed, Discover, or other social sections are available.