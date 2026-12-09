# 0008. Gate lastSyncVersion on a completed migration

**Date**: 2026-12-07
**Status**: Accepted

## Summary

This decision closes a data loss hole in account data sync (a feature that copies your tasks, journal, and settings between your devices). Today, if the very first full upload (the migration that sends all your local data to the server) fails for good, a later ordinary sync can still move the client past the "never synced" mark. Once that mark moves, the full upload never runs again, so any local data that was never uploaded stays stuck on the one device. The fix is one rule: the client stays at the "never synced" mark (lastSyncVersion stays 0) until a full migration is acknowledged by the server, and only the migration may run while it is at that mark. It is a client only change on web and mobile, with no server or database change.

## Context

Account data sync (spec 0006) has two upload shapes. The first sign in on a device runs a migration: one full batch carrying every local entity, sent with lastSyncVersion 0 (the "I have never synced" marker). After that, ordinary syncs send only the outbox (the queue of local edits) with the last known version, and the server returns only what changed since then.

The client decides which shape to run from one value: lastSyncVersion. In `startLeaderWork`, lastSyncVersion 0 means run the migration, and any other value means run an ordinary flush. The migration itself retries a failed batch up to 3 times with 5 second waits, which matches spec 0006 AC-25.

The hole is what happens after the migration gives up. The migration leaves lastSyncVersion at 0 and sets an error, which is correct so far. But nothing stops an ordinary sync from running later. A local edit, a focus change, or the five minute interval all call `requestSyncNow`, which reaches `runSync` and posts the outbox with lastSyncVersion 0. The server treats lastSyncVersion 0 as a full sync and returns the whole server state, and `applySyncResult` then writes that server version into lastSyncVersion. From that moment lastSyncVersion is no longer 0, so the migration never runs again for the life of that install.

The result is silent, permanent data loss across devices. Any local entity that was never part of the migration payload and was never edited on its own (so never entered the outbox) is now stranded on the original device and never reaches the account. A `/debug` run reproduced this: after a migration that 500s four times, one successful `requestSyncNow` moved lastSyncVersion to 5 while the local task was still unuploaded.

The force that shapes the fix is that lastSyncVersion is doing double duty. It is both "the version I last pulled" and, at 0, "I have never completed a full upload". The second meaning is only trustworthy if nothing but a completed migration can move it off 0.

## Requirements

**User stories**:
- As a signed in user, I want my full local data uploaded before the app switches to ordinary syncing, so a failed first migration can never leave my data stranded on one device.
- As a developer, I want one migration gate rule shared by the web and mobile coordinators, so the two clients cannot drift apart.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: While lastSyncVersion is 0, the client never runs the ordinary outbox flush; only the full migration request may run.
- **AC-2**: lastSyncVersion advances past 0 only after the migration request returns a server response (the server acknowledged the full batch).
- **AC-3**: A migration that fails all 3 retries leaves lastSyncVersion at 0, keeps local data intact, and preserves the outbox.
- **AC-4**: After a migration that gave up, the next pull trigger (app focus, visibility change, five minute interval, or reconnect) runs the migration again instead of an ordinary flush.
- **AC-5**: On migration success the diff caches are refreshed, the outbox is kept, and an ordinary flush is scheduled, so edits made during the retry window are sent as diffs, with nothing lost and nothing sent twice.
- **AC-6**: The same gate applies to the mobile coordinator (`app/services/sync/`) as to the web coordinator (`web/src/features/sync/`).
- **AC-7**: No new persisted field is added; "migration not yet done" is inferred from lastSyncVersion being 0.
- **AC-8**: This migration gate does not change the server or sync API contract; lastSyncVersion 0 already means a full sync on the server. Other API fields remain governed by spec 0006, including the request only `initialSync` marker for theme reconciliation.
- **AC-9**: While a migration is in progress (including its retry delays) the coordinator stays marked syncing, so a pull trigger cannot start a second concurrent migration.

## Options considered

### Option 1: Block ordinary sync until migration succeeds

While lastSyncVersion is 0, `runSync` does not run. Any pull trigger routes to the migration instead. lastSyncVersion moves off 0 only from a migration response.

**Pros**:
- Makes "lastSyncVersion 0 means never fully uploaded" always true, which is the invariant the whole design leans on.
- Small, local change in each coordinator; this gate needs no schema or API change.

**Cons**:
- Edits made while migration keeps failing wait in the outbox rather than syncing, so a user who is offline through a long migration sees an error and their new edits do not send until migration succeeds.

