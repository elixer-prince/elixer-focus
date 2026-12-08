# 0006. Account data sync

**Date**: 2026-12-06
**Status**: In Progress

## Summary

Spec 0006 defines account sync for tasks, journal entries, calendar events, sleep records, brain dump thoughts, timer settings, session history, profile details, and custom music songs. The web client has adapters for these feature types; Expo currently registers tasks, subtasks, and timer settings only, while its shared entity stores remain memory only. Full mobile feature parity remains unfinished. First sign in migration, incremental pulls, and last write wins use the shared sync contract.

## Requirements

**User stories**:

- As a user, I want my tasks, journal, calendar, sleep schedule, brain dump, timer settings, session history, profile, and custom songs to be the same on web and mobile after I sign in so that I can switch devices without losing work.
- As a guest user, I want my existing local data to become part of my account when I sign up so that nothing I created is lost.
- As a user, I want changes I make on one device to appear on my other devices within seconds so that my workflow is uninterrupted.
- As a user, I want the app to work fully offline so that I can keep working during a commute or outage and have changes sync when I reconnect.

**Acceptance criteria**:

- **AC-1**: On first sign in on a device, all local data for all supported feature types (tasks, subtasks, journal entries, journal notes, calendar recurrence series, calendar rule segments, scheduled occurrences, sleep schedule settings, sleep actual records, sleep recovery entries, brain dump thoughts, timer settings, completed sessions, tracked intervals, profile display name, profile bio, custom music songs) uploads as one logical migration. Small migrations use one request; larger migrations use the chunk protocol in AC-19.
- **AC-2**: The server merges uploaded data with any existing server data for the account using last write wins based on the client provided updatedAt timestamp for each entity. The merged result returns in the sync response.
- **AC-3**: After first sign in, any local create, update, or delete pushes to the server within two seconds (debounced). Critical actions (delete, task completion) push immediately without debounce.
- **AC-4**: On web, the client pulls from the server on app focus or visibility change, after every successful push, and on a 10 second interval while its coordinator is active.
- **AC-5**: Sync uses a single POST /api/sync endpoint accepting a feature keyed payload (tasks, journal, calendar, sleepSchedule, brainDump, timer, sessionHistory, profile, music) with upserts (id, updatedAt, all fields) and deletions (id, deletedAt). The response mirrors the request shape plus a conflicts array, a serverTime timestamp, and a new serverVersion number.
- **AC-6**: The client sends its lastSyncVersion (integer) with each request. The server maintains a `sync_versions` table mapping each version to a server timestamp and returns rows whose server stamped `synced_at` is later than that timestamp. Client owned `updatedAt` and `deletedAt` remain the last write wins values, not the pull cursor. A client at version 0 runs only the full migration and advances its version only after the migration succeeds, as specified in spec 0008. After an incremental pull, the client advances to the returned server version only after every adapter applies and persists its data. If any apply fails, the client retains its prior version so the next pull can retry those rows.
- **AC-19**: Payloads over 100 KiB are split into chunks. Each chunk carries `chunkIndex`, `totalChunks`, `payloadSha256`, raw `chunkJson`, and `chunkSha256`, the SHA 256 hash of those exact chunk bytes. The server verifies `chunkSha256`, stores each chunk with a one hour time to live, and reassembles the payload when all chunks arrive. `payloadSha256` groups chunks and is not recomputed by the server. Clients retry only transient network failures, 5xx responses, and 429 responses, retrying an individual failed chunk rather than resending successful chunks; fail fast on other 4xx responses. Follow AC-25 for retry limits and `Retry-After`, as specified in spec 0007.
- **AC-20**: Singleton entities (timer_settings, sleep_schedule_settings, profile) are upserted by user_id on the server, not by client generated id. The client sends these without an id field; the server creates or updates the single row for the user.
- **AC-21**: The sync response includes a serverTime field (ISO 8601 UTC). Clients with clock skew adjust local timestamps by the offset (serverTime - localTimeAtSend) before applying LWW. A skew exceeding 30 seconds logs a warning.
- **AC-22**: BroadcastChannel sync coordination uses message types: SYNC_START (leader elected), SYNC_PROGRESS (feature completed), SYNC_COMPLETE (full merged state broadcast), SYNC_ERROR (error details), LEADER_ELECTION (candidate announcement). Payloads carry feature name, entity counts, version, and error code when applicable.
- **AC-23**: Outbox mutations carry an idempotencyKey (UUID v4) for append-only entities (completed_sessions, tracked_intervals). The server deduplicates by idempotencyKey within a 24 hour window. Updates and deletions are idempotent by entity id.
- **AC-24**: Sync status indicator shows global state (pending/synced/error) with per-feature breakdown on hover. Error subtypes: network, unauthorized, rate_limited, server_error, validation_error. Last successful sync timestamp displayed.
- **AC-25**: First sign in migration transforms local data to server schema: local IDs become client UUIDs (preserved), local timestamps become updatedAt, deletedAt omitted for active entities, singleton entities (timer_settings, sleep_schedule_settings, profile) sent without id. Migration is one logical full batch; it may use chunk requests under AC-19. Retry transient network failures and 5xx responses up to three times with five second delays. Retry 429 responses up to three times after the `Retry-After` delay. Fail fast on other 4xx responses and keep `lastSyncVersion` at 0.
- **AC-26**: Rate limiting is 60 requests per minute per user_id across all devices. The limit is shared across a user's tokens. Exceeding returns 429 with a `Retry-After` header. The client waits at least that long before retrying, even if it exceeds the exponential backoff ceiling; when no header is present, it uses the AC-8 backoff.
- **AC-27**: Mobile credentials are stored in SecureStore. When the active sync coordinator receives a 401, it attempts credential based token refresh through the existing Sanctum login flow. If refresh is unavailable or fails, sync waits for a later foreground trigger. This contract does not promise operating system background execution.
- **AC-28**: The sync wire contract is pinned by a contract test that feeds each client adapter's real `extract()` output through `POST /api/sync` and asserts the merged state round trips back into the client stores losslessly. Any drift between client entity shapes and server field maps fails the test.
- **AC-7**: Conflicts (same entity modified on multiple devices between syncs) resolve automatically with last write wins using client updatedAt. The server includes detected conflicts in the response for logging; the client applies LWW without user prompts.
- **AC-8**: The app works fully offline. Reads and writes succeed locally. Mutations queue in a local outbox and retry with exponential backoff when connectivity returns. A sync status indicator shows pending, synced, or error state.
- **AC-9**: The sync endpoint requires a valid Sanctum bearer token with data:read and data:write abilities. Requests without these abilities receive 403. Rate limiting is per user (60 requests per minute).
- **AC-10**: On web, multiple tabs coordinate so only one tab performs sync at a time using a BroadcastChannel leader election (mirroring the timer coordinator pattern). Other tabs receive the merged state via BroadcastChannel.
- **AC-11**: On mobile (Expo), the sync architecture uses SecureStore for credentials, durable local entity storage, and a persisted outbox. It pulls when the app returns to foreground and on an active five minute interval. This contract does not promise operating system background execution.
- **AC-12**: When a signed in user signs out on a device, all synced data for that account is wiped from local storage on that device. The server data remains intact. The user can continue as a guest with fresh local storage.
- **AC-13**: When a user deletes their account, all server data for that account is hard deleted. Local copies on devices become orphaned guest data (no account link, user can continue using the app).
- **AC-14**: Deletion of a syncable entity with a `deleted_at` field (task, journal entry, calendar event, and similar records) is a soft delete on the server. The tombstone syncs to all clients, which remove the entity locally. The profile singleton is not tombstoned; it is removed only when the account is deleted under AC-13.
- **AC-15**: No automatic data retention or archival policies. The user controls all deletion.
- **AC-16**: Large sync payloads (over 100 KiB) chunk into multiple requests automatically, as specified in AC-19.
- **AC-17**: Client generated UUIDs are the entity identifiers. The server upserts by ID. The server never generates IDs for client entities.
- **AC-18**: Client updatedAt timestamps are trusted for last write wins conflict resolution. The server does not override updatedAt on write.

