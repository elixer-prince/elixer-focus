# 0006. Account data sync

**Date**: 2026-12-06
**Status**: In Progress

## Summary

Spec 0006 defines account sync for tasks, journal entries, calendar events, sleep records, brain dump thoughts, timer settings, session history, profile details, custom music songs, and web theme and background preferences. The web preferences reuse the existing sync contract so signed in browsers share account settings; guest preferences remain local, and private background files stay in R2. Expo has no theme or background feature today, and its remaining sync parity work is still unfinished.

## Requirements

**User stories**:

- As a user, I want my tasks, journal, calendar, sleep schedule, brain dump, timer settings, session history, profile, and custom songs to be the same on web and mobile after I sign in so that I can switch devices without losing work.
- As a signed in web user, I want my selected theme to be the same across my web browsers so that my account looks consistent on each device.
- As a signed in web user, I want my saved background details and active choice to be the same across my browsers so that I can use the same private media without syncing the files themselves.
- As a guest user, I want my existing local data to become part of my account when I sign up so that nothing I created is lost.
- As a user, I want changes I make on one device to appear on my other devices within seconds so that my workflow is uninterrupted.
- As a user, I want the app to work fully offline so that I can keep working during a commute or outage and have changes sync when I reconnect.
- As a signed in web user, I want my active countdown to follow me across web sessions and let me control it from any signed in web session so that I can continue the same timer on another device.
- As a signed in web user, I want my live Stopwatch value to follow me across web sessions without becoming a completed session.
- As a guest user, I want my active countdown to remain local so that account sync does not change guest timer behavior.

**Acceptance criteria**:

