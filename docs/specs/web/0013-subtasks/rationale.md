# Rationale · 0013 · Nested subtasks

## Context

At the time this feature was designed, the Tasks matrix stored reusable `Task` records and had no child hierarchy. The feature needed arbitrary nesting, but Calendar and Profile treated a `Task` as a standalone record. Subtasks therefore had to leave Task completion, Calendar behavior, and Profile counts and activity unchanged. Spec [0012](../0012-personal-url-structure.md) later moved task management into a shared drawer with one level of Subtasks visible at a time.

Task state is persisted in the version 5 `tasks-storage` key. The migration from version 4 is defined by spec [0015](../0015-task-due-dates-priority/index.md). The Calendar coordinator serializes writes across tabs, persists before broadcasting, and can be active in an older open tab after a new version is loaded. A task only storage format cannot safely accept new fields from an older writer, and an older coordinator does not know Subtask commands.

Subtasks were first rendered inside matrix cards. The current drawer shows one parent level at a time. Subtask title editing uses explicit Save and Cancel actions and cancels on an outside click; spec [0001](../0001-inline-task-editing.md) confirms that moving focus alone does not save.

## Options considered

### Option 1: Extend the existing coordinator with separate Subtask storage

Keep `Task` unchanged, add a versioned Subtask collection under its own storage key, and include that state in the Calendar coordinator command boundary.

**Pros**:

* Reuses the current task ownership, Web Lock, command queue, and cross tab broadcast.
* A legacy Task writer cannot overwrite the separate Subtask key.
* Task deletion and Subtask deletion can be handled in one ordered state change.

**Cons**:

* The coordinator must persist and roll back one additional key, and detect older owners that cannot process new commands.
* The model and coordinator need focused migration, failure, and cross tab tests.

### Option 2: Add a separate Subtask coordinator

Keep a separate Subtask store and introduce another lock, command queue, and broadcast channel alongside the Calendar coordinator.

**Pros**:

* Subtask state and its command contract remain isolated from existing Task commands.
* A Subtask coordinator can evolve without changing Calendar command types.

**Cons**:

* Task deletion and Subtask deletion cross two independently ordered state owners, so races can leave orphan records.
* The app would operate two coordination systems for one task tree and need reconciliation between them.

### Option 3: Replace Task records with one recursive Task model

Represent both existing Tasks and checklist items as Task records with parent links.

**Pros**:

* One record type could support shared editing and completion operations.
* Parent relationships would be available to any Task consumer.

**Cons**:

* Calendar and Profile currently treat every Task as a standalone reusable task, so consumers would need new filtering and counting rules.
* Replacing the current Task model broadens migration risk beyond the Subtask feature.

## Rationale

The app already routes task writes through one coordinator that serializes changes across tabs. Keeping one write owner avoids a race between deleting a Task and deleting its Subtask tree. Keeping Subtasks in a separate key protects them from older code that rewrites only `tasks-storage`, while leaving the established Task shape intact for Calendar and Profile.

The older coordinator cannot safely process a new Subtask command, so the feature must detect that case and prevent a false success. Asking the older tab to refresh is simpler and safer than operating a second lock and later reconciling two state owners. The feature remains local and does not add a service, endpoint, or dependency.