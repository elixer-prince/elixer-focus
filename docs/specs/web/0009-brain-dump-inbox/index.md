# 0009. Brain dump inbox

**Date**: 2026-12-04
**Status**: Accepted

## Summary

The Brain dump page gives you a quick place to write unstructured thoughts when you feel overwhelmed. Thoughts stay separate from dated Journal notes and Tasks, and remain local for guests. When you are signed in, the web sync adapter sends saved thoughts through the shared account sync endpoint and persists pulled thoughts locally. The list shows the most recently edited thought first, and Brain dump appears in both desktop and mobile navigation without redesigning the mobile menu.

## Requirements

**User stories**:

- As a user who feels overwhelmed, I want to write down an unprocessed thought quickly so I can get it out of my head without classifying it.
- As a user, I want to review, find, edit, and remove thoughts separately from my Journal notes and Tasks.
- As a user, I want to reach the Brain dump page from desktop and mobile navigation.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: Opening `/my/brain-dump` in the default app layout shows a page titled `Brain dump`, followed by the helper text `Capture what's on your mind. Sort it out later.`, the capture form, search when thoughts exist, and the saved thought list. The page uses the current design system and works at mobile and desktop widths.
- **AC-2**: Desktop and mobile navigation show the same page links in the same order: Home (`/`), Journal (`/my/journal`), Brain dump (`/my/brain-dump`), Calendar (`/my/calendar`), and Profile (`/my/profile`). Brain dump appears after Journal. The Tasks page link is omitted as specified in [spec 0012](../0012-personal-url-structure.md); task management remains available through the Home and Calendar drawer controls. The mobile menu otherwise keeps its current appearance and behavior.
- **AC-3**: Each saved thought is an independent `BrainDumpThought` with a unique ID, plain text content, creation and update timestamps, a latest mutation ID, and nullable `userId`. Records persist in a versioned Zustand store in the current browser profile and survive reloads. The local `userId` remains null. When signed in, the web account sync adapter sends saved thoughts through the shared sync endpoint; guest use remains local and does not require an account.
- **AC-4**: The capture form has one multiline plain text field and an explicit Add button. Enter inserts a line break. The saved value is trimmed at its edges, keeps internal spaces and line breaks, has no per thought length limit, and cannot be empty or whitespace only. Duplicate text is allowed. A successful Add creates one thought, clears and refocuses the field, clears an active search, and makes the new thought visible at the top. A failed save keeps the draft available.
- **AC-5**: The list loads all saved thoughts without pagination, shows full content and a relative creation time, and sorts by `updatedAt` descending (most recently edited first), with ties broken by `createdAt` descending and then by `id` descending. Editing a thought moves it to the top of the list. With no saved thoughts, the page shows short guidance below the capture form.
- **AC-6**: Once at least one thought exists, search filters as the user types using a case insensitive substring match against thought content. Leading and trailing query spaces are ignored, internal spaces are preserved, and result order follows the list order (most recently edited first). When no thought matches, the page explains that and offers a clear search action. Search is hidden when there are no saved thoughts.
- **AC-7**: Each thought has an explicit Edit action. Editing replaces its text with an inline multiline field that grows to 8 visible lines before scrolling internally. Changes save after one second of inactivity and immediately when focus leaves the editor. There is no cancel action or success indicator. Empty edits are rejected, keep the editor open with accessible feedback, and leave the saved thought unchanged. A successful edit updates `updatedAt`, not `createdAt`, and moves the thought to the top of the list. A thought remains visible while being edited, then the active search is applied again when editing ends.
- **AC-8**: Each thought has an explicit Delete action. It opens the shared Modal with a short preview and Cancel and Delete actions. Cancel leaves the thought unchanged; confirming removes it from the local list, with no archive or undo. When signed in, account sync sends a deletion tombstone and other clients remove the thought when they receive it. A failed local delete leaves the thought in the list and reports the error.
- **AC-9**: On browsers with Web Locks and `BroadcastChannel`, all writes go through a feature owned coordinator. It serializes commands, reads the latest persisted state, persists changes before updating stores or broadcasting, and keeps supported same origin tabs in sync. Each edit carries an `updatedAt` timestamp and stable command ID. A repeated command ID is ignored, an edit with an older timestamp is ignored, and equal timestamps are resolved by the lexicographically greater command ID. An edit that loses is reported as superseded and the editor shows the latest saved text with a brief notice. If the coordinating tab closes while a write awaits its result, retrying the pending action cannot replace a newer edit. Edits are not merged.
- **AC-10**: If another tab deletes a thought while it is being edited, the current tab keeps the draft and explains that the saved thought was removed. The user can save the draft as a new thought with a fresh ID or discard it. An edit never silently recreates the deleted thought.
- **AC-11**: If the initial localStorage read or parse fails, the page shows a read error with a Retry action, does not show an empty inbox, does not accept writes, and leaves the stored value untouched. A retry reads the same value again; malformed data remains in the error state rather than being overwritten.
- **AC-12**: If a localStorage write fails, the page does not claim the change was saved, preserves the active draft, and reports the error using the existing app toast pattern. A failed delete leaves the saved thought unchanged.
- **AC-13**: If either Web Locks or `BroadcastChannel` is unavailable, the page remains usable in one tab and shows a persistent inline notice that cross tab sync is unavailable. It does not claim best effort synchronization.
- **AC-14**: The capture and search fields have accessible labels, invalid text is associated with its feedback, and Edit, Delete, Clear search, Save as new, and Discard actions are keyboard accessible. The delete dialog uses the shared Modal focus and keyboard behavior, and the sync notice is announced as a status message.
- **AC-15**: The capture draft is persisted separately from saved thoughts and survives reloads. Applying incoming account sync updates must preserve the current capture draft. Persist incoming thoughts before updating memory; if local storage fails, keep the current store state unchanged and report an apply failure. The sync cursor remains unchanged under spec 0006 AC-6, so a later pull can retry. The draft is local only and is never uploaded as a thought.