- **AC-1**: On first sign in on a device, all local data for all supported feature types (tasks, subtasks, journal entries, journal notes, calendar recurrence series, calendar rule segments, scheduled occurrences, sleep schedule settings, sleep actual records, sleep recovery entries, brain dump thoughts, timer settings, an active timer snapshot when one exists, completed sessions, tracked intervals, profile display name, profile bio, custom music songs, the selected web theme, background asset metadata, and the active background setting) uploads as one logical migration. Untouched active timer defaults are omitted. The request also uses `backgroundInitialSync` for the one time full background reconciliation in AC-43; media bytes never enter sync. Small migrations use one request; larger migrations use the chunk protocol in AC-19.
- **AC-2**: The server merges uploaded data with any existing server data for the account using last write wins based on the client provided updatedAt timestamp for each entity. The merged result returns in the sync response.
- **AC-3**: After first sign in, any local create, update, or delete pushes to the server within two seconds (debounced). Critical actions (delete, task completion) push immediately without debounce.
- **AC-4**: On web, the client pulls from the server on app focus or visibility change, after every successful push, and on a 10 second interval while its coordinator is active.
- **AC-5**: Sync uses a single POST /api/sync endpoint accepting a feature keyed payload (tasks, journal, calendar, sleepSchedule, brainDump, timer, activeTimer, sessionHistory, profile, music, themeSettings, backgroundAssets, and backgroundSettings) with upserts (id, updatedAt, all fields) and deletions (id, deletedAt), except for the background asset restrictions in AC-43. The response mirrors the request data shape plus a conflicts array, a serverTime timestamp, and a new serverVersion number; request only control fields such as `initialSync` and `backgroundInitialSync` are omitted. `activeTimer`, `timerSettings`, `sleepScheduleSettings`, `profile`, `themeSettings`, and `backgroundSettings` are singletons sent without an `id` and upserted by the authenticated user's `user_id`, subject to the initial theme rule in AC-39 and background reconciliation rule in AC-43.
- **AC-6**: The client sends its lastSyncVersion (integer) with each request. The server maintains a `sync_versions` table mapping each version to a server timestamp and returns rows whose server stamped `synced_at` is later than that timestamp. Client owned `updatedAt` and `deletedAt` remain the last write wins values, not the pull cursor. A client at version 0 runs only the full migration and advances its version only after the migration succeeds, as specified in spec 0008. After an incremental pull, the client advances to the returned server version only after every adapter applies and persists its data. If any apply fails, the client retains its prior version so the next pull can retry those rows.
- **AC-19**: Payloads over 100 KiB are split into chunks. Each chunk carries `chunkIndex`, `totalChunks`, `payloadSha256`, raw `chunkJson`, and `chunkSha256`, the SHA 256 hash of those exact chunk bytes. The server verifies `chunkSha256`, stores each chunk with a one hour time to live, and reassembles the payload when all chunks arrive. `payloadSha256` groups chunks and is not recomputed by the server. Clients retry only transient network failures, 5xx responses, and 429 responses, retrying an individual failed chunk rather than resending successful chunks; fail fast on other 4xx responses. Follow AC-25 for retry limits and `Retry-After`, as specified in spec 0007.
- **AC-20**: Singleton entities (timer_settings, active_timers, sleep_schedule_settings, profile, theme_settings, background_settings) are upserted by user_id on the server, not by client generated id. The client sends these without an id field; the server creates or updates the single row for the user, except that an initial theme write follows AC-39 and background collection reconciliation follows AC-43.
- **AC-21**: The sync response includes a serverTime field (ISO 8601 UTC). Clients with clock skew adjust local timestamps by the offset (serverTime - localTimeAtSend) before applying LWW. A skew exceeding 30 seconds logs a warning.
- **AC-22**: BroadcastChannel sync coordination uses message types: SYNC_START (leader elected), SYNC_PROGRESS (feature completed), SYNC_COMPLETE (full merged state broadcast), SYNC_ERROR (error details), LEADER_ELECTION (candidate announcement). Payloads carry feature name, entity counts, version, and error code when applicable.
- **AC-23**: Outbox mutations carry an idempotencyKey (UUID v4) for append-only entities (completed_sessions, tracked_intervals). The server deduplicates by idempotencyKey within a 24 hour window. Updates and deletions are idempotent by entity id.
- **AC-24**: Sync status indicator shows global state (pending/synced/error) with per-feature breakdown on hover. Error subtypes: network, unauthorized, rate_limited, server_error, validation_error. Last successful sync timestamp displayed.
- **AC-25**: First sign in migration transforms local data to server schema: local IDs become client UUIDs (preserved), local timestamps become updatedAt, deletedAt omitted for active entities, singleton entities (timer_settings, active_timers, sleep_schedule_settings, profile, theme_settings, background_settings) sent without id. An active timer is included only when the local snapshot represents a genuine timer state, not untouched defaults. The request also uses `backgroundInitialSync` for the one time full background reconciliation in AC-43; media bytes never enter sync. Migration is one logical full batch; it may use chunk requests under AC-19. Retry transient network failures and 5xx responses up to three times with five second delays. Retry 429 responses up to three times after the `Retry-After` delay. Fail fast on other 4xx responses and keep `lastSyncVersion` at 0.
- **AC-26**: Rate limiting is 60 requests per minute per user_id across all devices. The limit is shared across a user's tokens. Exceeding returns 429 with a `Retry-After` header. The client waits at least that long before retrying, even if it exceeds the exponential backoff ceiling; when no header is present, it uses the AC-8 backoff.
- **AC-27**: Mobile credentials are stored in SecureStore. When the active sync coordinator receives a 401, it attempts credential based token refresh through the existing Sanctum login flow. If refresh is unavailable or fails, sync waits for a later foreground trigger. This contract does not promise operating system background execution.
- **AC-28**: The sync wire contract is pinned by a contract test that feeds each client adapter's real `extract()` output through `POST /api/sync` and asserts the merged state round trips back into the client stores losslessly. Any drift between client entity shapes and server field maps fails the test.
- **AC-7**: Conflicts (same entity modified on multiple devices between syncs) resolve automatically with last write wins using client updatedAt. The server includes detected conflicts in the response for logging; the client applies LWW without user prompts.
- **AC-8**: The app works fully offline. Reads and writes succeed locally. Mutations queue in a local outbox and retry with exponential backoff when connectivity returns. Background title and selection changes queue under AC-43; background upload, preview, and removal require network access under spec 0020. A sync status indicator shows pending, synced, or error state.
- **AC-9**: The sync endpoint requires a valid Sanctum bearer token with data:read and data:write abilities. Requests without these abilities receive 403. Rate limiting is per user (60 requests per minute).
- **AC-10**: On web, multiple tabs coordinate so only one tab performs sync at a time using a BroadcastChannel leader election (mirroring the timer coordinator pattern). Other tabs receive the merged state via BroadcastChannel.
- **AC-11**: On mobile (Expo), the sync architecture uses SecureStore for credentials, durable local entity storage, and a persisted outbox. It pulls when the app returns to foreground and on an active five minute interval. This contract does not promise operating system background execution.
- **AC-12**: When a signed in user signs out on a device, all synced data for that account, including `themeSettings`, `backgroundAssets`, and `backgroundSettings`, is wiped from local storage on that device. The theme resets to the theme store's existing default, and the theme and background initialization markers reset. The server data remains intact. The user can continue as a guest with fresh local storage.
- **AC-13**: When a user deletes their account, all server data for that account, including its `theme_settings`, `background_assets`, and `background_settings` rows, is hard deleted only after the private background media purge succeeds as required by spec 0020 AC-11. Local copies on devices become orphaned guest data (no account link, user can continue using the app).
- **AC-14**: Deletion of a syncable entity with a `deleted_at` field (task, journal entry, calendar event, and similar records) is a soft delete on the server. The tombstone syncs to all clients, which remove the entity locally. Background asset tombstones are written only by the dedicated asset deletion endpoint after object deletion succeeds; sync requests cannot write them, as defined in AC-43. Singleton settings, including the profile, theme, and background preferences, are not tombstoned; they are removed only when the account is deleted under AC-13.
- **AC-15**: No automatic retention or archival of synced user data. The user controls data deletion. Abandoned or unreferenced background objects are cleaned up under the media lifecycle in spec 0020 AC-11.
- **AC-16**: Large sync payloads (over 100 KiB) chunk into multiple requests automatically, as specified in AC-19.
- **AC-17**: Client generated UUIDs are the entity identifiers. The server upserts by ID. The server never generates IDs for client entities.
- **AC-18**: Client updatedAt timestamps are trusted for last write wins conflict resolution. The server does not override updatedAt on write.
- **AC-29**: Signed in web sessions share and can control one account active timer. The shared state includes running, paused, or idle status; current session type and cycle progress; current session duration and progress; pause remaining time; adaptive break override; and stable run identity. Guest timer state remains local.
- **AC-30**: Active countdown sync is web only. Mobile timer settings continue to sync separately, and this contract does not add a mobile countdown feature. Timer settings, completed session history, and tracked intervals remain in their existing sync entities; notifications and reflection UI state remain local to each web session.
- **AC-31**: Signing out clears synced timer state from that device without deleting the account timer row. Account deletion removes the account timer row with the user's other server data.
- **AC-32**: A running active timer restores from its absolute UTC `endsAt`, including when the end time is in the past and overrun is being tracked. A paused timer restores its exact `pausedRemainingSeconds`. Timer state snapshots and their `updatedAt` change on timer commands and transitions, never on display ticks.
- **AC-33**: The `activeTimer` payload uses the existing Sanctum `data:read` and `data:write` abilities, per user rate limit, client owned `createdAt` and `updatedAt`, and server maintained `synced_at` pull cursor. The server returns timestamps as ISO 8601 UTC and does not replace the client `updatedAt` value.
- **AC-34**: `FeatureAdapter.apply` may return `void` or a promise, and the sync coordinator awaits every apply before advancing `lastSyncVersion`. The active timer adapter returns the promise from the timer coordinator restore command; it resolves only after the snapshot is applied under the existing timer lock, countdown and session stores are updated atomically, and the snapshot is persisted and broadcast to other tabs. Remote state is not requeued as a local mutation. A failed apply retains the previous cursor for retry.
- **AC-35**: On first sign in, a genuine local active timer snapshot participates in the existing client `updatedAt` last write wins merge; untouched local defaults are absent and cannot replace an account timer. A fresh browser with no local snapshot restores the account timer. Offline commands keep their distinct transition identities while the latest snapshot wins by `updatedAt`; web sessions discover remote changes through existing pulls on focus, visibility change, and the 10 second interval.
- **AC-36**: Repeated observation of one completed timer run produces one completed session identified by `timerRunId`. Repeated observation of one tracked interval transition produces one tracked interval identified from its shared `transitionId` and interval kind. Distinct offline transitions remain distinct history events.
- **AC-37**: A signed in web user who selects a supported theme queues the `themeSettings` singleton locally within two seconds and sends it through the existing `POST /api/sync` flow within two seconds unless initial reconciliation is still in flight. Other signed in web browsers apply the account theme on their next pull, within 10 seconds while active or on focus. Guest theme choices remain local.
- **AC-38**: `themeSettings` contains the selected theme and client owned `createdAt` and `updatedAt` timestamps, is identified by the authenticated user's `user_id`, and uses last write wins for changes after initial reconciliation. When upgrading a local theme value without timestamps, the client sets both timestamps to the migration time; a later user selection changes only `updatedAt`. Timestamps use ISO 8601 UTC. The server validates `theme` as a nonempty string of at most 100 characters. The web client only applies themes in `validThemeNames`; an unknown remote theme is ignored without blocking other sync data or advancing the local theme store to an invalid value. Remote application preserves the returned timestamps and does not enqueue a new local mutation.
- **AC-39**: Each web browser reconciles its local theme with the account once, including browsers whose `lastSyncVersion` is already greater than zero when theme sync is introduced. It sends an initial sync marker with its local theme. If the account already has a `theme_settings` row, the server returns that row directly even when its `synced_at` is older than the browser cursor, and that account value wins. Otherwise the server creates the row from the local value. The server handles simultaneous initial writes by keeping the first row created for that account. The browser clears its marker only after applying the returned value successfully; later theme changes use AC-38.
- **AC-40**: If a user selects a theme after the initial request is sent but before its response is applied, the client preserves that selection in the outbox. It calculates the AC-21 clock offset from the response `serverTime` and request `localTimeAtSend`, applies the account response, then restores and queues the latest local selection as a regular update. Its locally stored `updatedAt` is set so the outgoing timestamp after offset adjustment is at least one millisecond later than the returned account `updatedAt`. The server resolves that update through normal last write wins. A failed request retains the selection and outbox item for retry; the pending local change clears only after the regular update is acknowledged.
- **AC-41**: The web `activeTimer` singleton may contain a nullable `stopwatchState` object with status `idle`, `running`, `paused`, or `stopped`, nonnegative integer `elapsedMilliseconds`, nullable `segmentStartedAt`, and boolean mode return flags. Running state requires a timestamp; other states have a null timestamp. Missing or null state from older rows restores as idle at zero. The server validates and round trips the nested object without changing countdown fields, constraints, or last write wins behavior.
- **AC-42**: The existing `timerSettings` singleton accepts and round trips `timerMode` values `pomodoro`, `adaptive`, and `stopwatch`. Pomodoro remains the default. The `stopwatch` value uses the existing string column and client timestamp last write wins rule; no new endpoint or column is added.
- **AC-43**: The existing `POST /api/sync` endpoint carries web background metadata as `backgroundAssets` and the `backgroundSettings` singleton. Each asset has `id`, `title` (at most 100 characters), server verified `mediaType`, `contentType`, and `sizeBytes`, plus client owned `createdAt` and `updatedAt`; sync may rename only an existing live asset and cannot create an asset, change verified media fields, or write its tombstone. Pulls return tombstones, and a tombstoned asset cannot be restored by a stale update. The singleton has nullable `activeBackgroundId`, `createdAt`, and `updatedAt`, no `id`, and may select only a live asset owned by the same account. Removing the active asset sets the selection to null through the dedicated delete endpoint. A request only `backgroundInitialSync` marker returns the account's full asset collection and setting even when the browser's global sync cursor is already ahead; the browser clears its persisted marker only after applying both. Title and selection updates use the existing client timestamp last write wins rule. File bytes, R2 object keys, and signed URLs never enter sync payloads or persisted background state. The upload and deletion lifecycle is defined in spec 0020.

**Current implementation note (2026-12-07)**: Web sync registers the feature types implemented at that time. The Expo registry currently has adapters for tasks, subtasks, and timer settings only. Its outbox is persisted in AsyncStorage, but the shared entity stores are memory only. Mobile sync runs on foreground and an active five minute interval, and refreshes credentials after a 401; no operating system background task is configured. Mobile feature parity and durable entity storage are still required; this note does not narrow the acceptance criteria above.

**Theme implementation note (2026-12-08)**: At the time of this note, the theme store persisted only `currentTheme`, and neither sync registry had a theme adapter. The web theme adapter is now implemented under AC-37 through AC-40; Expo still has no theme feature.

**Background implementation note (2026-12-14)**: The web sync registry and Laravel merge service now carry verified background metadata and the active background setting. Each browser uses `backgroundInitialSync` to fetch the full account collection even when its global sync cursor is already ahead. The detailed media lifecycle and storage contract live in spec 0020.

## Decision

**Chosen option**: Option 1: Full feature parity sync with batch endpoint

One POST /api/sync endpoint with feature keyed payload, client UUIDs, client timestamps for last write wins, debounced push, focus/interval pull, offline queue with exponential backoff, BroadcastChannel tab coordination on web, mirrored architecture on mobile. Theme and background preferences extend this same endpoint as web only singletons; each uses its own initial reconciliation rule.

