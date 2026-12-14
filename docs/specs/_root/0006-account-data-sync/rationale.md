# 0006. Account data sync · rationale

Decision record for spec 0006. The build spec lives in [index.md](index.md).

## Context

The web app persists feature data in browser localStorage. The Expo sync foundation stores credentials in SecureStore and its outbox in AsyncStorage, but the shared task, Subtask, and timer settings stores remain memory only; the other mobile feature adapters are absent. The shared user accounts spec (0005) established a common identity and Sanctum bearer token model across platforms. The backup and recovery spec (0004) proved a tested restore path before sync depends on the production database as the only copy.

A user who starts as a guest on web, then on mobile, then signs in on both should not lose data. The server becomes the source of truth after first sign in. Each device pushes its local data on first sign in, the server merges with last write wins, and thereafter all devices sync incrementally. The sync endpoint uses the existing Sanctum token with data:read and data:write abilities. The web client coordinates sync across tabs with a BroadcastChannel leader (like the timer coordinator). Mobile feature parity remains a target, not a completed implementation.

## Options considered

### Option 1: Full feature parity sync with batch endpoint (chosen)

One bidirectional POST /api/sync endpoint with feature keyed payload. Client generated UUIDs, client timestamps for LWW, debounced push, focus/interval pull, offline queue, BroadcastChannel tab coordination. Mirrors the timer coordinator pattern for cross tab leadership.

**Pros**:

- Single endpoint simplifies client and server implementation
- Feature keyed payload allows independent evolution of each feature's data shape
- Client timestamps for LWW avoids server clock dependency and works offline
- BroadcastChannel tab coordination reuses existing proven pattern
- Offline queue with exponential backoff handles real world connectivity

**Cons**:

- Full state payloads can be large (mitigated by chunking over 100 KB and incremental versions)
- Client trusted timestamps require all devices to have reasonably correct clocks
- Soft deletes add a deletedAt field to every entity table

### Option 2: Per feature REST endpoints with WebSocket push

Separate endpoints per feature (GET/POST /api/tasks, /api/journal, etc.) plus Laravel Reverb WebSocket for real time push to all connected clients.

**Pros**:

- More RESTful, granular caching possible
- WebSocket gives true real time updates without polling

**Cons**:

- Many more endpoints to build, test, and maintain
- WebSocket adds infrastructure complexity (Reverb, scaling, connection management)
- Mobile background WebSocket behavior differs from web; adds platform specific code
- Offline queue must handle WebSocket disconnect and replay
- Over engineering for the current scale and team size

### Option 3: CRDT or operational transform library

Use a library like Yjs or Automerge for automatic conflict free merging.

**Pros**:

- Mathematically sound conflict resolution
- Handles concurrent edits gracefully

**Cons**:

- Significant learning curve and bundle size
- Requires all data to fit the CRDT model (not all our types do)
- Server must also run the CRDT logic or accept opaque blobs
- Debugging merge issues is notoriously difficult
- Overkill for last write wins requirement

## Rationale

The batch endpoint (Option 1) is the simplest approach that meets all requirements. It reuses the existing REST/Axios stack, the Sanctum token model from spec 0005, and the BroadcastChannel coordinator pattern from spec 0005. Client generated UUIDs and client timestamps for LWW work naturally with offline first because the client can create entities and assign timestamps without a server round trip. The feature types have well defined local store shapes (tasks, journal, calendar, sleep, brain dump, timer, session history, profile, music); a feature keyed payload lets each evolve independently. Chunking over 100 KiB handles the occasional large payload without complicating the common case. The timer coordinator pattern for cross tab leadership is already proven in production (spec 0005); reusing it for sync avoids a new coordination mechanism. Option 2 adds WebSocket infrastructure that the team does not yet operate and that behaves differently on mobile. Option 3 introduces CRDT complexity that is not needed for the stated last write wins requirement.

## Contract correction (2026-12-06)

