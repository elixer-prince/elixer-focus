# Postmortem: Sync wipe could delete account data on next sign in (2026-12-07)

| | |
|---|---|
| **Severity** | SEV3 (latent data loss, caught before release) |
| **Duration** | Introduced with account data sync; detected and fixed same day, 2026-12-07 |
| **User impact** | None observed. No user hit the bug. Had it shipped, a session invalidation followed by re-login would have silently deleted the account's synced tasks, sessions, journal, and settings on the server |
| **Status** | Resolved |

## Summary

A code review of the uncommitted sync changes found that the session invalidation path in `useSync` wiped local stores while sync adapter subscriptions were still live. Each wiped store diffed against its cache and enqueued delete mutations into the persisted outbox. On the next sign in, those deletes would push to the server and, under last write wins, soft delete the user's real cloud data. The same review surfaced a second data loss path: wiped singleton stores (profile, timer settings, sleep schedule) would upload fresh defaults that beat real server rows. The fix stops the coordinator before wiping, stamps wiped singletons with epoch timestamps so they always lose conflict resolution, clears tracked intervals fully, and adds a regression test.

## Timeline

_All times America/Bogota (UTC-5)._

- **2026-12-07, time unknown**: Review of the uncommitted sync and music player changes ran (`docs/reviews/2026-12-07-alpha.md`). The reviewer flagged the wipe ordering bug as a blocker.
- **2026-12-07, time unknown**: Root cause confirmed by tracing `handleInvalidated`, `wipeSyncedData`, `enqueueDiffs`, and `SyncService::applyEntity` last write wins comparison.
- **2026-12-07, time unknown**: Fix implemented in the working tree: `stop()` now runs before `wipeSyncedData()`, wiped singletons carry epoch `createdAt`/`updatedAt`, the profile reset uses `setState` instead of `updateProfile`, session history clears `trackedIntervals` and reinitializes tracking, and a new `useSync-invalidation.test.ts` covers the outbox staying empty.
- **2026-12-07, time unknown**: `npx vitest run` on touched test files passed (28 tests) and `tsc -b web --force` was clean per the review.

## Root cause

Two ordering and timestamping weaknesses combined:

1. **Wipe before stop.** `handleInvalidated` called `wipeSyncedData()` and only then `stop()`. The wipe issued roughly ten `setState` calls while adapter `subscribe` listeners were still attached, so `enqueueDiffs` recorded a delete outbox item for every previously synced entity. `stop()` cleared the pending flush timer but not the already enqueued items, which persist in the sync store's outbox. The normal sign out path was safe only because React effect cleanup ran `stop()` before the next effect body's wipe; the invalidation path had no such ordering.
2. **Fresh timestamps on wiped defaults.** Wiped singleton stores kept or received `Date.now()` timestamps (`updateProfile` stamps `updatedAt`), so on the next account's first sign in migration the empty defaults would win last write wins against real server rows, including a different account signing in on the same browser.

The trigger was any 401 driven session invalidation followed by a re-login. The underlying weakness was that wipe code ran inside the live sync pipeline with no guard, and that "empty" local state was indistinguishable from "user deleted everything" under last write wins.

## Contributing factors

- The bug was latent: it required a specific sequence (session invalidation, then sign in) that normal testing did not exercise, and no alerting or monitoring covers outbox contents.
- The invalidation path and the sign out path had different ordering guarantees, and nothing documented that wipe must run after subscriptions detach.
- The review that caught it was a degraded review (same model family wrote and reviewed the code), so detection depended on a single pass.

## What went well

- The review process caught a silent data loss bug before it shipped, with a precise trace through coordinator, adapters, and the PHP merge engine.
- The fix was minimal and targeted: reorder two calls, stamp epoch timestamps, and add one regression test, rather than a broad refactor.
- Existing tests (28 across the touched files) passed unchanged, confirming the contract held.

## Action items

| Action | Type | Owner | Priority |
|---|---|---|---|
| Commit the fix and keep `useSync-invalidation.test.ts` as the regression lock | Prevent | Engineer | P0 |
| Add a comment or spec note that synced data wipes must run only after `stopSyncCoordinator` detaches subscriptions | Prevent | Engineer | P2 |
| Consider an integration test that signs in, invalidates the session, signs back in, and asserts server rows survive | Detect | Engineer | P2 |
| Record wipe timestamp semantics (epoch sentinel) in spec 0006 account data sync | Prevent | Engineer | P2 |

## Lessons

Wiping local state is a sync operation, not just a UI reset: it must be ordered against the live pipeline and its timestamps must lose conflict resolution by design. The durable takeaway belongs in spec `docs/specs/_root/0006-account-data-sync/`: any future wipe or reset path needs the same stop first, epoch timestamp treatment, and a regression test proving the outbox stays clean.