**Implementation skills**: `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `vercel-react-native-skills` (`boostbrothers/agent-skills-fe`, `.agents/skills/vercel-react-native-skills/`) · `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`) · `laravel-best-practices` (`laravel/boost`, `.junie/skills/laravel-best-practices/`)

## Feature design

**Data model sketch** (corrected 2026-12-06: the client feature store shapes are canonical; the server schema mirrors them. The first version of this sketch invented fields the clients do not have, which made every real sync payload fail):

| Entity | Primary key | Required fields | Nullable fields | Relationship |
| --- | --- | --- | --- | --- |
| `tasks` | `id` (uuid, client generated) | `user_id` (bigint FK), `title` (string), `category` (enum), `is_completed` (bool), `is_selected` (bool), `created_at` (timestamp), `updated_at` (timestamp) | `description` (text), `completed_at` (timestamp), `default_duration_minutes` (int), `archived_at` (timestamp), `due_at` (timestamp), `deleted_at` (timestamp) | Belongs to user; has many subtasks |
| `subtasks` | `id` (uuid, client generated) | `user_id` (bigint FK), `task_id` (uuid FK), `title` (string), `is_completed` (bool), `position` (int), `created_at` (timestamp), `updated_at` (timestamp) | `parent_subtask_id` (uuid FK, nullable), `deleted_at` (timestamp) | Belongs to user and task; self referential parent |
| `journal_entries` | `id` (uuid, client generated) | `user_id` (bigint FK), `date` (date), `content` (text), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user; has many notes |
| `journal_notes` | `id` (uuid, client generated) | `user_id` (bigint FK), `daily_entry_id` (uuid FK), `title` (string), `content` (text), `note_type` (enum: quick, reflection), `created_at` (timestamp), `updated_at` (timestamp) | `session_id` (uuid, nullable), `mood` (string, nullable), `image_urls` (json array), `deleted_at` (timestamp) | Belongs to user and daily entry |
| `calendar_recurrence_series` | `id` (uuid, client generated) | `user_id` (bigint FK), `task_id` (uuid FK), `start_date` (date), `is_active` (bool), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user and task; has many rule segments and occurrences |
| `calendar_recurrence_rule_segments` | `id` (uuid, client generated) | `user_id` (bigint FK), `series_id` (uuid FK), `effective_from` (date), `frequency` (enum: daily, weekly, monthly), `interval` (int), `created_at` (timestamp), `updated_at` (timestamp) | `effective_through` (date), `weekdays` (json int array), `monthly_mode` (enum), `month_day` (int), `weekday` (int), `weekday_ordinal` (text, stores int 1 to 5 or the string `last`), `start_time` (string HH:MM), `duration_minutes` (int), `end_date` (date), `occurrence_count` (int), `deleted_at` (timestamp) | Belongs to user and series |
| `calendar_scheduled_occurrences` | `id` (uuid, client generated) | `user_id` (bigint FK), `task_id` (uuid FK), `date` (date), `title` (string), `category` (enum), `is_completed` (bool), `is_skipped` (bool), `created_at` (timestamp), `updated_at` (timestamp) | `series_id` (uuid FK, nullable), `segment_id` (uuid FK, nullable), `start_time` (string HH:MM, nullable), `duration_minutes` (int, nullable), `description` (text), `completed_at` (timestamp), `deleted_at` (timestamp) | Belongs to user, task, and optionally series and segment |
| `sleep_schedule_settings` | `user_id` (bigint, PK) | `user_id` (bigint FK), `target_sleep_duration_minutes` (int), `created_at` (timestamp), `updated_at` (timestamp) | `wake_time` (string HH:MM, nullable), `bed_time_override` (string HH:MM, nullable), `deleted_at` (timestamp) | Belongs to user; one per user |
| `sleep_actual_records` | `id` (uuid, client generated) | `user_id` (bigint FK), `sleep_date` (date), `bed_at` (bigint epoch ms), `created_at` (timestamp), `updated_at` (timestamp) | `wake_at` (bigint epoch ms, nullable), `deleted_at` (timestamp) | Belongs to user |
| `sleep_recovery_entries` | `id` (uuid, client generated) | `user_id` (bigint FK), `legacy_event` (json, arbitrary object passed through verbatim), `reason` (enum: unmatchedWake, invalidEvent, duplicateSleepDate), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user; sleep schedule migration recovery records |
| `brain_dump_thoughts` | `id` (uuid, client generated) | `user_id` (bigint FK), `content` (text), `last_mutation_id` (string), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user |
| `timer_settings` | `user_id` (bigint, PK) | `user_id` (bigint FK), `focus_duration` (int), `short_break_duration` (int), `long_break_duration` (int), `session_count_limit` (int), `attribute_session_overrun` (bool), `timer_mode` (string: pomodoro, adaptive, stopwatch), `adaptive_break_ratio` (decimal), `updated_at` (timestamp) | `created_at` (timestamp), `deleted_at` (timestamp) | Belongs to user; one per user |
| `active_timers` | `user_id` (bigint, PK) | `user_id` (bigint FK), `status` (checked text: idle, running, paused), `current_session_type` (checked text: Focus, Short Break, Long Break), `current_session_count` (int), `session_duration_seconds` (int), `session_progress_seconds` (int), `transition_id` (uuid), `created_at` (`timestamptz`), `updated_at` (`timestamptz`) | `segment_started_at` (`timestamptz`), `ends_at` (`timestamptz`), `paused_remaining_seconds` (int), `timer_run_id` (uuid), `active_run_duration_seconds` (int), `adaptive_break_override_seconds` (int), `stopwatch_state` (nullable JSON object) | Belongs to user; one per user; removed with account |
| `completed_sessions` | `id` (uuid, client generated) | `user_id` (bigint FK), `session_type` (enum: Focus, Short Break, Long Break), `duration_in_seconds` (int), `completed_at` (timestamp), `updated_at` (timestamp) | `created_at` (timestamp), `idempotency_key` (string), `deleted_at` (timestamp) | Belongs to user |
| `tracked_intervals` | `id` (uuid, client generated) | `user_id` (bigint FK), `kind` (enum: idle, overrun), `started_at` (timestamp), `created_at` (timestamp), `updated_at` (timestamp) | `ended_at` (timestamp, nullable), `session_id` (uuid, nullable), `idempotency_key` (string), `deleted_at` (timestamp) | Belongs to user |
| `profiles` | `user_id` (bigint, PK) | `user_id` (bigint FK), `display_name` (string), `updated_at` (timestamp) | `bio` (text), `created_at` (timestamp) | One per user |
| `theme_settings` | `user_id` (bigint, PK) | `user_id` (bigint FK), `theme` (text), `created_at` (`timestamptz`), `updated_at` (`timestamptz`) | | One per user; removed with account |
| `background_assets` | `id` (uuid, client generated) | `user_id` (bigint FK), `title` (text, max 100 characters), `media_type` (image or video), `content_type` (text), `size_bytes` (bigint), `created_at`, `updated_at` (`timestamptz`, client timestamps), `synced_at` (`timestamptz`, server cursor) | `deleted_at` (`timestamptz`, sync tombstone) | Belongs to user; at most ten live assets; media fields are verified by the upload service |
| `background_settings` | `user_id` (bigint, PK) | `created_at`, `updated_at` (`timestamptz`, client timestamps), `synced_at` (`timestamptz`, server cursor) | `active_background_id` (uuid) | One per user; composite FK references an asset owned by the same user; application validation requires it to be live |
| `music_songs` | `id` (uuid, client generated) | `user_id` (bigint FK), `title` (string), `src` (string), `is_custom` (bool), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user; custom songs only, recommended defaults stay local |
| `sync_versions` | `version` (int, PK) | `version` (int), `timestamp` (datetime) | | Internal: maps sync version to server timestamp for incremental pull |
| `sync_chunks` | `id` (bigint, PK) | `user_id` (bigint FK), `payload_sha256` (string), `chunk_index` (int), `total_chunks` (int), `payload` (json string containing raw `chunkJson`), `created_at` (timestamp), `expires_at` (timestamp) | | Internal: temporary chunk storage; each chunk hash is verified before storage |

Every synced entity table also has a server maintained `synced_at` value that is not sent on the wire. It marks when the server accepted a write and drives incremental pulls. The client remains the source of `updated_at` and `deleted_at`.

`active_timers` uses `user_id` as its primary key, so each account has at most one active timer snapshot. A running timer requires `segment_started_at` and `ends_at`; `ends_at` may be in the past while overrun is tracked. A paused timer requires `paused_remaining_seconds`. An idle timer has no active run. Timestamps use `timestamptz`, and countdown duration values use integer seconds. The nullable `stopwatch_state` JSON field stores one live Stopwatch state independently; it does not change the countdown checks. The row is removed when its owning account is deleted.

**Wire contract rules** (the part the first build got wrong):

- Entity JSON field names are exactly the client adapter field names (camelCase), listed per feature in the API surface below. The server maps them to snake_case columns and never invents fields the client does not send.
- Every synced entity carries client generated `createdAt` and `updatedAt` as ISO 8601 UTC strings. Local types that lack timestamps today (calendar series, segments, occurrences; sleep settings, records, and recovery entries; music songs; singleton settings and profile; completed sessions; theme settings) gain them as required client fields, with persisted store migrations where the shape is persisted. On first sign in migration, existing entities without timestamps get `createdAt = updatedAt =` migration time; completed sessions set `createdAt = updatedAt = completedAt` because a session only exists once completed.
- Sleep record instants `bedAt` and `wakeAt` are epoch milliseconds on the wire and stored as `bigint`, matching the client types exactly.
- Pull responses serialize every timestamp as ISO 8601 UTC (with `Z`), converted in `SyncService::rowToEntity`. Clients parse wire timestamps with `Date.parse`; a naive `Y-m-d H:i:s` string parses as local time and silently shifts `dueAt` and friends in non-UTC timezones.
- JSON fields (`imageUrls`, `weekdays`, `legacyEvent`, `stopwatchState`) travel as JSON values on the wire and round trip decoded; the server stores them in json columns and returns them as arrays or objects, never strings.
- `weekdayOrdinal` travels verbatim as `1 | 2 | 3 | 4 | 5 | "last"`; the server column is text so `"last"` is not lost.
- When a pull returns `null` for a singleton entity (no server row yet), the client `apply` skips the update and keeps local state; it never indexes into an empty result.
- `isRecommended` never appears on the wire; the `musicSongs` adapter filters to `isCustom === true` before extract.
- Singleton entities (`timer_settings`, `active_timers`, `sleep_schedule_settings`, `profiles`, `theme_settings`, `background_settings`) are upserted by `user_id` and carry `updatedAt` like every other entity so LWW works across devices. The `activeTimer`, `timerSettings`, `sleepScheduleSettings`, `profile`, `themeSettings`, and `backgroundSettings` wire entities have no `id`; the server identifies them by the authenticated user's `user_id`.
- `themeSettings` carries the selected theme as `theme`. The optional boolean request only flag `initialSync` is not stored. On initial reconciliation the server creates the row only if none exists; an existing account row is returned unchanged even when its `synced_at` is older than the client's cursor.
- Background `backgroundAssets` carries only `id`, `title`, verified `mediaType`, `contentType`, `sizeBytes`, and client `createdAt` and `updatedAt`. Sync can rename a live asset but cannot create one, change verified media fields, or write a tombstone; pulls return deletion tombstones. `backgroundSettings` carries `activeBackgroundId` (nullable), `createdAt`, and `updatedAt`. The request only `backgroundInitialSync` marker is not stored; it returns the full account collection and setting regardless of the global cursor.
- R2 object keys, signed URLs, and file bytes are never part of the sync wire contract or persistent browser state. The upload, read URL, deletion, and object cleanup flows are defined in spec 0020.
- `activeTimer` timestamp fields (`createdAt`, `updatedAt`, `segmentStartedAt`, and `endsAt`) and `stopwatchState.segmentStartedAt` use ISO 8601 UTC strings on the wire. The singleton's remaining values follow the typed `active_timers` row; countdown duration and progress values are integer seconds. `stopwatchState.elapsedMilliseconds` is a nonnegative integer.
- `music_songs` syncs custom songs only (`isCustom === true`); recommended default songs are merged locally on every client and are never uploaded.
- `sleep_recovery_entries` syncs the sleep schedule migration recovery records (`legacyEvent`, `reason`) so every device converges on the same recovery list.

Client entity tables with client generated IDs have a unique index on `user_id, id` to support upserts. Soft delete via `deleted_at` applies to syncable entities except singleton entities (`timer_settings`, `active_timers`, `sleep_schedule_settings`, `profiles`, `theme_settings`, `background_settings`). These singletons use `user_id` as the primary key and are upserted by `user_id` on the server; the client sends them without an `id` field. They are removed only when the owning account is deleted. Background asset tombstones can only be created by the dedicated delete endpoint after the corresponding private object is deleted.

**State transitions**:

Sync state machine (client side):
- `uninitialized` → `migrating` (first sign in, uploading local data) → `synced` (server acknowledged merge) → `syncing` (periodic push/pull) ↔ `offline` (network down, queueing mutations) → `syncing` (reconnect, flush queue) → `error` (persistent failure, user action needed)
- While `lastSyncVersion` is 0, only migration runs. A failed migration keeps the version at 0, and the next sync trigger retries migration rather than flushing the outbox, as specified in spec 0008.
- Theme reconciliation transitions from `uninitialized` to `initial_sync_pending` to `initialized` after the merged account theme is applied. The initial request is retried through the persisted outbox when offline. Local selections made while it is in flight remain queued as normal updates and are sent after initialization.
- Background reconciliation transitions from `uninitialized` to `initial_sync_pending` to `initialized` after the full account asset collection and setting apply successfully. `backgroundInitialSync` is sent with the regular sync request, including at version 0, and is retried with that request after failure.

Chunked upload state machine (server side):
- `chunks_received` (partial) → `reassembling` (all chunks received) → `processing` (reassembled payload processed as normal sync) → `completed` or `failed`

Entity lifecycle (server):
- `created` (upsert with new id) → `updated` (upsert with newer updatedAt) → `soft_deleted` (deletedAt set) → `purged` (hard delete on account deletion or manual cleanup)

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/sync` | `POST` | `lastSyncVersion` (int, req), optional feature keyed entity arrays including `activeTimer` with nullable nested `stopwatchState`, `themeSettings` (`theme`, `createdAt`, `updatedAt`, optional boolean `initialSync`), `backgroundAssets` (metadata only), `backgroundSettings` (singleton), request only `backgroundInitialSync`, and `chunkIndex`, `totalChunks`, `payloadSha256`, `chunkJson`, and `chunkSha256` for chunked uploads | `serverVersion`, `serverTime` (ISO 8601 UTC), merged feature state including `activeTimer`, `themeSettings`, and background metadata (singleton is `null` if absent), and `conflicts` | Bearer token with `data:read` and `data:write` abilities | `401` invalid token, `403` missing abilities, `422` validation, ownership, or chunk hash error, `429` rate limited, `500` server error |