The first build derived the server schema from this spec's original data model sketch, which invented fields the shipped client types do not have (`rrule`/`title` on calendar series, `start_at`/`end_at` on occurrences, `sleep_at`/`wake_at` timestamps and `quality`/`notes` on sleep records, `is_archived` on brain dump thoughts, `duration_seconds`, `date`/`recovery_minutes` on sleep recovery entries, `is_recommended` handling on songs). `/check verify` proved every real payload fails: `sleepScheduleSettings` alone returns HTTP 500 (`NOT NULL constraint failed: sleep_schedule_settings.target_duration_minutes`), and calendar, sleep record, and session payloads fail the same way. The correction makes the client feature store shapes canonical (they are governed by their own specs: calendar 0007, sleep schedule 0008, brain dump 0009, tasks 0013 to 0015, journal 0003) and rebuilds the server schema and `SyncService` maps to match. It also adds the missing pieces the sketch glossed over: `createdAt`/`updatedAt` on every entity (several local types lack them and LWW plus incremental pull cannot work without them), ISO 8601 UTC serialization on pull (naive `Y-m-d H:i:s` parses as local time and shifts `dueAt` in non-UTC zones), a `sleepRecoveryEntries` web adapter, custom songs only for `musicSongs`, `last_mutation_id` instead of `is_archived`, `duration_in_seconds`, and epoch millisecond `bedAt`/`wakeAt` columns. AC-28 pins the contract with a round trip test so the two sides cannot drift again.

## Cursor and client coverage correction (2026-12-07)

The server uses client `updatedAt` for last write wins, but it uses its own `synced_at` timestamp to find changes after a sync version. This prevents a late offline write with an old client timestamp from being skipped by another device. The migration adds and backfills `synced_at` on each entity table, and `SyncService` stamps it on every accepted write. (basis: `2026_12_07_000000_add_synced_at_to_sync_tables.php`, `SyncService::applyEntity`, and `SyncService::pull`)

The chunked request now carries each feature subset as raw `chunkJson` with a `chunkSha256` hash of those exact bytes. `payloadSha256` groups chunks and is not recomputed by the server. Spec 0007 owns the integrity contract. The migration gate in spec 0008 keeps `lastSyncVersion` at zero until the full migration succeeds, on both web and mobile. (basis: spec 0007, spec 0008, and the web and mobile sync coordinators)

The Expo client has sync coordination, a persisted outbox, and adapters for tasks, subtasks, and timer settings. Its shared entity stores remain memory only, and the other mobile feature adapters are absent. The full mobile parity requirement remains open rather than being recast as complete. (basis: `app/services/sync/sync-registry.ts`, `app/services/sync/sync-store.ts`, and `app/services/shared-stores.ts`)

## Active timer extension (2026-12-08)

Active countdown state has a different lifecycle from timer settings and completed history. The account therefore gets one typed `active_timers` row per user, keyed by `user_id`, while `timer_settings`, `completed_sessions`, and `tracked_intervals` remain in their current entities. The row carries the complete session snapshot, uses an absolute UTC `ends_at` for running timers and exact `paused_remaining_seconds` for paused timers, and is removed with its account. Timer commands and transitions update its client `updated_at`; display ticks do not.

The existing `POST /api/sync` path remains the account boundary. It already supplies user ownership, Sanctum abilities, per user rate limiting, client timestamp last write wins, offline outbox delivery, and server `synced_at` pulls. A dedicated timer API was rejected because it would create a second persistence and reconciliation path. A single active controller was rejected because its lease and takeover behavior adds coordination not needed for this MVP; any signed in web session can control the snapshot and the latest client timestamp wins. Untouched local defaults are omitted on first sign in so they cannot replace an existing account timer.

Remote snapshots pass through the existing timer coordinator rather than writing directly to stores. The adapter can await the coordinator restore, which applies under the timer lock, updates countdown and session stores together, preserves wire timestamps, broadcasts to open tabs, and avoids enqueueing the remote state as a local mutation. This keeps timer commands and account restores on one coordination boundary. Running and paused restoration use the stored absolute end time and exact remaining seconds respectively. The run ID identifies completion history, while the transition ID and interval kind identify tracked interval history across repeated observations.

The countdown sync is web only. Guest timers stay local, mobile timer settings remain separate, mobile countdown UI stays deferred, and notifications and reflection UI state remain local to each web session. (basis: `web/src/features/countdown-timer/services/timer-coordinator.ts`, `web/src/features/sync/services/sync-coordinator.ts`, `web/src/features/sync/services/sync-registry.ts`, and the active timer requirements in [index.md](index.md))

## Theme sync extension (2026-12-08)

### Context