### Option 2: Flush diffs but pin the version at 0

Let the ordinary flush send outbox diffs during the gap, but never let `applySyncResult` move lastSyncVersion past 0 until a migration succeeds.

**Pros**:
- Local edits still reach the server during a migration outage.

**Cons**:
- The client sends outbox diffs with lastSyncVersion 0, so the server returns full state every time, which is wasteful and blurs the migration versus ordinary distinction.
- Needs a separate "migration done" signal to know when to stop pinning, which reintroduces the extra state Option 1 avoids.

### Option 3: Keep today's behavior

Migration runs only on a fresh leader start; an ordinary flush may advance lastSyncVersion at any time.

**Pros**:
- No change at all.

**Cons**:
- The reported data loss: a failed migration followed by any successful ordinary sync strands unuploaded local data forever.

## Decision

**Chosen option**: Option 1: Block ordinary sync until migration succeeds

While lastSyncVersion is 0 the client runs only the migration; lastSyncVersion advances past 0 only from a migration response, and the outbox is preserved across the migration and flushed after it succeeds. The same rule ships on web and mobile.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`) · `vercel-react-native-skills` (`boostbrothers/agent-skills-fe`, `.agents/skills/vercel-react-native-skills/`)

## Rationale

Option 1 is the only one that makes the "0 means never fully uploaded" reading of lastSyncVersion trustworthy, which is the single value both coordinators already branch on. Options 2 and 3 keep the ambiguity that caused the loss: Option 2 still advances the version from a non migration response unless a new signal is added, and Option 3 is the bug itself. The tradeoff (edits wait in the outbox while migration fails) is acceptable because the outbox is persisted, so nothing is lost, and the migration already surfaces an error to the user. Keeping the outbox on success (AC-5) closes the small window where an edit made during the retry loop is not yet in the migration payload, so it is sent as a diff on the next flush rather than dropped. Inferring the state from lastSyncVersion (AC-7) avoids a new persisted field that could disagree with the version.

## Feature design

**Data model sketch**:
No schema change and no new persisted field. The client sync store keeps its existing shape (`outbox`, `lastSyncVersion`, `status`, `featureStatus`, `lastError`, `lastSyncedAt`, `clockOffsetMs`, `isSyncing`). "Migration not yet done" is the condition `lastSyncVersion === 0`.

**State transitions**:
The sync state machine from spec 0006 is unchanged in its states, but the guard is explicit: while `lastSyncVersion === 0` the client is in the migrating state (or error after a permanent failure) and may not enter the ordinary syncing state. A migration response moves it to synced, after which ordinary syncing and offline transitions behave as before. A failed migration keeps the existing error status (no new status value); the indicator shows the migration error message.

**API surface**:
| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| /api/sync (migration) | POST | lastSyncVersion:0 (req), full feature keyed payload | serverVersion, serverTime, conflicts, state | bearer | unchanged |
| /api/sync (ordinary) | POST | lastSyncVersion:int > 0 (req), outbox feature keyed payload | serverVersion, serverTime, conflicts, state | bearer | unchanged |

This decision adds no request or response fields. Spec 0006 defines the current sync API fields, including the request only `initialSync` marker for theme reconciliation. This decision changes only which existing request shape the client sends while lastSyncVersion is 0.

**Value sourcing** (every value each action produces, computes, or displays names where it comes from):
| Action | Value produced / displayed | Source |
|---|---|---|
| decide which sync to run | migration or ordinary | derived from `lastSyncVersion === 0` in the sync store |
| advance the version | new lastSyncVersion | the migration response `serverVersion`, applied only on a migration response |
| retry after a permanent failure | a fresh migration | the next pull trigger (`requestSyncNow` from focus, visibility, interval, or reconnect) |
| refresh the diff caches after migration | new caches | `seedCaches()` reading current local state after `applyMergedState` |
| send edits made during migration | outbox diffs | the persisted sync store `outbox`, flushed after migration success |
| show status | error or syncing | the sync store `status` and `lastError` |

**Key invariants**:
- lastSyncVersion advances past 0 only from a migration response.
- While lastSyncVersion is 0, a single guard at the top of `runSync` runs the migration instead, so no trigger can run an ordinary flush.
- The coordinator stays marked syncing for the whole migration, including retry delays, so no second migration starts concurrently.
- Migration success refreshes the diff caches, keeps the outbox, and schedules an ordinary flush.
- No new persisted field is introduced.

**Security model**:
Unchanged. Requests stay scoped to the authenticated bearer user, and a client can only affect its own data. No new compliance scope applies.

**Configuration required**:
None.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: fresh sign in, migration succeeds, lastSyncVersion advances, outbox is empty, ordinary syncing begins, verifies **AC-1**, **AC-2**.
- Failure case: migration 500s all 4 attempts, lastSyncVersion stays 0, local data and outbox are intact, status is error, verifies **AC-3**.
- Retry trigger: after a permanent failure, `requestSyncNow` posts lastSyncVersion 0 (a migration) rather than an ordinary flush, verifies **AC-4**.
- Outbox during migration: an edit during the retry window, then migration succeeds, the caches are refreshed and the edit is sent on the following flush exactly once, verifies **AC-5**.
- Concurrency: a pull trigger during a migration retry delay does not start a second migration, verifies **AC-9**.
- Mobile parity: the same gate and outbox handling in `app/services/sync/`, verifies **AC-6**.
- No new field and unchanged contract: the sync store shape is unchanged and the existing contract test still passes, verifies **AC-7**, **AC-8**.

## Build plan

Ordered for the Skateboard approach (thinnest usable whole first, then grow). The thinnest whole is the web gate plus one web test that proves the version stays 0 and a later trigger re-runs migration; mobile and the outbox window grow from there.

1. Web coordinator (`web/src/features/sync/services/sync-coordinator.ts`): add one guard at the top of `runSync` that calls `runMigration` and returns when `lastSyncVersion === 0`, so every trigger (leader flush, follower `request-sync`, `requestSyncNow`) routes to migration, satisfies **AC-1**, **AC-4**.
2. Web coordinator: on migration success call `seedCaches()` then `scheduleFlush()` after `applySyncResult`, keep the outbox, and advance the version only from the migration response, satisfies **AC-2**, **AC-5**.
3. Web coordinator: keep the coordinator marked syncing across the whole migration including the retry delays, clearing it only on success or permanent failure, so a concurrent pull trigger cannot start a second migration, satisfies **AC-9**.
4. Web tests (`web/src/features/sync/__tests__/`): migration failure leaves the version at 0 with the outbox intact, a later `requestSyncNow` re-runs migration, migration success refreshes the caches and flushes the during migration outbox once, and a trigger during a retry delay starts no second migration, satisfies **AC-1** to **AC-5**, **AC-9**.
5. Mobile coordinator (`app/services/sync/sync-coordinator.ts`): mirror the same gate, cache refresh, and syncing across retries, satisfies **AC-6**, **AC-9**.
6. Mobile tests (`app/services/sync/`): mirror the web scenarios, satisfies **AC-6**, **AC-9**.
7. Confirm no persisted field was added and the existing sync contract test still passes, satisfies **AC-7**, **AC-8**.

## Consequences

**Positive**:
- A failed first migration can never strand local data; the version stays 0 until the full upload is acknowledged.
- One gate rule shared by web and mobile, so the clients stay in step.
- This migration gate changes neither the server schema nor the API fields. Theme reconciliation's `initialSync` marker is a separate API extension defined by spec 0006.

**Negative / tradeoffs**:
- While migration keeps failing, new edits wait in the outbox and do not send until migration succeeds; an offline user sees an error and their edits are delayed.
- Pull triggers now branch on the version (migration versus ordinary), a small extra branch to reason about in each coordinator.

**Neutral**:
- Relies on lastSyncVersion 0 as the "not yet migrated" signal rather than a new field.
- Spec 0006 stays as is; this is follow on hardening of its migration step, the same way spec 0007 hardened the chunk step.

## Follow-up

- [ ] Reconcile spec 0006 migration and state machine wording with this gate during `/sync`, so the two specs do not disagree.
- [ ] Consider, out of scope here, a distinct "migration pending" status for a long lived migration failure instead of the generic error.
- [ ] AC-9 (staying syncing across retry delays) was added from the independent cross check; it closes a real window where a concurrent trigger could start a second migration.
- [ ] The migration path refreshes the diff caches (`seedCaches`) to avoid the known re upload gotcha for entities learned from the migration pull; the ordinary pull path still carries that bounded gotcha.

## Migration plan

**Strategy**: no migration needed (client only, no schema change).
**Phases**:
1. Ship the web gate and its tests.
2. Ship the mobile gate and its tests.
**Rollback**: revert the commit; the change is client side only and no persistent data is affected.
**Risks**: a signed in session that is mid migration when the update ships simply keeps retrying the migration, which is the intended behavior.