Each feature payload contains upserts and, where supported, deletion tombstones. Singleton features contain one entity without an `id`; `activeTimer`, `themeSettings`, and `backgroundSettings` are keyed by `user_id`. For `themeSettings`, the `initialSync` marker is request only: the server returns the existing account value even when its row is older than the client's pull cursor, or inserts the first local value. For backgrounds, `backgroundInitialSync` is request only and returns the complete account asset collection and setting regardless of the global cursor; the browser clears its marker only after applying both. Background asset sync can update titles on existing live rows, but verified media fields and deletion are owned by the dedicated background endpoints in spec 0020. For chunked uploads, the shared client builder sends each feature subset as raw `chunkJson` with `chunkSha256`; the server verifies the exact bytes before storing them. `payloadSha256` groups the chunks but is not recomputed. The response returns the merged state since the client's `lastSyncVersion`, using the server cursor `synced_at`, plus conflicts and `serverTime`. Spec 0007 owns the integrity rules. Spec 0008 owns the rule that version 0 can advance only after a successful full migration.

**Value sourcing**:

| Action | Value produced / displayed | Source |
| --- | --- | --- |
| First sign in migration upload | All local entities with client UUIDs and updatedAt | Web Zustand stores or, once implemented, durable mobile feature stores; the current mobile AsyncStorage outbox does not persist shared entity stores |
| Initial theme sync | Local selected theme and the one time `initialSync` marker | `theme-storage` currentTheme and local reconciliation marker; for legacy values without timestamps, `createdAt` and `updatedAt` are set to the theme store migration time |
| Account theme | The value applied by the web client | `theme_settings.theme` returned by `POST /api/sync`; it takes precedence when present during initial reconciliation |
| Background asset metadata | Saved asset title, verified media fields, and client timestamps | `background_assets` rows for the authenticated user; uploads register the row through the dedicated completion endpoint, while sync can only rename an existing live row |
| Active background selection | Selected asset UUID or null | `background_settings.active_background_id` and the matching live asset owned by the same user; null means use the built in theme |
| Initial background sync | Complete asset collection and account setting, even when the global cursor is ahead | Persisted `backgroundSyncInitialized` marker, request only `backgroundInitialSync` flag, and owner scoped rows |
| Background media bytes and URLs | Bytes transferred or temporary signed media URL | Direct private R2 transfer and Laravel asset endpoints in spec 0020; none are produced by account sync |
| Later theme change | The winning theme after competing edits | User selection updates the theme store `updatedAt`; the normal singleton last write wins merge compares that timestamp |
| Theme selection during initial sync | The selected theme retained after account state applies | The latest `themeSettings` outbox item queued after the initial request; its local `updatedAt` is compared with account `updatedAt` converted using `clockOffsetMs` |
| Theme clock offset | Server adjusted time for the preserved local selection | Response `serverTime` and `localTimeAtSend` captured when the initial request starts, as defined by AC-21 |
| Theme validation | Whether a theme can be applied on this browser | `validThemeNames` from `web/src/config/themes.ts`; unknown values do not alter the local theme |
| Sign out theme reset | Local theme after account data is wiped | Existing default value in `web/src/stores/theme.ts` |
| Sign out background reset | Empty asset collection, null active selection, and a cleared initialization marker | `useBackgroundStore.reset()` after account state and outbox are wiped |
| Active timer upload | Current account timer snapshot, only after a real timer state change | Web timer coordinator state and countdown/session stores; untouched local defaults are omitted |
| Saved timer mode upload | Selected timer mode and its client timestamp | `SessionState.timerMode` and the existing `timer_settings` singleton; Pomodoro is the default |
| Stopwatch state upload | Current live Stopwatch state nested in the active timer singleton | Coordinator snapshot `stopwatchState`; missing local state defaults to idle at zero |
| Active timer conflict | Winning timer snapshot | Client `updatedAt` last write wins, including queued offline changes |
| Stopwatch state restoration | Current live Stopwatch state, or idle at zero for legacy rows | `activeTimer.stopwatchState`, with absent or null state treated as the legacy default |
| Running timer restoration | Current remaining time and overrun | Absolute UTC `endsAt`; elapsed time is derived at restore and `endsAt` may already be past |
| Paused timer restoration | Exact remaining seconds | `pausedRemainingSeconds` from the account snapshot |
| Active timer pull | Account snapshot for this user | `active_timers` row returned by the existing `synced_at` incremental pull |
| Active timer application | Updated countdown and session stores in all open tabs | Awaited active timer adapter restore through the timer coordinator lock and BroadcastChannel |
| Server merge result | Merged entity state per feature | Server upsert by id (or user_id for singletons) with LWW on updatedAt |
| Push local changes | Upsert or deletion for changed entities | Local outbox queue (populated by store subscribers on create/update/delete) |
| Pull server changes | Incremental changes since lastSyncVersion | Server query via `sync_versions` and each entity row's server maintained `synced_at` |
| Conflict detection | Conflict objects in response | Server compares client updatedAt vs server updatedAt for each upserted entity |
| Sync status indicator | Pending / synced / error state (global + per-feature) | Local sync store state (queue length, last successful sync timestamp, last error) |
| Offline queue | Queued mutations with retry timestamps and idempotencyKey | Local outbox store (persisted) |
| Tab coordination | Single sync leader | BroadcastChannel election with SYNC_START, SYNC_PROGRESS, SYNC_COMPLETE, SYNC_ERROR, LEADER_ELECTION messages |
| Rate limit | 60 req/min per user_id across devices | Laravel rate limiter on user_id (shared across tokens) |
| Retry delay | Time before another request | Server `Retry-After` for 429 responses; otherwise AC-8 exponential backoff |
| Token abilities | data:read, data:write | Sanctum token abilities (added to existing token on first sync or at login) |
| Clock skew adjustment | serverTime offset applied to local timestamps | Sync response serverTime field (ISO 8601 UTC) |
| Chunked upload reassembly | Full payload from chunks | Server temp table keyed by user ID and `payloadSha256`; each raw chunk is verified with `chunkSha256` |
| Mobile token refresh | Fresh token after an unauthorized response | Credential based refresh in the mobile sync coordinator; sync triggers run on foreground and the active five minute interval |