The web theme store persists a selected theme name, but it has no client timestamp and no sync adapter. The theme registry already provides the supported values. The web coordinator sends every adapter snapshot during first sign in, but an account that has already completed migration only sends later outbox changes. Therefore, a new theme adapter must initialize existing accounts as well as new accounts, without treating a browser default as a newer choice than an existing account preference. (basis: `web/src/stores/theme.ts`, `web/src/config/themes.ts`, `web/src/features/sync/services/sync-coordinator.ts`, and `web/src/features/sync/services/sync-registry.ts`)

### Options considered

#### Option 1: Add a theme settings singleton to the existing sync endpoint (chosen)

Store one `theme_settings` row per account and add a `themeSettings` adapter to the current web sync flow. A request only `initialSync` marker lets the server insert the local value only when the account has no saved theme. (basis: existing sync registry and account keyed singleton patterns)

**Pros**:

- Reuses account ownership, authorization, offline outbox, pull cursor, and conflict handling already operated by the project
- Keeps theme preference separate from profile data and gives each browser the same account value
- An insert only initialization rule protects an existing account theme from an unmodified local default

**Cons**:

- Adds a table, a persisted browser marker, and a small theme specific branch in the sync service
- Theme sync remains web only until the Expo app has a theme feature

#### Option 2: Add the theme field to the profile singleton

Reuse the existing profile row and adapter by adding a theme field to profile data. (basis: `profiles` singleton in `SyncService` and the profile adapter)

**Pros**:

- Avoids a new server table
- Keeps account preferences in one existing record

**Cons**:

- Couples an appearance preference to display name and bio updates, so stale profile writes can affect theme state
- Requires profile store and adapter changes even though the theme store owns the value today

#### Option 3: Keep theme local or add a separate theme endpoint

Leave theme selection in local storage, or add a dedicated endpoint and its own reconciliation behavior. (basis: the current local theme store and existing `POST /api/sync` boundary)

**Pros**:

- Local storage needs no server migration, while a dedicated endpoint could isolate the setting from general sync payloads

**Cons**:

- Local only behavior does not meet the cross browser requirement
- A separate endpoint duplicates authentication, retry, polling, and conflict handling already provided by account sync

### Rationale

Option 1 reuses the service that already handles cross device account state and leaves the theme store as the owner of the selected value. A separate table avoids coupling theme edits to profile edits. The current theme store has no timestamp, and browsers with a nonzero sync cursor do not rerun full migration. A persisted `themeSyncInitialized` marker plus a request only `initialSync` flag handles both cases: the server returns an existing account theme directly even when its `synced_at` is older than the browser cursor, or creates one from the first browser when none exists. Legacy local values receive migration timestamps, and later user selections update `updatedAt`. The unique `user_id` key makes concurrent first writes safe when the server inserts only if absent. The web registry remains the source of valid theme names, while the backend checks the input shape without maintaining a duplicate theme catalog. (basis: account sync spec 0006, `SyncService::applyEntity`, the sync coordinator, and Postgres unique key and atomic insert practices)

A theme selection made after the initial request starts is a newer user action, not an unmodified local default. The browser applies the account response first, then restores that selection and sends it as a regular update, with the existing server time offset ensuring it wins last write wins. This adds a brief possible theme transition during first sync but avoids silently losing an explicit user choice. (basis: AC-21, AC-40, and offline outbox durability)

## Stopwatch state extension (2026-12-08)

The live Stopwatch belongs on the existing per user `activeTimer` singleton, not in completed session history or a second sync entity. A nullable nested JSON `stopwatchState` preserves the countdown columns and their database checks while allowing the web coordinator to synchronize its elapsed milliseconds, segment timestamp, and mode return intent. The existing sync service already maps JSON values and preserves client timestamps, so this extension needs one nullable column and no new endpoint or conflict rule.

The field remains optional for older clients and nullable for rows created before this change. The web adapter restores absent or null state as idle at zero, then applies future commands through the existing timer coordinator so local persistence and browser tab broadcasts remain atomic. Guest state remains local, and Expo continues syncing timer settings without active timer state. (basis: [Stopwatch mode spec 0018](../../web/0018-stopwatch-mode/index.md), `web/src/features/countdown-timer/services/timer-coordinator.ts`, `web/src/features/sync/services/sync-registry.ts`, and `backend/app/Services/SyncService.php`)