**Current implementation note (2026-12-07)**: Web sync registers all feature types in this contract. The Expo registry currently has adapters for tasks, subtasks, and timer settings only. Its outbox is persisted in AsyncStorage, but the shared entity stores are memory only. Mobile sync runs on foreground and an active five minute interval, and refreshes credentials after a 401; no operating system background task is configured. Mobile feature parity and durable entity storage are still required; this note does not narrow the acceptance criteria above.

## Decision

**Chosen option**: Option 1: Full feature parity sync with batch endpoint

One POST /api/sync endpoint with feature keyed payload, client UUIDs, client timestamps for last write wins, debounced push, focus/interval pull, offline queue with exponential backoff, BroadcastChannel tab coordination on web, mirrored architecture on mobile.

**Implementation skills**: `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `vercel-react-native-skills` (`boostbrothers/agent-skills-fe`, `.agents/skills/vercel-react-native-skills/`) · `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`)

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
| `timer_settings` | `user_id` (bigint, PK) | `user_id` (bigint FK), `focus_duration` (int), `short_break_duration` (int), `long_break_duration` (int), `session_count_limit` (int), `attribute_session_overrun` (bool), `timer_mode` (enum: pomodoro, adaptive), `adaptive_break_ratio` (decimal), `updated_at` (timestamp) | `created_at` (timestamp), `deleted_at` (timestamp) | Belongs to user; one per user |
| `completed_sessions` | `id` (uuid, client generated) | `user_id` (bigint FK), `session_type` (enum: Focus, Short Break, Long Break), `duration_in_seconds` (int), `completed_at` (timestamp), `updated_at` (timestamp) | `created_at` (timestamp), `idempotency_key` (string), `deleted_at` (timestamp) | Belongs to user |
| `tracked_intervals` | `id` (uuid, client generated) | `user_id` (bigint FK), `kind` (enum: idle, overrun), `started_at` (timestamp), `created_at` (timestamp), `updated_at` (timestamp) | `ended_at` (timestamp, nullable), `session_id` (uuid, nullable), `idempotency_key` (string), `deleted_at` (timestamp) | Belongs to user |
| `profiles` | `user_id` (bigint, PK) | `user_id` (bigint FK), `display_name` (string), `updated_at` (timestamp) | `bio` (text), `created_at` (timestamp) | One per user |
| `music_songs` | `id` (uuid, client generated) | `user_id` (bigint FK), `title` (string), `src` (string), `is_custom` (bool), `created_at` (timestamp), `updated_at` (timestamp) | `deleted_at` (timestamp) | Belongs to user; custom songs only, recommended defaults stay local |
| `sync_versions` | `version` (int, PK) | `version` (int), `timestamp` (datetime) | | Internal: maps sync version to server timestamp for incremental pull |
| `sync_chunks` | `id` (bigint, PK) | `user_id` (bigint FK), `payload_sha256` (string), `chunk_index` (int), `total_chunks` (int), `payload` (json string containing raw `chunkJson`), `created_at` (timestamp), `expires_at` (timestamp) | | Internal: temporary chunk storage; each chunk hash is verified before storage |

Every synced entity table also has a server maintained `synced_at` value that is not sent on the wire. It marks when the server accepted a write and drives incremental pulls. The client remains the source of `updated_at` and `deleted_at`.

**Wire contract rules** (the part the first build got wrong):

- Entity JSON field names are exactly the client adapter field names (camelCase), listed per feature in the API surface below. The server maps them to snake_case columns and never invents fields the client does not send.
- Every synced entity carries client generated `createdAt` and `updatedAt` as ISO 8601 UTC strings. Local types that lack timestamps today (calendar series, segments, occurrences; sleep settings, records, and recovery entries; music songs; singleton settings and profile; completed sessions) gain them as required client fields, with persisted store migrations where the shape is persisted. On first sign in migration, existing entities without timestamps get `createdAt = updatedAt =` migration time; completed sessions set `createdAt = updatedAt = completedAt` because a session only exists once completed.
- Sleep record instants `bedAt` and `wakeAt` are epoch milliseconds on the wire and stored as `bigint`, matching the client types exactly.
- Pull responses serialize every timestamp as ISO 8601 UTC (with `Z`), converted in `SyncService::rowToEntity`. Clients parse wire timestamps with `Date.parse`; a naive `Y-m-d H:i:s` string parses as local time and silently shifts `dueAt` and friends in non-UTC timezones.
- JSON fields (`imageUrls`, `weekdays`, `legacyEvent`) travel as JSON values on the wire and round trip decoded; the server stores them in json columns and returns them as arrays or objects, never strings.
- `weekdayOrdinal` travels verbatim as `1 | 2 | 3 | 4 | 5 | "last"`; the server column is text so `"last"` is not lost.
- When a pull returns `null` for a singleton entity (no server row yet), the client `apply` skips the update and keeps local state; it never indexes into an empty result.
- `isRecommended` never appears on the wire; the `musicSongs` adapter filters to `isCustom === true` before extract.
- Singleton entities (`timer_settings`, `sleep_schedule_settings`, `profiles`) are upserted by `user_id` and carry `updatedAt` like every other entity so LWW works across devices.
- `music_songs` syncs custom songs only (`isCustom === true`); recommended default songs are merged locally on every client and are never uploaded.
- `sleep_recovery_entries` syncs the sleep schedule migration recovery records (`legacyEvent`, `reason`) so every device converges on the same recovery list.

All client entity tables have a unique index on `user_id, id` to support upserts. Soft delete via `deleted_at` on all entities except `profiles`. Singleton entities (`timer_settings`, `sleep_schedule_settings`, `profiles`) use `user_id` as the primary key and are upserted by `user_id` on the server; the client sends these without an `id` field.

**State transitions**:

Sync state machine (client side):
- `uninitialized` → `migrating` (first sign in, uploading local data) → `synced` (server acknowledged merge) → `syncing` (periodic push/pull) ↔ `offline` (network down, queueing mutations) → `syncing` (reconnect, flush queue) → `error` (persistent failure, user action needed)
- While `lastSyncVersion` is 0, only migration runs. A failed migration keeps the version at 0, and the next sync trigger retries migration rather than flushing the outbox, as specified in spec 0008.

Chunked upload state machine (server side):
- `chunks_received` (partial) → `reassembling` (all chunks received) → `processing` (reassembled payload processed as normal sync) → `completed` or `failed`

Entity lifecycle (server):
- `created` (upsert with new id) → `updated` (upsert with newer updatedAt) → `soft_deleted` (deletedAt set) → `purged` (hard delete on account deletion or manual cleanup)

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/sync` | `POST` | `lastSyncVersion` (int, req), feature keyed entity arrays (optional), `chunkIndex`, `totalChunks`, `payloadSha256`, `chunkJson`, and `chunkSha256` for chunked uploads | `serverVersion`, `serverTime` (ISO 8601 UTC), merged feature state, and `conflicts` | Bearer token with `data:read` and `data:write` abilities | `401` invalid token, `403` missing abilities, `422` validation or chunk hash error, `429` rate limited, `500` server error |