**Active timer reconciliation**:

- The active timer adapter extracts the signed in web session's countdown and nested live Stopwatch state into the existing sync outbox. It assigns a client owned `updatedAt` on commands and state transitions, not on display ticks.
- During first sign in, an untouched local default has no active timer entity to upload. A genuine local timer state competes with the account row using the existing client `updatedAt` last write wins rule. A fresh browser with no local snapshot restores the account row.
- `FeatureAdapter.apply` returns either `void` or a promise. The sync coordinator awaits adapter application and persistence before it advances `lastSyncVersion`; a rejected apply leaves the old cursor so the same server changes can be retried.
- The active timer adapter returns the promise from the timer coordinator restore command. The promise resolves after the command applies the snapshot under the existing timer lock, atomically updates and persists countdown and session stores, preserves wire `createdAt` and `updatedAt`, broadcasts the restored state to other tabs, and does not enqueue a new local mutation.
- `stopwatchState` is an optional nullable nested object for older clients and rows. When present, it carries `status`, integer `elapsedMilliseconds`, nullable `segmentStartedAt`, `resumeOnModeReturn`, and `resumeCountdownOnReturn`. The adapter restores an absent or null value as idle at zero without changing countdown fields.
- The existing web sync coordinator pulls on focus and visibility changes and every 10 seconds. It uses the same `POST /api/sync`, Sanctum abilities, per user rate limit, and server `synced_at` cursor; there is no dedicated timer endpoint or new real time transport.
- `timerRunId` identifies the completed session created from a timer run. The shared `transitionId` and interval kind identify a tracked interval so repeated observation of one transition does not create another history row. Distinct offline transition IDs remain distinct even though the latest active timer snapshot wins.

**Theme reconciliation**:

- The web theme store keeps the current theme, client timestamps, and a persisted local `themeSyncInitialized` marker. The selected value remains in the existing `currentTheme` field; theme names come from `validThemeNames`.
- Each browser sends one `themeSettings` initial sync snapshot, including after an account has already completed its full data migration. The `initialSync` request marker makes the server create the singleton only when the account has no saved theme. If an account row exists, it wins over that browser's local value.
- The server uses an atomic insert only when absent for initial snapshots, so two simultaneous first writes cannot replace the first saved account value. The browser clears its marker only after the merged response applies successfully.
- A local theme selection made after the initial request starts remains as a normal outbox update without `initialSync`. The coordinator applies the account response first, then restores the latest queued local selection. Its local timestamp becomes the later of the selection timestamp and the account `updatedAt` converted to local time with `clockOffsetMs`, plus one millisecond. Normal outgoing adjustment then makes it win last write wins. The outbox item clears only after that update is acknowledged.
- Remote theme application updates the theme store with the server timestamps under the sync coordinator's remote apply guard. It does not enqueue a new local mutation. A theme not present in the browser's registry is ignored without blocking other adapters.
- The web coordinator's current focus, visibility, and 10 second pull behavior is reused. Theme sync adds no endpoint, real time transport, or Expo feature.

**Background reconciliation**:

- The web background store persists only account asset metadata, the active asset ID, its client timestamps, and a per browser `backgroundSyncInitialized` marker. Files, signed URLs, and upload drafts remain outside persistent background state.
- Each browser sends `backgroundInitialSync` once, including after its `lastSyncVersion` is already greater than zero. The server returns the account's full asset collection and singleton setting regardless of the pull cursor. The coordinator clears the marker only after both are applied successfully.
- Before the initial account state applies, Theme settings shows a loading state and disables background actions. Afterward, title and selection changes use the existing outbox and last write wins flow; upload, preview, and removal use the dedicated online background APIs.
- Remote metadata application preserves the returned client timestamps and does not enqueue another mutation. Removed assets arrive as pull only tombstones; stale updates cannot restore them. Removing an active asset clears the selection.
- This metadata path is web only. File upload, signed read URLs, object deletion, and cleanup remain owned by the private background media feature in spec 0020.

**Key invariants**:

- Every non singleton synced entity has a client generated UUID as primary key. Singleton entities use `user_id`; the server never generates client entity IDs.
- Wire entity field names are the client adapter field names; the server maps them to snake_case columns and stores nothing the client did not send.
- Every synced entity carries client `createdAt` and `updatedAt` (ISO 8601 UTC). Last write wins compares client `updatedAt`; incremental pull uses server stamped `synced_at`.
- Singleton entities (`timer_settings`, `active_timers`, `sleep_schedule_settings`, `profiles`, `theme_settings`, and `background_settings`) are identified by `user_id` on the server. The client sends these without an `id` field.
- `backgroundAssets` and `backgroundSettings` are web only. Background asset sync never creates records or changes verified media fields, and it cannot write deletion tombstones. A background setting may reference only a live asset owned by the same user.
- `backgroundInitialSync` is a request only marker. A successful response includes the full account asset collection and setting, even when the browser's global cursor is already ahead; the persisted marker clears only after both apply successfully.
- Private object keys, signed URLs, and file bytes never enter sync payloads or persisted background state. The dedicated asset API owns uploads, signed URLs, and the deletion ordering required to keep tombstones consistent with R2.
- Client `updatedAt` timestamps are authoritative for last write wins. The server does not overwrite `updatedAt` on upsert.
- Soft delete via `deleted_at` is the only deletion path. Hard delete only on account deletion.
- One `timer_settings`, one `active_timers`, one `sleep_schedule_settings`, one `profile`, one `theme_settings`, and one `background_settings` row per user.
- The nullable nested `stopwatchState` is part of `activeTimer`; countdown status and session type fields and checks remain countdown only.
- The server ignores the local theme only when an `initialSync` request finds an existing theme row. Normal theme updates always use client `updatedAt` last write wins.
- A local theme selection made after the initial request starts remains queued, is restored after the account response applies, and is sent as a normal update with a timestamp that wins under the AC-21 clock offset.
- `initialSync` is request only and is never persisted. Theme rows have no `deleted_at` value and are removed with the owning account.
- `backgroundInitialSync` is request only. The browser marker clears only after the full collection and setting apply. The setting can reference only a live asset owned by that account; asset tombstones can only be written by the dedicated delete endpoint after R2 deletion succeeds.
- The sync payload and persisted background state never contain R2 object keys, signed URLs, raw files, or file bytes. See spec 0020 for private media lifecycle requirements.
- All entities belong to exactly one user (`user_id` FK). No cross user sharing in this feature.
- Sync version increments monotonically on the server. The `sync_versions` table maps version to server timestamp. Entity rows use server stamped `synced_at` for pulls. A client advances its cursor only after every adapter applies and persists a pull; on failure it keeps the previous cursor so the same changes can be retried. Client `lastSyncVersion` stays at 0 until migration succeeds, as specified in spec 0008.
- BroadcastChannel leader election ensures exactly one tab syncs at a time on web. Message types: SYNC_START, SYNC_PROGRESS, SYNC_COMPLETE, SYNC_ERROR, LEADER_ELECTION.
- Offline queue persists across app restarts. Mutations retry with exponential backoff (1s, 2s, 4s, 8s, max 60s), unless a 429 provides `Retry-After`, which is the minimum wait. Append-only entities carry idempotencyKey; server deduplicates within 24 hours.
- Payloads over 100 KiB chunk into multiple requests. Each raw `chunkJson` is checked against `chunkSha256`; `payloadSha256` is only the grouping key. Server reassembles from temporary storage when all chunks arrive, as specified in spec 0007.
- Server returns `serverTime` on every sync response. Client adjusts local timestamps by offset; skew > 30s logs warning.
- Rate limit is 60 req/min per user_id shared across all user tokens/devices.

**Security model**:

- Sync endpoint requires Sanctum bearer token with `data:read` and `data:write` abilities. These abilities are granted at token creation (login) or added to existing tokens via a migration.
- Rate limit: 60 requests per minute per user_id shared across all user tokens/devices. Exceeding returns 429 with Retry-After header.
- Users can only read/write their own data (`user_id` matches token user). Row level enforcement in query scopes.
- Theme sync carries only a theme name, uses the same account ownership checks and token abilities, and is not exposed to guest requests. Background sync carries verified metadata only, is scoped to the authenticated account, and never returns private media URLs, object keys, or file bytes.
- No PII beyond what the user enters (task titles, journal content, etc.). Password hashes and tokens are not synced.
- Audit logs record sync operations (push, pull, conflict count, chunk count, duration_ms, entity_counts per feature) via the existing `AuthAuditLogger` pattern.
- Production traffic uses HTTPS. Database connections use TLS (`sslmode=require`).
- Chunk temp table has 1 hour TTL and is purged after reassembly or expiry. No partial payloads retained.

**Configuration required**:

- Account sync itself adds no environment variables. It uses existing `DB_URL`, `DB_MIGRATION_URL`, Sanctum configuration, and `CORS_ALLOWED_ORIGINS`. Background media requires the separate `BACKGROUND_R2_*` values and private bucket CORS from spec 0020.
- The `data:read` and `data:write` abilities must be added to the Sanctum token abilities list in `AuthController` login and token refresh paths.
- The existing `sync_versions` table and chunk temp table were created by the sync migration. Theme sync adds `theme_settings` through a separate additive migration; background sync tables are added by the migration in spec 0020.

## Critical test scenarios

- Cross device target: Guest creates data on web, signs in, then signs in on a mobile client with the required adapters and durable stores. Both clients upload, merge, edit, and pull the same data. The mobile portion remains unverified until full adapter coverage ships. Verifies **AC-1**, **AC-3**, **AC-4**, **AC-5**, **AC-6**.
- Multi device migration target: Guest has different local data on web and mobile. Both sign in, the server merges with last write wins, and both devices converge. The current mobile stores are memory only, so the mobile migration path is not a durable user feature yet. Verifies **AC-1**, **AC-2**.
- Conflict resolution: Same task title edited on web and mobile between syncs. Server detects conflict, returns in conflicts array. Client applies LWW (newer updatedAt wins). Verifies **AC-7**.
- Offline queue: Device offline, user creates task, completes task, deletes journal entry. Reconnects; queue flushes in order; server state matches. Verifies **AC-8**.
- Sign out wipe: Signed in user signs out on web. Local synced data cleared. User can continue as guest. Server data intact. Sign in again; full pull restores. Verifies **AC-12**.
- Account deletion: User deletes account. Server hard deletes all user data. Mobile app shows orphaned guest data (no sync). Verifies **AC-13**.
- Soft delete sync: User deletes task on web. Task gets deletedAt on server. Mobile pulls deletion, removes locally. Verifies **AC-14**.
- Tab coordination: Two web tabs open. Only one performs sync. Both receive merged state via BroadcastChannel (SYNC_COMPLETE message). Verifies **AC-10**.
- Large payload: Journal with many images exceeds 100 KiB. Each chunk sends raw `chunkJson` and its `chunkSha256`; the server checks the chunk bytes, then reassembles the payload using `payloadSha256` as the group key. Verifies **AC-19** and spec 0007.
- Rate limit: Burst of 70 sync requests in one minute across two devices. Requests 61-70 receive 429. Client waits at least `Retry-After`, even above the normal backoff ceiling, before retrying. Verifies **AC-26**.
- Singleton upsert: Two devices sign in first time with different timer_settings. Server upserts by user_id, second device overwrites first with LWW. No unique constraint violation. Verifies **AC-20**.
- Clock skew: Device clock 2 minutes fast. Server returns serverTime. Client adjusts offset, LWW uses corrected timestamps. Skew > 30s logs warning. Verifies **AC-21**.
- Chunk failure: A chunk receives a retryable server or network error. The client retries that same chunk, and the server reassembles only after all verified chunks arrive. Verifies **AC-19** and spec 0007.
- Migration failures: Retry network errors and 5xx up to three times with five second delays, retry 429 after `Retry-After`, fail fast on other 4xx, and keep the cursor at 0. Verifies **AC-25**.
- BroadcastChannel messages: Leader tab sends SYNC_START, SYNC_PROGRESS per feature, SYNC_COMPLETE. Follower tab receives and updates state. Leader dies mid-sync; new election, new SYNC_START. Verifies **AC-22**.
- Idempotency keys: Offline, user completes same focus session twice (duplicate create). Reconnect; server deduplicates by idempotencyKey. Verifies **AC-23**.
- Mobile unauthorized response: The active coordinator receives a 401, attempts credential based token refresh, and retries on success. Operating system background execution remains unimplemented. Verifies the current foreground portion of **AC-27**.
- Sync status indicator: Shows global "synced" with per-feature counts. On error shows subtype (network/unauthorized/rate_limited/server_error/validation_error) and last sync time. Verifies **AC-24**.
- Web theme round trip: Select a supported theme in one signed in browser and verify another browser applies it on its next pull without generating a second outbox mutation. Verifies **AC-37**, **AC-38**.
- Existing account initialization: A browser with `lastSyncVersion` greater than zero sends its initial theme marker; an existing account value replaces its local theme. Verifies **AC-39**.
- First account theme: When no `theme_settings` row exists, the first local value creates it; concurrent initial requests keep the first row and retries do not replace it. Verifies **AC-39**.
- Theme boundaries: Guest changes stay local, and an unknown remote theme does not block other adapters or set an unsupported local value. Verifies **AC-37**, **AC-38**.
- Theme validation: A malformed theme value receives `422` and does not change the stored preference. Verifies **AC-38**.
- Theme selection during initial sync: Change the theme after the initial request starts, return an existing account value, then verify the local selection is restored and sent as a later regular update. Verify a failed second request retains it for retry. Verifies **AC-21**, **AC-38**, **AC-40**.
- Theme cleanup: Signing out resets the local theme to its existing default and clears its initialization marker, while account deletion removes the server row. Verifies **AC-12**, **AC-13**.
- Stopwatch state round trip: Send a running or paused nested `stopwatchState` with `activeTimer`, then verify its fields and timestamp return unchanged across the sync API. Verifies **AC-28**, **AC-41**.
- Stopwatch legacy and validation: Omit or send null state and verify idle at zero on web; send an invalid status, negative elapsed value, missing segment timestamp, or unknown field and expect validation errors. Verifies **AC-41**.
- Stopwatch conflict and ownership: Send a newer Stopwatch state followed by a stale one, then verify last write wins and another user cannot read it. Verifies **AC-7**, **AC-41**.
- Saved Stopwatch mode: Sync `timerMode: stopwatch` through the existing timer settings singleton and verify it returns with its client timestamps. Verifies **AC-42**.
- Background initial reconciliation: With a browser whose global cursor is already ahead, verify `backgroundInitialSync` returns all owner assets and the setting, and the marker remains until both apply. Verify title and selection changes sync through the outbox. Verifies **AC-8**, **AC-43**.
- Background ownership and deletion: Reject another user's selected asset, verified media field updates, asset creation, and request tombstones; return deletion tombstones on pull and do not restore an asset from a stale update. Verify deleting the active asset clears the setting. Verifies **AC-13**, **AC-14**, **AC-43** and spec 0020.
- Background privacy and sign out: Verify sync and persisted browser state contain no file bytes, R2 keys, or signed URLs, and sign out clears asset state, selection, and initialization marker. Verifies **AC-12**, **AC-43** and spec 0020.