**Current sync integration note (2026-12-07)**: Web sync registers `brainDumpThoughts`; incoming thoughts are written to `brain-dump-storage` before the store is updated. The mobile sync registry does not include brain dump thoughts.

## Decision

**Chosen option**: Option 1: Dedicated local Brain dump inbox

Create a separate `BrainDumpThought` model and versioned local store. Send local mutations through a feature owned tab coordinator using Web Locks and `BroadcastChannel`. Signed in web data also uses the shared account sync adapter; no separate brain dump endpoint or local account ID is added.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`) · `web-design-guidelines` (`vercel-labs/agent-skills`, `.agents/skills/web-design-guidelines/`)

## Feature design

**Page design**:

- **Source**: `docs/design.md` and the current application interface. The user plans a broader visual redesign after the planned features land.
- **Composition**: Page title and helper text, capture form, search when thoughts exist, then the full thought list.
- **Components**: Use shared `Button`, `Input`, and `Modal` components. Use a styled native `textarea` for capture and editing, matching the Journal. Add Brain dump specific capture, search, list, and thought item components. Use the same ordered page link definition for desktop and mobile so the menus do not drift.
- **Assets**: No image assets or new UI library are needed. Use the existing theme colors and icon set.
- **Rendering**: Keep all thoughts in the local list and filter in memory. Do not add pagination or virtualization in this version. Apply `content-visibility: auto` to offscreen thought items if needed to keep long lists responsive.

**Data model sketch**:

| Entity | Key and fields | Rules |
| --- | --- | --- |
| `BrainDumpThought` | `id: string`; `content: string`; `createdAt: number`; `updatedAt: number`; `lastMutationId: string`; `userId: string | null` | `id` is a required unique UUID. `content` is required plain text, nonempty after trimming edges, with no per thought length limit. Timestamps are required epoch milliseconds. `lastMutationId` is the UUID of the latest accepted command. The local `userId` remains null; the server associates signed in rows with the authenticated account. |

One server `User` may own many thoughts through the account sync `user_id`. The local store has no account foreign key. Thoughts have no relationship to `DailyEntry`, `JournalNote`, or `Task`. IDs are unique; duplicate content is allowed. `lastMutationId` is synchronization metadata, not content shown to the user. The server stores signed in thoughts under the schema in spec 0006 and retains deletion tombstones for sync.

Persist `thoughts: BrainDumpThought[]` and the separate `captureDraft: string` under the `brain-dump-storage` key with the existing Zustand persist helper and Immer for array updates. Use store version `1` and `simpleMigrate` from the shared persist configuration. Applying server thoughts persists the merged collection while preserving `captureDraft`. Catch localStorage read and write errors so a failed operation does not appear saved.

**State transitions**:

| Current state | Event | Result |
| --- | --- | --- |
| No record | Add nonblank text | Trim edges, create one record, persist it, then show it in the list. |
| Saved thought | Select Edit | Show an inline draft. The saved record remains the source of truth until a write succeeds. |
| Editing draft | One second pause or focus leaves | Save nonblank text and update `updatedAt`. Keep `createdAt` unchanged and move the thought to the top of the list. |
| Editing draft | Text becomes blank | Keep the saved record unchanged, show validation, and keep the editor open. |
| Saved thought | Select Delete | Open a confirmation modal. Cancel returns to the saved thought; confirm removes it locally and sends a tombstone when signed in. |
| Editing draft | Another tab deletes the record | Keep an orphan draft with a notice. The user can save it as a new thought or discard it. |
| Edit command | Same command ID is received again | Do not apply it again. A command with an older timestamp is ignored; equal timestamps use the lexicographically greater command ID. A superseded editor refreshes to the latest saved text. |
| Initial read | Local storage read or parse fails | Keep the stored value untouched, show a read error, and block writes until a retry succeeds. |
| Read error | Select Retry | Read the same stored value again. Return to the ready state only after a successful read and parse. |
| Any write | Local storage write fails | Keep the form or editor draft, leave persisted state unchanged, and report the error. |
| Incoming account sync | Server returns thought upserts or tombstones | Merge by ID, persist the result, update memory, and preserve the local capture draft. |
| Incoming account sync | Local persistence fails | Keep the current store state unchanged and report an apply failure. The sync cursor remains unchanged under spec 0006 AC-6, allowing a later pull to retry. |

**API surface**:

There is no brain dump specific HTTP endpoint. Page actions read and write through the local store and feature coordinator. When signed in, the `brainDumpThoughts` adapter sends and applies saved thoughts through the shared `POST /api/sync` endpoint defined in spec 0006. Local command success and later sync success remain separate outcomes.

| Local action | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `readThoughts` | Read | None | `ready` with records ordered by `updatedAt` descending (ties by `createdAt` descending, then `id` descending), or a read error state | None, current browser profile | Local storage read or parse failure |
| `retryReadThoughts` | Retry | None | Same `ready` or read error result as `readThoughts` | None, current browser profile | Local storage unavailable or malformed data |
| `addThought` | Create | `content: string`; stable thought ID and command ID | New `BrainDumpThought` and command result | None, current browser profile | Empty content, local storage write failure |
| `updateThought` | Update | `id: string`, `content: string`, `updatedAt: number`, stable command ID | Updated, superseded, already applied, or deleted elsewhere result | None, current browser profile | Empty content, record deleted elsewhere, local storage write failure |
| `deleteThought` | Delete | `id: string`, stable command ID | Updated thought list and command result | None, current browser profile | Local storage write failure |
| `brainDumpThoughts` adapter | Extract and apply | Saved thoughts and server entities | Feature keyed payload or merged local thoughts | Signed in bearer account through spec 0006 | Sync failures stay in the shared outbox; local page writes remain available |
| Search | Local read | `searchQuery: string` | Matching thoughts in list order (most recently edited first) | None, current browser profile | No matches, shown as an empty state |

Search and edit drafts are transient page state. The capture draft is persisted locally but is not part of the sync payload. A draft deleted in another tab uses `addThought` with a new UUID if the user chooses Save as new. Account authorization and server row ownership are handled by the shared sync endpoint in spec 0006.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Add a thought | `content` | Capture textarea; trim leading and trailing whitespace, preserve internal whitespace and line breaks |
| Add a thought | `id` and command ID | `crypto.randomUUID()`, created once before dispatch and reused for a retry |
| Add a thought | `createdAt`, initial `updatedAt`, and `lastMutationId` | `getCurrentTimestamp()` and the stable create command ID |
| Edit a thought | New `content`, `updatedAt`, and `lastMutationId` | Inline draft, `getCurrentTimestamp()` when the command is created, and its stable command ID |
| Retry a read | Ready records or read error state | The same `brain-dump-storage` value; a failed parse never substitutes an empty list |
| Own a local thought | `userId` | Always `null` in the local `BrainDumpThought`; the sync endpoint assigns server `user_id` from the authenticated bearer token |
| Apply incoming thoughts | Merged thought list and persisted local state | `brainDumpThoughts` adapter response, existing local thoughts, and `brain-dump-storage`; persist before changing memory, preserve the current `captureDraft`, and report a failure if local storage rejects the write |
| Handle incoming apply failure | Apply error and unchanged local state | Local storage error from the adapter; preserve existing memory and persisted data, and let the sync coordinator retain its cursor under spec 0006 AC-6 |
| Persist capture draft | Draft string | Capture textarea and the `captureDraft` field in the versioned local store; never included in sync |
| Order the list | List order | `updatedAt`, descending; ties broken by `createdAt`, descending, then `id`, descending; editing a thought moves it to the top |
| Show capture time | Relative time label | `formatRelativeTime(createdAt)` |
| Filter the list | Search query and matches | Local input state, trimmed at the edges, lowercased, and matched as a substring against `content` |
| Show sync notice | Coordination availability | Feature coordinator checks for Web Locks and `BroadcastChannel` |
| Open Brain dump | Route and page link | `/my/brain-dump`; the desktop page link definition is also used to build the ordered mobile list |
| Confirm deletion | Thought preview | The selected thought's saved `content`, shortened for the modal when needed |

**Key invariants**:

- A thought has a unique ID and one nonblank text body. Duplicate bodies are valid separate captures.
- `createdAt` does not change after creation. A successful edit updates `updatedAt` and moves the thought to the top of the list. The list is ordered by `updatedAt` descending, with ties broken by `createdAt` descending and then by `id` descending.
- The reorder applies only after the coordinator accepts the edit. A superseded edit refreshes to the latest saved text and the list reflects the latest accepted `updatedAt` order, so a thought never keeps a position that no accepted state justifies.
- Local `userId` remains null. Guest thoughts stay in the browser profile; signed in web thoughts sync through the account adapter, with server ownership derived from the bearer token.
- Applying an incoming account sync persists the merged thought list before updating memory and does not replace the local capture draft. A failed local write leaves the current store state unchanged and reports an apply failure, so the shared sync cursor can remain unchanged and retry the pull.
- Add, edit, and delete read the latest persisted state under the feature lock, persist before store updates and broadcasts, and process one command at a time.
- Every dispatched write has a stable command ID. Add also has a stable thought ID, so a retry after coordinator handoff cannot create a second record. An edit stores its latest command ID and timestamp on the thought. Repeating that ID is a no op, an older timestamp cannot replace a newer edit, and equal timestamps use the lexicographically greater command ID. Delete by ID is safe to repeat. The system does not merge text.
- A localStorage read or parse failure never initializes an apparently empty inbox or permits a write. The original stored value stays untouched until a read succeeds.
- An edit for a thought deleted in another tab never recreates that record. Its draft remains local until the user saves it as a new thought or discards it.
- When either coordination API is unavailable, the feature supports one tab only and makes that limitation visible.
- A failed localStorage write is never shown as saved. The active text remains available for correction or retry.
- Search text and edit drafts are transient page state, not persisted thought fields.

**Security model**:

Guest thoughts are private to the current browser profile. Signed in web thoughts are sent through the authenticated account sync endpoint and stored under that account, as defined in spec 0006. The local `userId` remains null and is not sent as an ownership claim. Browser localStorage is not encrypted and is accessible to same origin application code and people with access to the browser profile. No regulated data use is intended.

**Critical test scenarios** (each maps to an acceptance criterion in Requirements):

- Happy path: capture two thoughts, reload, and confirm both remain in `updatedAt` order with the documented tie breakers, full text, and relative times; verifies **AC-3**, **AC-4**, and **AC-5**.
- Validation and search: reject whitespace only input, preserve inner line breaks, allow duplicate text, filter case insensitively, trim query edges, clear a no matches state, and clear search after a successful Add; verifies **AC-4** and **AC-6**.
- Edit and delete: autosave after the pause and on blur, keep blank edits open without changing saved content, move an edited thought to the top of the list, cancel a delete, and remove a confirmed delete from the local list while syncing a tombstone; verifies **AC-5**, **AC-7**, and **AC-8**.
- Cross tab behavior: create, edit, and delete from two tabs; confirm persist before broadcast, the latest timestamped edit wins, retry after coordinator handoff does not duplicate or overwrite a newer edit, and a remotely deleted edit remains available to save as new; verifies **AC-9** and **AC-10**.
- Retry and conflict behavior: replay an Add and an edit after coordinator handoff, confirm no duplicate record or stale edit, and verify equal timestamp ties use the lexicographically greater command ID; verifies **AC-3** and **AC-9**.
- Storage behavior: simulate localStorage read, parse, and write errors; confirm the read error blocks writes without replacing stored data, while write errors preserve the draft and do not appear saved; verifies **AC-11** and **AC-12**.
- Fallback behavior: disable Web Locks or `BroadcastChannel`; confirm the inline single tab notice appears and one tab remains usable; verifies **AC-13**.
- Account sync: apply a server thought update, reload from local storage, and confirm the thought remains active and the capture draft is unchanged. Force local storage to fail during apply and confirm the old store state remains, the sync reports failure, and a later pull retries the update; verifies **AC-3**, **AC-6**, and **AC-15**.
- Navigation and accessibility: verify the desktop and mobile lists have the same routes and order, include Brain dump, omit the Tasks page link, and the page opens at `/my/brain-dump`; verify fields, feedback, dialogs, and actions work with keyboard and assistive technology; verifies **AC-1**, **AC-2**, and **AC-14**.

## Build plan

Follow the Skateboard approach by first shipping the smallest usable whole: a reachable page that captures and lists persisted thoughts. Add search and editing once the basic inbox works, while building the chosen coordination contract into the store from the start.

1. [x] Add the versioned `BrainDumpThought` store, typed commands, and feature owned coordinator. Use the shared persistence helper and Immer, persist before broadcast, add `lastMutationId` retry handling, preserve data on read errors, and add focused store and coordinator tests. Satisfies **AC-3**, **AC-9**, **AC-11**, **AC-12**, and **AC-13**.
2. [x] Wire the `/my/brain-dump` route and build the current style page with capture, empty guidance, full ordered list, relative times, and delete confirmation. Update desktop and mobile navigation so both use the same ordered page links, and test the route and link list. Satisfies **AC-1**, **AC-2**, **AC-4**, **AC-5**, **AC-8**, and **AC-14**.
3. [x] Add live client side search, inline autosaving edits, blank validation, and the search and edit empty states. Cover debounce, blur, focus, and filtering behavior in component tests. Satisfies **AC-6**, **AC-7**, and **AC-14**.
4. [x] Add remote deletion draft recovery, local storage write failure handling, single tab warning behavior, and the cross tab handoff and retry cases. Keep page mutations local; signed in account sync is covered by the shared sync suite. Satisfies **AC-9**, **AC-10**, **AC-12**, **AC-13**, and **AC-14**.
5. [x] Order the list by `updatedAt` descending (ties by `createdAt` descending, then `id` descending) so an edited thought moves to the top; update the shared sort helper, the read and search order, and the focused coordinator and component tests. Satisfies **AC-5**, **AC-6**, and **AC-7**.
6. [x] Register the web brain dump adapter with account sync. Persist pulled thoughts before updating memory, preserve the capture draft, and test sync followed by local reload. Satisfies **AC-3** and **AC-15**.

## Consequences

**Positive**:

- You can capture thoughts without turning them into tasks or attaching them to a Journal date.
- Guest capture works without authentication, and signed in web users can sync saved thoughts through the existing account endpoint.
- Current desktop and mobile navigation expose the existing pages consistently.
- Cross tab changes use browser APIs the app already relies on, with a clear fallback.

**Negative / tradeoffs**:

- The new store and coordinator add state, tests, and another local storage key to maintain.
- Browser localStorage has a total capacity limit. Guest thoughts remain local; signed in web thoughts also use the existing account sync service.
- Local thought text is not encrypted. Mobile clients do not currently sync brain dump thoughts.
- The latest timestamped edit wins without merging. A simultaneous tie uses command ID order, so one tab can replace another tab's text.
- A malformed stored value blocks the inbox until it can be read or repaired. The first version preserves the raw value but has no in app repair tool.
- Loading every thought keeps the first version simple but may need pagination or virtualization if actual use grows.
- Ordering by `updatedAt` means a thought jumps to the top the moment you edit it, which can be surprising when you are reading an older thought and change a word.

**Neutral**:

- Personal pages use the canonical `/my/` paths, and the legacy top level paths redirect as specified in spec 0012.
- The local `userId` stays null; the server derives ownership from the authenticated account sync request.

## Follow-up

- [ ] Design the broader mobile navigation appearance and behavior as a separate feature. This spec only adds the missing page links and aligns their order.
- [x] Use the account sync contract in spec 0006 for signed in web thought migration and updates; keep local `userId` null and server ownership token based.
- [ ] Add a brain dump adapter if a mobile brain dump feature is built.
- [ ] Revisit IndexedDB if localStorage quota errors or observed collection size justify a different storage layer.
- [ ] Consider a small visible cue for the edit based order, such as an edited marker when `updatedAt` is newer than `createdAt` or a sorted by last edited label, so a thought that rises to the top has a visible reason. This is a separate feature; the ordering change ships without it.
- [x] Coordinate the `/my/` URL structure for personal pages with this `/my/brain-dump` route. Spec [0012](../0012-personal-url-structure.md) defines the canonical paths and legacy redirects.