The saved `stopwatch` mode also uses the existing `timer_settings.timer_mode` string column. The client already owns the allowed settings values and the server maps that field without a database enum or additional validation, so no migration or new server behavior is needed for the mode value. (basis: AC-42, `backend/database/migrations/2026_12_06_000000_create_sync_tables.php`, and the existing timer settings adapter)

## Background sync extension (2026-12-14)

Background titles and the active choice extend the existing account sync endpoint. Each browser needs a one time full collection reconciliation even when its global sync cursor has already advanced, so the web coordinator sends `backgroundInitialSync` until it has applied both the asset collection and singleton setting. Normal title and selection changes then use the existing outbox and client timestamp last write wins flow. This avoids a second account sync path and keeps file transfer outside the sync payload. (basis: spec 0020 AC-9, `web/src/features/sync/services/sync-coordinator.ts`, `web/src/features/sync/services/sync-registry.ts`, and `backend/app/Services/SyncService.php`)

The server accepts only title changes for an existing live, owner scoped asset. Upload completion owns asset creation and verified media fields; the dedicated delete endpoint owns tombstones after R2 deletion. The active selection can reference only a live asset owned by the account. The browser persists metadata and the initialization marker, never media bytes, object keys, or signed URLs. (basis: spec 0020 AC-9 and AC-10, `backend/app/Http/Controllers/Api/SyncController.php`, `backend/app/Services/SyncService.php`, and `web/src/features/backgrounds/stores/background-store.ts`)

## References

**Project sources** (verifiable, in this repo):
- `AGENTS.md` (root): stack, build approach (Skateboard), conventions
- `docs/specs/_root/0005-shared-user-accounts/index.md`: Sanctum token model, device_name, abilities
- `docs/specs/_root/0004-account-data-backup-recovery/index.md`: backup gate before sync depends on Neon
- `docs/specs/web/0005-idle-session-overrun/index.md`: timer coordinator BroadcastChannel pattern
- `docs/specs/_root/0002-shared-code-package.md`: shared Task, Subtask, TimerSettings contracts
- `docs/specs/_root/0007-chunked-sync-payload-integrity.md`: per chunk byte integrity and chunk request shape
- `docs/specs/_root/0008-migration-gate-sync-version.md`: migration only while `lastSyncVersion` is zero
- `web/src/features/countdown-timer/services/timer-coordinator.ts`: BroadcastChannel leader election reference implementation
- `web/src/features/sync/services/sync-registry.ts` and `app/services/sync/sync-registry.ts`: current client adapter coverage
- `web/src/features/sync/services/sync-coordinator.ts`: initial migration and incremental outbox behavior
- `web/src/stores/theme.ts` and `web/src/config/themes.ts`: selected theme persistence and supported theme registry
- `docs/specs/web/0020-custom-page-backgrounds/index.md`: private media lifecycle and background sync contract
- `web/src/features/backgrounds/stores/background-store.ts`: persisted background metadata and local reset behavior
- `web/src/features/sync/services/sync-registry.ts` and `web/src/features/sync/services/sync-coordinator.ts`: background adapters and per browser initial reconciliation
- `web/src/features/settings/theme/AGENTS.md` and `web/src/features/sync/AGENTS.md`: theme and sync area conventions
- `backend/app/Services/SyncService.php`: server feature mapping and singleton upsert behavior
- `backend/app/Http/Controllers/Api/SyncController.php`: accepted background payload fields and validation
- `backend/tests/Feature/BackgroundSyncTest.php`: owner scoped metadata sync and initial reconciliation coverage
- `backend/database/migrations/2026_12_07_000000_add_synced_at_to_sync_tables.php`: server cursor column and backfill
- `backend/app/Http/Controllers/Api/AuthController.php`: token issuance with abilities

**Practices & standards**:
- Last write wins with client timestamps for offline first sync
- Soft delete pattern with deleted_at for syncable entities
- BroadcastChannel for cross tab coordination in single page apps
- Exponential backoff for offline queue retry
- Idempotent upsert by client generated UUID
- Per user rate limiting on authenticated endpoints
- Additive migrations for live schemas, unique keys for singleton ownership, and insert only initialization for first writes
- Validate request shape at the API boundary, and keep the supported theme catalog in its existing client registry

**Links** (web verified only, `sources+links` level only):
- none verified