Each entity array contains upserts and deletion tombstones. For chunked uploads, the shared client builder sends each feature subset as raw `chunkJson` with `chunkSha256`; the server verifies the exact bytes before storing them. `payloadSha256` groups the chunks but is not recomputed. Spec 0007 owns the integrity rules. The response returns the merged state since the client's `lastSyncVersion`, using the server cursor `synced_at`, plus conflicts and `serverTime`. Spec 0008 owns the rule that version 0 can advance only after a successful full migration.

**Value sourcing**:

| Action | Value produced / displayed | Source |
| --- | --- | --- |
| First sign in migration upload | All local entities with client UUIDs and updatedAt | Web Zustand stores or, once implemented, durable mobile feature stores; the current mobile AsyncStorage outbox does not persist shared entity stores |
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

**Key invariants**:

- Every synced entity has a client generated UUID as primary key. The server never generates IDs.
- Wire entity field names are the client adapter field names; the server maps them to snake_case columns and stores nothing the client did not send.
- Every synced entity carries client `createdAt` and `updatedAt` (ISO 8601 UTC). Last write wins compares client `updatedAt`; incremental pull uses server stamped `synced_at`.
- Singleton entities (timer_settings, sleep_schedule_settings, profile) are identified by user_id on the server. The client sends these without an id field.
- Client `updatedAt` timestamps are authoritative for last write wins. The server does not overwrite `updatedAt` on upsert.
- Soft delete via `deleted_at` is the only deletion path. Hard delete only on account deletion.
- One `timer_settings`, one `sleep_schedule_settings`, one `profile` per user.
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
- No PII beyond what the user enters (task titles, journal content, etc.). Password hashes and tokens are not synced.
- Audit logs record sync operations (push, pull, conflict count, chunk count, duration_ms, entity_counts per feature) via the existing `AuthAuditLogger` pattern.
- Production traffic uses HTTPS. Database connections use TLS (`sslmode=require`).
- Chunk temp table has 1 hour TTL and is purged after reassembly or expiry. No partial payloads retained.