## Build plan

Build approach: Skateboard (project default). The original sync schema was created in one migration. Theme sync added one small additive migration to the live schema, then extended the existing web and server sync path without replacing any working feature. Background sync reuses that path and adds its metadata tables through spec 0020.

0. **Contract alignment (added after the first build shipped a divergent wire format)**: rewrite the sync migration and every `SyncService::FEATURES` map plus `rowToEntity` ISO serialization in `backend/app/Services/SyncService.php` to the corrected data model sketch (client canonical field names, `duration_in_seconds`, epoch ms sleep instants stored as bigint, `last_mutation_id`, text `weekday_ordinal`, no `is_archived`/`is_recommended`/`quality`/`notes` columns). Add required `createdAt`/`updatedAt` to the client types that lack them (calendar series, segments, occurrences; sleep settings, records, recovery entries; music songs; singleton settings and profile; completed sessions with `createdAt = updatedAt = completedAt`), including persisted store migrations and first sign in backfill. Add the missing `sleepRecoveryEntries` web adapter, filter `musicSongs` to custom songs, and make singleton `apply` skip null pulls. Satisfies **AC-1**, **AC-2**, **AC-5**, **AC-6**, **AC-14**, **AC-18**, **AC-28**.
1. **Backend: Add data:read and data:write abilities to Sanctum tokens**, update `AuthController` login to include them, add middleware check on sync endpoint. Satisfies **AC-9**, **AC-26**.
2. **Backend: Create migration for all sync tables** (tasks, subtasks, journal_entries, journal_notes, calendar_recurrence_series, calendar_recurrence_rule_segments, calendar_scheduled_occurrences, sleep_schedule_settings, sleep_actual_records, sleep_recovery_entries, brain_dump_thoughts, timer_settings, completed_sessions, tracked_intervals, profiles, music_songs) with user_id FK, UUID id, updatedAt, deletedAt, indexes, and columns per the corrected data model sketch. Add `synced_at` to entity tables, `sync_versions` to map server cursors, and `sync_chunks` for raw chunk JSON. Satisfies **AC-1**, **AC-2**, **AC-5**, **AC-6**, **AC-14**, **AC-17**, **AC-19**.
3. **Backend: Implement POST /api/sync endpoint** with feature keyed payload parsing, chunk hash verification and reassembly, incremental queries through server stamped `synced_at`, LWW upsert by id (singletons by user_id), soft delete handling, conflict detection, and rate limiting per user_id. Satisfies **AC-2**, **AC-5**, **AC-6**, **AC-7**, **AC-9**, **AC-19**, **AC-20**, **AC-26**.
4. **Backend: Add sync audit logging** via `AuthAuditLogger` for push, pull, conflicts, chunk count, duration_ms, entity_counts per feature. Satisfies **AC-9**.
5. **Backend: Implement serverTime response** (ISO 8601 UTC) on every sync response. Satisfies **AC-21**.
6. **Web: Create sync store** (Zustand with persist) for outbox queue, lastSyncVersion, sync status (pending/synced/error with per-feature breakdown), sync leader flag. Outbox mutations carry idempotencyKey for append-only entities. Satisfies **AC-8**, **AC-10**, **AC-23**, **AC-24**.
7. **Web: Implement BroadcastChannel sync coordinator** mirroring `timer-coordinator.ts` pattern: leader election, message types SYNC_START, SYNC_PROGRESS, SYNC_COMPLETE, SYNC_ERROR, LEADER_ELECTION, state snapshot broadcast, single tab sync execution. Satisfies **AC-10**, **AC-22**.
8. **Web: Wire task store to sync** (subscribe to task changes, enqueue upserts/deletions in outbox with idempotencyKey for completed_sessions/tracked_intervals, debounced push 2s, immediate for delete/complete). Satisfies **AC-3**, **AC-8**, **AC-23**.
9. **Web: Implement pull on focus and interval** (visibilitychange event, 10 second interval, post push pull). The server cursor uses `synced_at`, not client timestamps. Advance `lastSyncVersion` only after every adapter applies and persists the response; retain the old cursor on failure. Satisfies **AC-4**, **AC-6**.
10. **Web: Implement first sign in migration** (collect all local feature data, transform to server schema, send `lastSyncVersion = 0`, and handle the merge response). Retry transient network and 5xx failures with five second delays, retry 429 after `Retry-After`, and fail fast on other 4xx responses. Keep version 0 until migration succeeds, then refresh diff caches and flush the outbox, as specified in 0008. Satisfies **AC-1**, **AC-2**, **AC-6**, **AC-25**.
11. **Web: Add sync status indicator UI** (toolbar icon: global pending/synced/error with tooltip showing per-feature counts, error subtype, last sync time). Satisfies **AC-8**, **AC-24**.
12. **Web: Implement clock skew adjustment** (on sync response, compute offset = serverTime - localTimeAtSend, apply to local timestamps before LWW, log warning if skew > 30s). Satisfies **AC-21**.
13. **Web: Wire remaining feature stores to sync** (journal, calendar, sleep schedule settings/records/recovery entries, brain dump, timer settings, session history, profile, custom music songs) using same outbox pattern, emitting the corrected wire shapes including `createdAt`/`updatedAt` on every entity. Satisfies **AC-1**, **AC-3**, **AC-8**.
14. [x] **Backend: Add the active timer singleton** with a migration for `active_timers`, user ownership and account deletion cascade, checked status and session type, and running, paused, and idle constraints. Add `activeTimer` to the accepted sync keys and `SyncService` field map; upsert and pull by `user_id`, preserve client `updatedAt`, and use server `synced_at`. Cover validation, user isolation, and wire round trip. Satisfies **AC-29**, **AC-31**, **AC-33**.
15. [x] **Web: Register the active timer adapter** to extract genuine timer snapshots, omit untouched defaults, and return the awaited coordinator restore promise while preserving wire timestamps. Set `updatedAt` on commands and transitions only. Keep the countdown web only, with notifications and reflection UI local. Satisfies **AC-1**, **AC-25**, **AC-30**, **AC-33**, **AC-34**, **AC-35**.
16. [x] **Web: Restore active timer through the timer coordinator** under the existing lock, atomically update countdown and session stores, persist and broadcast state to other tabs, and suppress outbox changes during remote application. Resolve the restore promise only after completion. Restore running state from absolute `endsAt` and paused state from exact remaining seconds. Satisfies **AC-4**, **AC-30**, **AC-32**, **AC-34**.
17. [x] **Web: Make timer history identities stable** by using `timerRunId` for completed sessions and `transitionId` with interval kind for tracked intervals. Verify repeated observations deduplicate while distinct offline transitions remain distinct. Satisfies **AC-23**, **AC-36**.
18. [x] **Web: Sign out wipe** (clear all synced feature stores, reset `lastSyncVersion`, clear outbox, reset the theme to its existing default, and reset both theme and background initialization markers). Satisfies **AC-12**.
19. **Backend: Add the `theme_settings` singleton** with a new additive migration, user ownership, account deletion cascade, timestamp fields, and server `synced_at`. Register `themeSettings` in request validation, feature mapping, upsert, pull, and response serialization. Implement `initialSync` as insert only when absent, returning the existing account row otherwise. Satisfies **AC-5**, **AC-13**, **AC-20**, **AC-38**, **AC-39**.
20. **Web: Add theme sync state and adapter**. Migrate `theme-storage` to preserve the selected theme and timestamps, persist the initialization marker, enqueue the initial theme snapshot even for existing synced accounts, and apply remote values only when present in `validThemeNames`. Preserve local selections made during initial sync and queue them as regular updates after applying the account response. Keep guest choices local and prevent remote application from creating an outbox loop. Satisfies **AC-1**, **AC-3**, **AC-4**, **AC-12**, **AC-28**, **AC-37**, **AC-38**, **AC-39**, **AC-40**.
21. **Tests: Pin the `themeSettings` contract and cross browser lifecycle**. Cover backend ownership and initial insert behavior, adapter round trip, existing account reconciliation, concurrent first writes, an in flight local selection, offline retry, invalid request and remote values, guest isolation, sign out, and account deletion. Satisfies **AC-12**, **AC-13**, **AC-21**, **AC-28**, **AC-37**, **AC-38**, **AC-39**, **AC-40**.
22. **Mobile: Current sync foundation** uses SecureStore for credentials, AsyncStorage for the outbox, a shared chunk builder, foreground pulls, an active five minute interval, and adapters for tasks, subtasks, and timer settings. Entity stores remain memory only; this is a partial implementation of **AC-11**.
23. **Mobile: Complete data coverage** by selecting durable storage for entity stores and adding adapters for every remaining feature in **AC-1**. If operating system background execution is later required, design it separately. Satisfies the remaining **AC-1** and **AC-11** requirements. Mobile countdown support remains deferred.
24. **Mobile: Extend first sign in migration and sign out wipe** to the full feature set after durable stores and adapters are in place. Satisfies **AC-1**, **AC-12**.
25. **Integration test: Full sync cycle** across every supported feature (web create, mobile pull and edit, web pull, conflict resolution). This remains pending until mobile coverage is complete. Satisfies **AC-1** through **AC-7**, **AC-10**, **AC-11**.
26. **Integration test: Offline queue flush** (disconnect, mutate, reconnect, verify order and state). Satisfies **AC-8**.
27. **Integration test: Account deletion and sign out wipe** (verify server hard delete, local orphaned guest data). Satisfies **AC-12**, **AC-13**.
28. **Integration test: Chunked upload** (3 chunk payload, chunk 2 fails, retry chunk 2, verify reassembly). Satisfies **AC-19**.
29. **Integration test: Singleton upsert** (two devices first sign in with different timer_settings, verify no unique violation, LWW applies). Satisfies **AC-20**.
30. **Integration test: Clock skew** (device clock +2min, verify serverTime offset applied, LWW uses corrected timestamps). Satisfies **AC-21**.
31. **Integration test: BroadcastChannel messages** (leader sends SYNC_START/PROGRESS/COMPLETE, follower receives; leader dies, new election). Satisfies **AC-22**.
32. **Integration test: Idempotency keys** (duplicate completed_sessions create offline, reconnect, verify dedup). Satisfies **AC-23**.
33. **Integration test: Migration retry** (first sign in 500, verify 3 retries with 5s delay). Satisfies **AC-25**.
34. [x] **Cross feature: Extend the active timer singleton for live Stopwatch state** with a nullable JSON column, nested validation and serialization, web adapter extraction and coordinator restoration, legacy idle defaults, and last write wins coverage. Keep the existing countdown checks and mobile active timer scope unchanged. Satisfies **AC-28**, **AC-41**.
35. [x] **Cross feature: Include Stopwatch in the existing timer settings mode contract**. Keep the Pomodoro default and string column, and verify web and backend singleton round trips preserve the value and timestamps. Satisfies **AC-42**.
36. [x] **Cross feature: Add private background metadata sync** with owner scoped asset and settings tables, verified metadata rules, the web adapters, full per browser initial reconciliation, sign out cleanup, and contract and ownership tests. Keep files and signed URLs outside sync; upload and deletion remain on the dedicated background API. Satisfies **AC-1**, **AC-5**, **AC-8**, **AC-12**, **AC-13**, **AC-14**, **AC-20**, **AC-25**, **AC-43**.

