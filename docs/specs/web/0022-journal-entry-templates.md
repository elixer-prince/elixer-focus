# 0022. Journal Entry Templates

**Date**: 2026-12-15
**Status**: In Progress

## Summary

Give you a way to make reusable Markdown (formatted plain text) starters for the Journal. You can apply one to an empty date, choose one of three built in prompts, or start blank. Templates stay in this browser, and each daily entry remains its own document.

## Context

The Journal has one Markdown entry for each local date. Opening a date currently creates an empty entry, and a session reflection can create one before a person opens that date. A starter flow must support both paths without replacing existing writing or losing notes.

The Journal already uses a persisted Zustand store (the app state store), IndexedDB (a browser database) with localStorage (browser key and value storage) fallback, and the controlled `@atomic-editor/editor`. Its data model includes `userId` and timestamps for future ownership and sync. Scope feature 63 asks for personal templates and optional prompt starters. Publishing and sharing templates belong to the separate marketplace work in scope feature 65.

## Requirements

**User stories**:

* As a Journal writer, I want to create and manage reusable Markdown templates so I can begin future entries in my own format.
* As a Journal writer, I want to choose a template, a prompt, or a blank start for an empty date so I can begin writing without affecting existing entries.

**Acceptance criteria**:

* **AC-1**: An accessible Templates action is available in the Journal header and opens a shared dialog where a user can list, create, edit, and delete personal templates. Templates are created separately, not by saving an existing daily entry. The list is ordered by name from A to Z and has an empty state.
* **AC-2**: A saved template has a nonempty name and Markdown body. Names are trimmed, limited to 100 characters, and unique without regard to case. The body has no application size limit. Users write and edit the body with the existing Journal Markdown editor. Editing updates `updatedAt`; deleting requires the shared confirmation dialog and does not change any daily entry.
* **AC-3**: The entry starter dialog offers a choice of one saved template, one of three fixed prompts, or a blank start. The prompts are Gratitude, with “What are you grateful for today?”, Daily highlight, with “What is one moment from today you want to remember?”, and Intention for tomorrow, with “What would you like to focus on tomorrow?” Each prompt is inserted as Markdown with its heading and question.
* **AC-4**: Initial Journal load does not create an empty `DailyEntry` or open the starter dialog. The dialog opens only after an intentional calendar date selection, including selection of the already selected date through the calendar or Today control. It opens when that date has no entry, or has an empty Markdown body and `starterChoiceMade` is false. It does not open for an entry with Markdown content or for an entry whose starter choice was already made.
* **AC-5**: Selecting a template copies only its Markdown body into the date's entry. Selecting a prompt copies that prompt's Markdown, and selecting blank uses an empty body. Each selection sets `starterChoiceMade` to true and opens the entry in edit mode. If an empty entry already exists, its ID and notes are preserved. No entry stores a template reference. If a selected template no longer exists when the choice is submitted, no entry is changed, the chooser stays open, and the template list refreshes with an error message.
* **AC-6**: Dismissing the starter dialog makes no changes. If no entry exists, none is created; if an empty entry exists, it remains unchanged and eligible for the dialog on a later intentional date selection. The empty editor remains available for direct writing, and the existing one second auto save creates an entry only after text is entered.
* **AC-7**: Templates and the new entry flag persist in the existing Journal store and survive reload. The version 2 migration adds an empty template collection, defaults the flag to false on existing entries, and preserves all entries and notes. New local template records use `userId: null`. Templates are not sent through account sync and are not shared or published.
* **AC-8**: IndexedDB fallback and storage failure messages follow the current Journal storage behavior. Template edits in multiple tabs use existing Journal persistence without added coordination, so concurrent changes can overwrite one another.

## Options considered

### Option 1: Local Markdown templates with fixed prompt starters

Store each user created template beside current Journal data. Keep prompts fixed in the app, and copy a selected starter into a daily entry. This uses the current Journal editor and persistence boundary. (basis: scope feature 63, spec 0003, and the existing Journal store)

**Pros**:

* Keeps the writing experience in Markdown and reuses the current editor.
* Lets entries remain independent from later template edits or deletion.
* Adds no backend service or new library.

**Cons**:

* Templates are not available on another browser or device.
* Concurrent edits across tabs retain the existing store's overwrite risk.

### Option 2: Structured prompt sections

Store templates as named prompt fields, then generate Markdown when the user writes an entry. This gives every template a consistent structure. (basis: the prompt starter requirement and the existing Markdown entry model in spec 0003)

**Pros**:

* Prompts can be presented as separate guided questions.
* The app can validate each prompt section independently.

**Cons**:

* Users cannot author arbitrary Markdown as freely.
* The editor and data model would need to support a second content format.

### Option 3: Account synced templates