**Configuration required**:

- No new environment variables. Uses existing `DB_URL`, `DB_MIGRATION_URL`, Sanctum configuration, and `CORS_ALLOWED_ORIGINS`.
- The `data:read` and `data:write` abilities must be added to the Sanctum token abilities list in `AuthController` login and token refresh paths.
- The `sync_versions` table and chunk temp table are created by the sync migration.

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

## Build plan

Build approach: Skateboard (project default). The thinnest usable whole is the sync endpoint with one feature (tasks), then grow to all features. The data model is the coherent target; its migration is one migration creating all sync tables.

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
14. **Web: Sign out wipe** (clear all synced feature stores, reset lastSyncVersion, clear outbox). Satisfies **AC-12**.
15. **Mobile: Current sync foundation** uses SecureStore for credentials, AsyncStorage for the outbox, a shared chunk builder, foreground pulls, an active five minute interval, and adapters for tasks, subtasks, and timer settings. Entity stores remain memory only; this is a partial implementation of **AC-11**.
16. **Mobile: Complete data coverage** by selecting durable storage for entity stores and adding adapters for every remaining feature in **AC-1**. If operating system background execution is later required, design it separately. Satisfies the remaining **AC-1** and **AC-11** requirements.
17. **Mobile: Extend first sign in migration and sign out wipe** to the full feature set after durable stores and adapters are in place. Satisfies **AC-1**, **AC-12**.
18. **Integration test: Full sync cycle** across every supported feature (web create, mobile pull and edit, web pull, conflict resolution). This remains pending until mobile coverage is complete. Satisfies **AC-1** through **AC-7**, **AC-10**, **AC-11**.
19. **Integration test: Offline queue flush** (disconnect, mutate, reconnect, verify order and state). Satisfies **AC-8**.
20. **Integration test: Account deletion and sign out wipe** (verify server hard delete, local orphaned guest data). Satisfies **AC-12**, **AC-13**.
21. **Integration test: Chunked upload** (3 chunk payload, chunk 2 fails, retry chunk 2, verify reassembly). Satisfies **AC-19**.
22. **Integration test: Singleton upsert** (two devices first sign in with different timer_settings, verify no unique violation, LWW applies). Satisfies **AC-20**.
23. **Integration test: Clock skew** (device clock +2min, verify serverTime offset applied, LWW uses corrected timestamps). Satisfies **AC-21**.
24. **Integration test: BroadcastChannel messages** (leader sends SYNC_START/PROGRESS/COMPLETE, follower receives; leader dies, new election). Satisfies **AC-22**.
25. **Integration test: Idempotency keys** (duplicate completed_sessions create offline, reconnect, verify dedup). Satisfies **AC-23**.
26. **Integration test: Migration retry** (first sign in 500, verify 3 retries with 5s delay). Satisfies **AC-25**.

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

**Neutral**:

- One migration creates all sync tables; no schema changes to existing tables
- The `profiles` table uses `user_id` as PK (not UUID) because it is one per user and maps directly to the User model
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