## Consequences

**Positive**:

- Users get seamless cross device access to all their data without giving up offline capability
- Reuses existing patterns (Sanctum tokens, BroadcastChannel coordinator, feature store shapes) minimizing new code
- Single batch endpoint keeps server surface small and versionable
- Client trusted timestamps work naturally with offline first (no server clock dependency for ordering)
- Soft delete with LWW is simple to implement and reason about
- Server time response eliminates clock skew as a silent data loss vector
- Idempotency keys prevent duplicate history on retry
- Chunked upload handles large journals without blocking the common case
- Singleton upsert by user_id avoids unique constraint violations on first multi-device sign in

**Negative / tradeoffs**:

- Client clocks must be reasonably correct; a device with a wrong clock can win conflicts incorrectly (mitigated by serverTime offset and 30s warning)
- Full state payloads can be large; chunking adds client and server complexity (temp table, reassembly logic)
- Soft deletes mean deleted data stays in database until account deletion (storage growth, but acceptable for this scale)
- BroadcastChannel tab coordination only works on web; mobile has no equivalent (each app instance is independent)
- The 10 second web pull interval reduces the delay for changes to propagate without app focus, though browser timer throttling and the shared request limit can still delay a pull
- Web sync remains polling based rather than using real time push; mobile sync runs on foreground and an active interval, not through an operating system background task
- Versioned incremental pull requires sync_versions mapping table
- Chunk temp table adds a cleanup concern (1 hour TTL, but orphaned chunks possible if client abandons upload)
- Full mobile parity requires durable entity storage and additional adapters; the current Expo stores are memory only
- Theme initialization adds a persisted browser marker and a server side insert only rule before normal last write wins begins
- A theme selection made during initial sync may briefly show the account theme before the newer local choice is restored and sent
- Theme syncing is web only until Expo adds a theme feature and a matching adapter
- Background reconciliation adds one persisted marker per browser, while private media still depends on separate R2 configuration and online asset operations
- Stopwatch syncing adds one nullable nested JSON field to the existing active timer row; it does not change countdown columns or create history records
- The saved Stopwatch mode reuses the existing `timer_settings.timer_mode` string column and needs no schema migration

**Neutral**:

- The original sync tables were created together; theme and background sync add their own tables through separate additive migrations without changing existing rows
- The `profiles` table uses `user_id` as PK (not UUID) because it is one per user and maps directly to the User model
- The `theme_settings` table also uses `user_id` as its primary key and has no backfill because the value is first supplied by a web client
- Music player custom songs sync but recommended songs and playback state (paused, volume) remain local
- Session history and tracked intervals sync for streak and chart continuity across devices
- Rate limit shared across devices means a power user with 3 devices gets 20 req/min each on average

## Follow-up

- [ ] Add `data:read` and `data:write` abilities to the shared user accounts spec (0005) Follow-up or create a small amendment spec
- [ ] Consider installing the `laravel-best-practices` community skill conventions in `backend/AGENTS.md` for the new sync endpoint patterns (row level access, versioned queries, chunked uploads, singleton upserts)
- [ ] Design account management UI (session listing, per device revocation) as a separate feature; the current sync spec only defines the data plane
- [ ] Evaluate adding a `last_synced_at` timestamp to the User model for debugging and support visibility
- [ ] Monitor sync payload sizes in production; if chunking is frequent, consider delta compression (e.g., send only changed fields)
- [ ] Evaluate timestamp based incremental pull (client sends lastPullTimestamp) as a simplification over version mapping if version drift becomes an issue
- [ ] If operating system background sync is requested later, evaluate iOS and Android execution limits in a separate design decision
- [ ] If 10 second web polling still feels too slow, evaluate WebSocket based push as a separate transport change
- [ ] Select durable mobile entity storage and add the remaining sync adapters before treating the mobile client as feature complete
- [ ] Consider adding a `sync_diagnostics` endpoint for support debugging (last sync time, version, conflict count, chunk stats)
- [ ] If Expo gains a theme selector, add a mobile `themeSettings` adapter and cover cross platform theme validation

## Migration plan

**Strategy**: strangler

**Phases**:
1. Deploy the additive `theme_settings` migration and backend sync support while existing clients continue omitting `themeSettings`.
2. Deploy the web theme store migration and adapter after the backend accepts the new key. Existing signed in browsers enqueue one initial theme snapshot; the server keeps an existing account value or seeds one when absent.
3. Deploy the additive `active_timers.stopwatch_state` migration and backend validation before signed in web clients send nested Stopwatch state. Older clients and rows may continue omitting it.
4. Configure the private R2 bucket and apply the additive background tables and sync support from spec 0020 before deploying clients that send background fields. Existing clients continue to omit those fields.

**Rollback**: Roll back the web client before reverting backend support. Keep additive tables and saved account preferences; remove them only through a deliberate data retention decision, not an automatic rollback. Follow spec 0020 for media cleanup and R2 rollback.

**Risks**: A web client released before backend support can receive a validation error. Deploying backend support first avoids this. Concurrent first writes rely on the unique `user_id` key and insert only when absent. Background clients also require the private bucket, its scoped credentials, and exact CORS configuration to be ready.

## Rationale

Decision history and the theme sync options are in [rationale.md](rationale.md).