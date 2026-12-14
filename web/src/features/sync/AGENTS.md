# Account data sync

## Overview

Syncs signed in user data across devices through one `POST /api/sync` endpoint. Feature adapters extract local entities, diff them against cached JSON, and queue outbox mutations. The coordinator pushes debounced, applies merged state, and pulls on focus, visibility change, and a 10 second interval. Web tabs elect one leader through a Web Lock plus BroadcastChannel, mirroring the timer coordinator. Conflicts resolve with last write wins on client `updatedAt`; the server never overrides client timestamps. Spec [0006](../../../../docs/specs/_root/0006-account-data-sync/index.md).

## Key files

| File                                 | Owns                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `stores/sync-store.ts`               | Persisted outbox, lastSyncVersion, per feature status, clockOffsetMs     |
| `services/sync-api.ts`               | `postSync` request and `SyncApiError` subtype classification             |
| `services/sync-coordinator.ts`       | Leader election, diff caches, enqueueDiffs, migration, retry, broadcast  |
| `services/sync-registry.ts`          | Feature adapters (`extract`/`apply`/`subscribe`) for all synced features |
| `hooks/useSync.ts`                   | Lifecycle: start while authenticated, pull triggers, sign out wipe       |
| `components/SyncStatusIndicator.tsx` | Global and per feature sync status display                               |

## Conventions

- Every synced entity carries client ISO 8601 UTC `createdAt` and `updatedAt`. Adapters must apply merged entities with those wire timestamps intact through one atomic `setState`, never through per field setters that stamp a fresh `updatedAt`, or last write wins ping pongs across devices.
- Singleton adapters (`timerSettings`, `activeTimer`, `sleepScheduleSettings`, `profile`, `themeSettings`) send no `id`; `apply` skips when the pull returns `null`. The active timer adapter omits untouched local defaults. Send only the latest queued mutation for each singleton feature because the API accepts one entity per singleton.
- Theme initialization is a one time account reconciliation per browser, separate from the version 0 full migration. The server returns an existing account theme even when its `synced_at` predates the browser cursor, and inserts the local value only when the account has none. Clear the browser marker only after the returned value applies successfully.
- Preserve a theme choice made after initial reconciliation starts. Apply the response, restore and queue the latest local choice, and keep it pending until its regular update is acknowledged.
- Apply remote themes only when their names are in `validThemeNames`, preserve their wire timestamps, and do not enqueue remote application as a local change.
- `completedSessions` and `trackedIntervals` carry an `idempotencyKey`; deletes travel as outbox items with `deletedAt`.
- Estimate `clockOffsetMs` as server time minus local time at request send. Outgoing `updatedAt` and `deletedAt` shift by this offset before send; skew over 30 seconds logs a warning.
- Follower tabs accept legacy `SYNC_COMPLETE` messages without a finite `clockOffsetMs`; derive it from a valid `serverTime` and local receipt time, or use zero if `serverTime` is invalid.
- `applyMergedState` sets `coordinator.applying` so store subscriptions do not re-enqueue while applying.
- `FeatureAdapter.apply` may be asynchronous. Await every apply before advancing `lastSyncVersion`; active timer restores go through the timer coordinator and must not requeue remote state.
- Register a new synced feature by adding an adapter in `sync-registry.ts`, a matching entry in the backend `SyncService` FEATURES map, and contract fixture coverage.
- Background sync carries verified asset metadata under `backgroundAssets` and the `backgroundSettings` singleton. Do not send R2 keys, signed URLs, or file bytes; the backgrounds feature owns first collection reconciliation and transient upload state.

## Gotchas

- Diff caches refresh after `applyMergedState` via `seedCaches`, keeping them in sync with applied state.
- Pull responses are incremental since `lastSyncVersion`; `apply` must merge by id, not replace local state.
- Wire timestamps must parse with `Date.parse`; naive `Y-m-d H:i:s` strings parse as local time and shift values in non-UTC zones.
- Wipes must run `stop()` before clearing stores so adapter subscriptions detach first; wiping while subscribed enqueues delete outbox items that delete server data on the next sign in. Wiped singleton stores carry epoch `createdAt`/`updatedAt` so cleared defaults always lose last write wins.

## Related specs

- [0006 account data sync](../../../../docs/specs/_root/0006-account-data-sync/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