Add templates to the account sync flow so they follow a signed in user across devices. (basis: the account sync convention in `AGENTS.md` and the engineer's choice to keep this release in one browser)

**Pros**:

* Templates would be available on more than one device.
* Account ownership could separate templates for different users.

**Cons**:

* It expands this feature into sync adapter, conflict, and server work.
* It conflicts with the confirmed browser local scope for this release.

## Decision

**Chosen option**: Option 1: Local Markdown templates with fixed prompt starters (basis: scope feature 63, spec 0003, and the existing Journal store)

Save personal templates in the existing Journal store, keep the three prompt choices fixed in the app, and copy one selected starter into an independent daily entry.

## Rationale

The existing Journal already stores daily Markdown in IndexedDB and uses a controlled Markdown editor. Reusing that model makes templates immediately editable and avoids introducing a second editor or backend path. (basis: spec 0003 and `web/src/features/journal/AGENTS.md`)

The user chose browser local storage, fixed prompt choices, and copy on use. A copied body cannot be changed by later template edits, and a template can be deleted without changing journal history. Keeping `userId` nullable matches the existing Journal model, but does not add account sync. (basis: the confirmed design conversation and spec 0003)

## Feature design

**Data model sketch**:

* **`JournalTemplate`**: `id` is a required UUID string primary key. `name` is a required string, trimmed, 1 to 100 characters, and unique without regard to case within the current store. `content` is a required nonempty Markdown string with no application size limit. `userId` is a required nullable string and is `null` for local records. `createdAt` and `updatedAt` are required numeric timestamps in milliseconds.
* **`DailyEntry`**: keep existing fields and add required `starterChoiceMade: boolean`, defaulting to `false`. Existing entries, entries created by session reflections, and entries created by direct writing default to `false`. Any explicit choice in the starter dialog sets it to `true`.
* **`JournalNote`**: unchanged. Notes remain linked to `DailyEntry` by `dailyEntryId`.
* **Built in prompts**: fixed app data, not persisted as editable entities.
* **Relationships**: `JournalTemplate` has no relationship to `DailyEntry`. Applying a template copies its body into `DailyEntry.content`. `DailyEntry` remains one per date and can have many `JournalNote` records.
* **Migration**: increment the persisted Journal store version from 1 to 2. Add `templates: []` and default missing `starterChoiceMade` fields to `false`, preserving existing entries and notes.

**State transitions**:

| Current state | Trigger | Result |
| --- | --- | --- |
| No entry | Initial Journal load | Show the empty editor without creating an entry or opening the starter dialog |
| No entry, or empty entry with `starterChoiceMade: false` | User intentionally selects the date | Show the starter dialog |
| Starter dialog open | User selects a template, prompt, or blank | Create or update the entry, set `starterChoiceMade: true`, and open edit mode |
| Starter dialog open | User dismisses it | Do not change data; keep an existing empty entry unchanged, and leave a missing entry uncreated |
| Empty editor, no entry | User types and auto save fires | Create an entry with the typed content and `starterChoiceMade: false` |
| Entry has content, or `starterChoiceMade: true` | User selects the date | Show the existing entry without the starter dialog |

**API surface**:

There are no HTTP endpoints. These are local actions on the Journal store.

| Local action | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `listTemplates` | Read | none | Templates ordered by name | Browser profile only | Hydration or storage issue reported by the existing adapter |
| `createTemplate` | Create | `name`, `content` | New `JournalTemplate` with ID, `userId`, and timestamps | None, local | Empty field, name conflict, or save failure |
| `updateTemplate` | Update | `id`, `name`, `content` | Updated template and `updatedAt` | None, local | Missing template, invalid field, name conflict, or save failure |
| `deleteTemplate` | Delete | `id`, confirmed consent | No output | None, local | Missing template, cancelled confirmation, or save failure |
| `startDailyEntry` | Create or update | Local date, starter type, template ID or prompt ID when applicable | `DailyEntry` with content and `starterChoiceMade: true` | None, local | Stale template or save failure |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Open template manager | Template names and bodies | Hydrated `JournalTemplate` records, ordered by name |
| Create template | ID, `userId`, timestamps, name, body | `crypto.randomUUID()`, `null`, `getCurrentTimestamp()`, and validated form values |
| Select a date | Date key | Selected local calendar date formatted as `yyyy-MM-dd` |
| Detect intentional date selection | Whether to show a starter dialog | A calendar selection event, including the Today control; the route's initial selected date is not a selection event |
| Determine chooser eligibility | Entry content and prior choice | `DailyEntry.content` and `DailyEntry.starterChoiceMade` |
| List starter options | Saved templates, prompt labels, blank choice | Template records, fixed prompt constants, and the blank option |
| Apply a starter | Initial `DailyEntry.content` | Selected template body, selected prompt Markdown, or empty string |
| Create a daily entry | ID, date, `userId`, timestamps, and starter flag | `crypto.randomUUID()`, selected local date, `null`, `getCurrentTimestamp()`, and the selected starter action |
| Update a template | New `updatedAt` | `getCurrentTimestamp()` when the template changes |
| Edit a daily entry | Markdown content | Controlled `@atomic-editor/editor` value, saved through the existing one second debounce |

**Key invariants**:

* Template names are trimmed, nonempty, no longer than 100 characters, and unique without regard to case in the active hydrated store. A simultaneous write from another tab can bypass this check, as cross tab coordination is out of scope.
* Template Markdown must contain non whitespace text. There is no app level template count or body size limit; browser storage capacity remains the practical limit.
* Initial route load neither creates an empty entry nor opens the starter dialog. A starter is offered only after an intentional date selection and only when the entry body is empty and `starterChoiceMade` is false.
* A starter choice updates or creates the date's entry and sets `starterChoiceMade` in the same store action. Existing notes and entry identity remain intact.
* Editing entry content does not clear an already true `starterChoiceMade` value.
* Template content is copied, never linked. Later edits or deletion cannot change an entry already created from that template.
* Template records use `userId: null` and remain outside account sync. The field exists for compatibility with the Journal ownership model, not as an authorization rule.
* Cross tab mutations use current Journal persistence behavior. No lock, merge, or conflict prompt is added.

**Security model**:

Templates are local to the current browser profile. There is no server endpoint, account authorization, public access, sync, or publishing. Anyone with access to that browser profile can access the local templates, following the existing Journal storage boundary. The feature adds no regulated data or external data transfer.

**Configuration required**: None.

**Critical test scenarios**:

* Happy path: load the Journal without creating an entry, deliberately select an empty date, create and apply a template, and verify the editor opens with only its Markdown body and saves normally, verifies **AC-1**, **AC-2**, **AC-4**, and **AC-5**.
* Happy path: choose each fixed prompt and blank, then verify each choice sets `starterChoiceMade` and preserves any existing notes, verifies **AC-3** and **AC-5**.
* Failure case: reject empty names, empty bodies, overlong names, and duplicate names without regard to case; dismissing the dialog must not create or change an entry, verifies **AC-2** and **AC-6**.
* Failure case: migrate version 1 Journal data, reload, dismiss a chooser without changing data, and exercise the existing IndexedDB fallback or save failure reporting without losing entries or notes, verifies **AC-6**, **AC-7**, and **AC-8**.
* Authorization: no server access is added; confirm templates remain browser local and are not sent through account sync, verifies **AC-7**.

## Build plan

1. Extend the Journal model and store with template records, `starterChoiceMade`, version 2 migration, and the local actions needed to create and apply a template, satisfies **AC-2**, **AC-5**, **AC-7**, and **AC-8**.
2. Deliver the first usable path: create a named Markdown template from the Journal header, select an empty date, apply it, and continue writing in the editor, satisfies **AC-1**, **AC-2**, **AC-4**, and **AC-5**.
3. Complete template editing and deletion, validation, fixed prompt and blank choices, dismissal, and handling for reflection created empty entries, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, and **AC-6**.
4. Add focused store and component tests for migration, CRUD, validation, prompt choices, existing notes, stale templates, storage failures, accessibility, and the no entry initial load, satisfies **AC-1** through **AC-8**.

## Consequences

**Positive**:

* Users can reuse their own Markdown structure without changing how daily entries are stored or edited.
* Existing writing and notes remain independent from the templates that started them.
* The feature uses the existing Journal store, editor, dialog, and storage fallback.

**Negative / tradeoffs**:

* Templates stay in one browser profile and are not available on another device or account.
* Concurrent changes from different tabs can overwrite each other, matching current Journal persistence.
* Uncapped template bodies can use the browser's available storage; the existing fallback has lower capacity than IndexedDB.

**Neutral**:

* The Journal migration must add defaults without changing existing entry or note content.
* The nullable `userId` field does not add sync. Future sync or marketplace publication requires its own adapter and sharing rules.

## Follow-up

* [ ] Keep public template sharing and marketplace publishing in the separate scope feature 65, not in this local templates build.

## References

**Project sources**:

* `docs/scope/web/scope.md`, feature 63 and feature 65
* `AGENTS.md`, Journal storage, confirmation, and account sync conventions
* `docs/specs/web/0003-journal.md`, Journal data model, local storage, and editor behavior
* `web/src/features/journal/AGENTS.md`, Journal conventions and integration notes
* `web/src/features/journal/stores/journal-store.ts` and `web/src/features/journal/types/journal.ts`
* `web/src/app/routes/my/Journal.tsx`, `web/src/features/journal/components/Calendar/Index.tsx`, and `web/src/features/journal/components/DailyEntry/Index.tsx`
* `web/src/features/journal/components/Notes/Index.tsx` and `web/src/features/journal/components/SessionReflection/Index.tsx`