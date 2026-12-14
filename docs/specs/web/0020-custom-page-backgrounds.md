# 0020. Custom page backgrounds

**Date**: 2026-12-13
**Status**: Proposed

## Summary

Signed in web users can keep a private collection of image and video backgrounds and use one choice across the app. Files live in a dedicated Cloudflare R2 bucket (cloud file storage), while titles and the active choice use existing account sync (the service that shares data across signed in browsers). A fixed translucent surface style keeps the existing color theme intact and preserves readable content.

## Context

The Theme settings page currently offers built in color themes, but no user supplied media. Users want to add, preview, switch, and remove still or live backgrounds across the web app, while keeping the app readable. The selected background is one account preference, not a separate choice for each page, and the existing color theme remains independent.

The web app already has a shared route shell, persisted Zustand stores, and an account sync coordinator with client UUIDs, client timestamps, and a feature adapter registry. The Laravel API already uses Sanctum and an S3 compatible R2 client for database backups. The backup bucket is private and backup specific, and the database backup does not copy user media. Hosted authentication remains gated by the existing backup and restore readiness requirement.

The upload limits allow up to ten saved assets, each as large as 50 MiB, so file bytes must not travel through PostgreSQL or the JSON sync payload. Backgrounds are ordinary private personal media, not regulated data. The backend has no account deletion endpoint today, so this feature can provide the media purge service but cannot connect it to an endpoint that does not exist.

## Requirements

**User stories**:

* As a signed in web user, I want to add, preview, switch, and remove backgrounds so that the app feels personal across my pages.
* As a signed in user, I want my background choice and saved collection on my other web browsers so that my account looks consistent.
* As a user, I want page content to remain readable over any background so that personalization does not interfere with using the app.

**Acceptance criteria**:

* **AC-1**: Theme settings has a separate `Custom backgrounds` section after the current color theme groups. It shows saved asset titles and media types with an explicit `Preview` action, and does not download every saved asset to create thumbnails. Guests see a sign in prompt and disabled account actions; existing color theme selection remains available. Signed out routes use the current built in theme surface.
* **AC-2**: A user can add JPEG, PNG, or WebP images no larger than 10 MiB (10,485,760 bytes) and 40 megapixels, or MP4 and WebM videos no larger than 50 MiB (52,428,800 bytes). The browser rejects videos longer than 60 seconds; this duration rule is not server enforced. Before registering an asset, the server verifies actual file content with PHP `finfo`, byte size from R2, and image dimensions with PHP `getimagesize`. Store the original bytes unchanged; cover crop is display only, with no image reencoding or video transcoding.
* **AC-3**: Each saved asset has a required title of at most 100 characters, prefilled from the uploaded file name without its extension and editable before upload and later in the collection. Duplicate titles are allowed. Each account can have at most ten non deleted assets, with no separate aggregate byte quota. The cap is checked again when upload completion registers the asset, including concurrent completions.
* **AC-4**: Upload uses a progress reporting single transfer. The signed upload URL expires after ten minutes. An accessible app shell indicator shows transfer progress across route navigation. Network, expiry, or transient R2 failures keep the selected file and title available in the current app session for a retry with a fresh URL. Validation failures show the reason and require a corrected or replacement file. An asset does not enter the saved collection until completion verifies it. The transfer continues across in app navigation, but sign out or page reload cancels the in memory file. Incomplete upload objects are removed after 24 hours.
* **AC-5**: A saved asset can be previewed temporarily across the Theme settings page and its glass surfaces. `Apply` changes the account wide active choice only after the user confirms; `Cancel` or leaving the page clears the preview without changing the saved choice. The active choice persists across visits and signed in web browsers. The built in color theme remains independently selectable.
* **AC-6**: One shared background layer renders the active asset across app route groups while the signed in account is loaded. It includes the Default, Settings, Auth, Error, and any registered Onboarding routes. Show the built in theme while account state, a signed URL, or media is loading; do not delay app startup, and use the existing 500 millisecond theme transition when media becomes available. Request a fresh read URL for an active or explicitly previewed asset on load and after expiry. If renewal fails, use the built in theme and show the asset error in Theme settings. Signed out pages use the built in theme. Images and videos use a centered cover crop; there are no per asset crop controls in this release.
* **AC-7**: The fixed theme aware glass treatment meets at least 4.5:1 contrast for normal text and 3:1 for large text and key UI boundaries. If there is no active asset, the account is signed out, a read URL cannot be obtained, an object is missing, or a device cannot decode a video, the built in theme is the fallback. A missing or unsupported asset is reported in Theme settings and is not silently removed from the account.
* **AC-8**: Video backgrounds play muted and loop when motion is allowed, pause while the document is hidden, and do not animate when `prefers-reduced-motion` is enabled. Show a decoded still frame when available, otherwise use the built in theme. Unsupported codecs on one device do not change the account selection or prevent another compatible device from using the asset.
* **AC-9**: The web sync contract includes `backgroundAssets` and the `backgroundSettings` singleton. Each browser performs a one time `backgroundInitialSync` reconciliation regardless of its existing global sync cursor, then uses the existing last write wins flow. Until that first account state applies, Theme settings shows a loading state and disables background actions. Offline title and selection changes use the existing outbox. Upload and preview require network access, no app managed file cache is added, and the built in theme is used when a private read URL is unavailable. Sign out clears the local background state and outbox under the current account sync contract, so unsynced changes are discarded.
* **AC-10**: Only the owning signed in account can upload, read, rename, select, or remove its assets. R2 objects are private; object keys and signed URLs never appear in sync payloads or persisted browser state. Upload URLs last ten minutes and read URLs last one hour. Removal uses the shared `useConfirm()` dialog and requires a network connection. R2 deletion must succeed before the server commits a tombstone; if it fails, the asset remains in the collection with a retryable error. Removing the active asset sets the active choice to null, which reveals the built in theme. A deleted asset cannot be restored by a stale sync update.
* **AC-11**: The backend expires pending R2 objects after 24 hours and runs an hourly sweep for unreferenced final objects older than 24 hours. It provides an idempotent account media purge service and queued job that reports completion only after R2 confirms deletion. The job retries transient failures five times with backoff of 60, 300, 900, 3600, and 10800 seconds. After exhaustion, cleanup remains incomplete and the failed job is available for operator retry. The account deletion endpoint is outside this feature; its future implementation must revoke access, mark removal pending, call the purge service, and hard delete the account only after cleanup succeeds.

## Options considered

### Option 1: Browser local files

Keep the selected files in browser storage and apply them without a media API.

**Pros**:

* Requires no object storage routes or bucket credentials.
* Keeps guest usage local to the current browser.

**Cons**:

* Does not meet the confirmed cross device account requirement.
* Browser quotas, sign out cleanup, and large video files create a second persistence system.

### Option 2: Store file bytes in PostgreSQL

Store image and video bytes with the account records and sync them through the backend.

**Pros**:

* Keeps account data in one database and uses the existing ownership boundary.
* Avoids signing browser requests to a separate storage service.

**Cons**:

* Files up to 50 MiB would make sync requests, database backups, and restores substantially larger.
* The existing account sync contract is for structured data, not large binary media.

### Option 3: Private R2 media with account sync metadata

Store media in a dedicated private R2 bucket, use short lived signed URLs for file transfer, and sync only verified metadata and the active choice.

**Pros**:

* Reuses the backend's existing S3 compatible R2 client without adding a provider or client library.
* Keeps large file traffic out of Laravel and PostgreSQL while preserving private account ownership.
* Uses existing account sync for cross device metadata and preference changes.

**Cons**:

* Requires a separate bucket, scoped credentials, CORS configuration, signed URL routes, and object cleanup.
* R2 is the only copy of each file, so a permanently missing object cannot be restored from the database backup.

## Decision

**Chosen option**: Option 3: Private R2 media with account sync metadata

Use a private R2 bucket dedicated to user backgrounds. The browser uploads directly with a short lived signed URL from Laravel; the existing sync endpoint carries only asset metadata and the account wide active choice. Keep the existing color theme store and feature state separate.

**Implementation skills**: `cloudflare-r2` (`bagelhole/devops-security-agent-skills`, `.agents/skills/cloudflare-r2/`) · `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`) · `laravel-sanctum-api-auth` (`neuraliq/laravel-sanctum-api-auth`, `.agents/skills/laravel-sanctum-api-auth/`) · `postgres-best-practices` (`neondatabase/postgres-skills`, `.agents/skills/postgres-best-practices/`) · `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`)

## Rationale

The confirmed need for private files across signed in browsers rules out browser only storage. The existing sync service is designed for small structured records, while the largest upload is 50 MiB, so database blobs would couple media traffic to account sync and database backups. A dedicated R2 bucket reuses infrastructure the backend already operates and keeps binary transfer separate from JSON sync.

Signed URLs keep the bucket private without sending the Sanctum bearer token to R2. Separate credentials and a separate bucket prevent user files from sharing the backup access boundary. The tradeoff is operational cleanup and dependence on R2 as the only media copy; if a file is missing, the app falls back to the built in theme and the user reuploads it.

Keep original bytes and generate no stored thumbnails or transcoded variants. The selected size and count limits bound storage, while title and type cards avoid fetching the whole collection. Client resizing could reduce transfer size, but it would change user media and add another processing path without a stated need.

## Feature design

**Data model sketch**:

| Entity | Primary key | Required fields | Nullable fields | Relationship |
| --- | --- | --- | --- | --- |
| `background_assets` | `id` (`uuid`, client generated) | `user_id` (`bigint` FK), `title` (`text`, at most 100 characters), `media_type` (`image` or `video`), `content_type` (`text`), `size_bytes` (`bigint`), `created_at`, `updated_at` (`timestamptz`, client timestamps) | `deleted_at` (`timestamptz`, sync tombstone) | One user owns zero to ten non deleted assets. Titles are not unique. |
| `background_settings` | `user_id` (`bigint` PK and FK) | `created_at`, `updated_at` (`timestamptz`, client timestamps) | `active_background_id` (`uuid` FK) | One row per user at most. The optional active reference must point to a non deleted asset owned by the same user. |

`background_assets` has a unique `(user_id, id)` constraint for owner scoped upserts and the composite active asset foreign key. Its collection query is indexed by owner and deletion state, with creation time for stable newest first ordering. `background_settings.active_background_id` is null until the user applies an asset; null means use the existing built in theme. The actual R2 object key is not a database field: the server derives the final key from authenticated `user_id` and `id`. The temporary key also uses a server generated upload attempt ID. Keys are never stored or sent as separate values; a signed URL temporarily contains its target path.

The media type, MIME type, and byte size are server verified and immutable after completion. Title and timestamps follow the existing client owned sync contract. A database row remains as a tombstone after removal so other devices can learn about deletion; its R2 object is permanently deleted before that tombstone is committed. Account deletion removes the remaining rows only after the purge service confirms the R2 objects are gone.

**State transitions**:

* Upload: `draft` → `URL issued` → `uploading` → `verifying` → `saved inactive`. A transfer or verification failure returns to the in memory draft for retry. An abandoned temporary object expires after 24 hours.
* Preview: `saved inactive` or `active` → `temporary preview` → `active` on Apply, or back to its prior saved state on Cancel or leaving Theme settings. Preview state is not persisted or synced.
* Selection: `no active asset` ↔ `active asset`. The selection is one account singleton and may reference only a saved, non deleted asset.
* Removal: `saved` or `active` → `deleting` → `tombstoned` after R2 confirms deletion. If R2 fails, return to the saved state and show a retryable error. Tombstones cannot transition back to saved; reupload creates a new UUID.
* Account purge: `pending` → `purged` after the queued job deletes all pending and final keys. A failed R2 operation keeps cleanup pending for retry.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/background-assets/upload-url` | `POST` | `assetId: uuid`, `contentType: string`, `sizeBytes: integer` | `uploadUrl`, `uploadAttemptId`, `expiresAt` (10 minutes) | Sanctum `data:write` | `409` duplicate ID or asset cap, `422` unsupported type or size, `503` R2 signing failure |
| R2 signed upload URL | `PUT` | Raw file bytes and the signed `Content-Type` header | R2 upload status | Ten minute signed URL; no API bearer token | Expired URL or network failure; request a fresh URL and retry from the beginning |
| `/api/background-assets/{id}/complete` | `POST` | `uploadAttemptId: uuid`, `title: string`, `createdAt: ISO 8601 UTC`, `updatedAt: ISO 8601 UTC`, timestamps adjusted by the existing sync clock offset | Verified asset metadata and a one hour `previewUrl` with `expiresAt` | Sanctum `data:write` | `404` missing attempt, `409` account cap, `422` invalid stored content, `503` R2 or database failure |
| `/api/background-assets/{id}/read-url` | `GET` | Asset UUID in the path | One hour signed `url` and `expiresAt` | Sanctum `data:read`, owner only | `404` missing, deleted, or not owned; `503` R2 failure |
| `/api/background-assets/{id}` | `DELETE` | `updatedAt` and `deletedAt` client timestamps adjusted by the existing sync clock offset | Deleted asset ID, tombstone time, and cleared setting when applicable | Sanctum `data:write`, owner only | `404` not owned; `503` R2 failure, with no tombstone committed |
| `/api/sync` | `POST` | Existing `lastSyncVersion`, `backgroundAssets` entity array, `backgroundSettings` singleton, optional request only `backgroundInitialSync` | Merged background entities, `serverVersion`, `serverTime`, and `conflicts` in the existing response envelope | Sanctum `data:read` and `data:write` | `422` invalid or deleted active asset or attempted asset tombstone; existing `401`, `403`, `429`, and server error behavior |

The completion endpoint verifies the temporary object, copies it to the final account and asset key, removes the temporary object, then registers the metadata in the server change feed. Repeating completion for an already registered asset ID returns its existing record and a fresh preview URL. The `DELETE` endpoint treats an already missing R2 object as deleted, so retries remain idempotent. Laravel responses use the existing `success`, `data`, and `message` envelope; R2 responses do not.

The sync wire shape is:

* `backgroundAssets` upserts: `id`, `title`, `mediaType`, `contentType`, `sizeBytes`, `createdAt`, and `updatedAt`. The server accepts title and timestamp updates for existing records, but does not allow clients to alter verified media fields or create an asset without a verified upload. `deletedAt` is pull only; a sync request containing it is rejected because only the dedicated delete endpoint can remove the R2 object and write a tombstone.
* `backgroundSettings`: one singleton with nullable `activeBackgroundId`, `createdAt`, and `updatedAt`; it has no `id` on the wire.
* `backgroundInitialSync`: request only boolean. The server returns the account's full current collection and setting even when the browser's global sync cursor is already ahead. The browser clears its marker only after the initial data applies successfully.

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Choose a file | Client asset UUID, declared MIME type, and declared byte size | Browser `crypto.randomUUID()` and the selected `File` fields `type` and `size` |
| Name an asset | Required title, initially without the file extension | User input, prefilled from the selected file name; server enforces 100 characters |
| Authorize upload | Signed upload URL, attempt ID, expiry | Laravel derives the temporary key from authenticated `user_id`, asset UUID, and a generated attempt UUID; expiry is issue time plus 600 seconds |
| Verify upload | `mediaType`, `contentType`, and `sizeBytes` | R2 object size metadata, PHP `finfo` over stored bytes, and PHP `getimagesize` for image dimensions. Video duration comes only from browser video metadata and is not server enforced |
| Register asset | Asset ID, title, and client timestamps | Upload request ID and title plus client `createdAt` and `updatedAt`, adjusted by `sync-store.clockOffsetMs` from the last `serverTime`; server verified media metadata |
| Remove asset | `deletedAt` and `updatedAt` tombstone values | User confirmation time adjusted by `sync-store.clockOffsetMs`; sent only to the dedicated delete endpoint |
| Display or preview media | Signed read URL and expiry | Owner checked completion or read URL endpoint, called when the asset becomes active or previewed and again after expiry; expiry is issue time plus 3600 seconds. URLs are kept in memory only |
| Render active background | Media object and user wide selection | `background_settings.active_background_id` and the matching non deleted `background_assets` row, resolved for the authenticated user |
| Apply or clear selection | Active asset ID or null | User Apply action; null on removing the active asset |
| Enforce collection cap | Current saved asset count | Non deleted `background_assets` rows for `user_id`, checked under a database transaction at completion with maximum 10 |
| Reconcile account data | Full first collection, then incremental updates | Persisted per browser `backgroundSyncInitialized` marker, `backgroundInitialSync`, and the existing `lastSyncVersion` cursor |
| Choose a fallback | Built in theme or active media | Authentication state, nullable active asset ID, `prefers-reduced-motion`, read URL result, and browser playback result |
| Clean abandoned objects | Age and ownership of an R2 key | R2 `LastModified`, derived owner and asset key, a 24 hour age threshold, and the hourly final object sweep |
| Configure R2 CORS | Allowed production origin | The exact hosted frontend origin already listed in backend `CORS_ALLOWED_ORIGINS`, plus `http://localhost:5173` |
| Purge account media | Pending and final R2 keys | Account `user_id` and saved asset UUIDs; the future account deletion endpoint must invoke the purge service before hard deletion |

**Key invariants**:

* The authenticated user ID is the sole source of `user_id`; it is never accepted from a request body.
* Every saved asset belongs to one account. Asset IDs are client UUIDs, and duplicate titles are permitted.
* At most ten non deleted assets exist per account. The selected per file limits imply a theoretical maximum of 500 MiB if all ten assets are maximum size videos; there is no additional account byte quota.
* Verified `mediaType`, `contentType`, and `sizeBytes` cannot be changed through account sync. A sync update cannot create an asset row without a verified upload completion.
* R2 object keys are derived server side and are never present as separate values in database records, sync payloads, or responses. A signed URL temporarily embeds its target path, is a short lived bearer link, and is never persisted or logged.
* The bucket is private and distinct from `BACKUP_R2_BUCKET`. Its read and write credentials are scoped to that bucket.
* A background settings row has at most one active asset, which must be owned by the same account and not tombstoned. Deleting the active asset clears the reference.
* R2 deletion must succeed before a user initiated tombstone is committed. Missing objects are treated as already deleted; provider failures leave the asset visible for retry.
* The dedicated delete endpoint is the only path that writes a background asset tombstone. Sync pulls return tombstones, but sync requests cannot write them or bypass R2 deletion.
* A tombstone is permanent. A later stale upsert cannot restore an asset; the user must upload a new asset with a new UUID.
* Signed out sessions and guests never receive a private media URL. The existing theme is the fallback when the account is not loaded or media is unavailable.
* The app does not cache file bytes, signed URLs, or upload `File` objects in persistent browser storage. The active read URL uses `Cache-Control: private, no-store`.
* The persisted Zustand background store uses `createPersistOptions()` with a migration handler and stores only account metadata and the active asset ID.
* Client `createdAt`, `updatedAt`, and `deletedAt` use ISO 8601 UTC and the existing account sync clock offset and last write wins behavior.

**Security model**:

Only a signed in account can create, read, rename, select, or delete its own backgrounds. All API access uses the current Sanctum bearer token and `data:read` or `data:write` abilities. Every asset query includes the token user's `user_id`; a foreign or deleted asset returns `404` rather than revealing its existence. The account ID in every object key comes from the authenticated user, not client input.

The bucket has no public access. Laravel issues ten minute signed `PUT` URLs and one hour signed `GET` URLs after ownership and validation checks. Browser to R2 traffic uses a separate native `XMLHttpRequest`, never the API Axios client that attaches the bearer token. R2 CORS allows only the exact production web origin already listed in backend `CORS_ALLOWED_ORIGINS` and local Vite origin, with required `PUT`, `GET`, and `HEAD` methods and `Content-Type` and `Range` headers. The backend uses a separate bucket scoped credential, and logs operation, user ID, asset ID, size, and outcome without signed URLs, bearer tokens, or file contents. The feature handles ordinary private personal media and adds no regulatory audit workflow.

**Configuration required**:

* `BACKGROUND_R2_ENDPOINT`: HTTPS S3 compatible endpoint for the Cloudflare account.
* `BACKGROUND_R2_BUCKET`: dedicated private bucket for user backgrounds, separate from database backups.
* `BACKGROUND_R2_ACCESS_KEY_ID` and `BACKGROUND_R2_SECRET_ACCESS_KEY`: bucket scoped read and write credentials, stored in the backend Render environment and never committed.
* R2 bucket CORS: the exact production web origin already in backend `CORS_ALLOWED_ORIGINS` plus `http://localhost:5173`; no wildcard origins or public bucket access.
* R2 lifecycle and reconciliation: expire `pending/` objects after 24 hours and run an idempotent hourly sweep for unreferenced final objects older than 24 hours through the existing database queue and system tick.
* No new client dependency or new queue service. Upload and read URL lifetimes are fixed at 600 and 3600 seconds in backend configuration.

**Critical test scenarios**:

* Happy path: upload a valid still image, verify it in R2, sync it to a second signed in browser, preview, apply, see global upload progress while navigating, and refresh a read URL after expiry. Verifies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-9**.
* Validation and retry: reject an unsupported MIME type, oversize file, image over 40 megapixels, invalid title, and over cap upload; simulate R2 timeout and expired URL, retain the current draft, and retry without creating a duplicate asset. Verifies **AC-2**, **AC-3**, **AC-4**.
* Video behavior: play a supported video muted and looped, pause it in a hidden tab, respect reduced motion, and fall back locally when the browser cannot decode it. Verify the 60 second check is browser only. Verifies **AC-6**, **AC-8**.
* Deletion failure: make R2 deletion fail and verify the collection and active choice remain unchanged; retry successfully and verify the tombstone reaches another browser and cannot be resurrected by a stale upsert. Verifies **AC-7**, **AC-10**.
* Authorization: verify a guest receives no private URL and a second account cannot read, complete, or delete another user's asset. Verifies **AC-1**, **AC-10**.
* Initial sync and cleanup: use a browser whose global cursor is already ahead, verify the one time full background reconciliation, expire incomplete objects at 24 hours, and retry account purge while R2 is unavailable. Verifies **AC-9**, **AC-11**.

## Build plan

Build approach: Skateboard. Deliver one usable still image path across storage, API, sync, settings, and route rendering first. Add video only after the image path can be uploaded, previewed, applied, synchronized, and removed end to end.

1. Add one migration for `background_assets` and `background_settings`, owner scoped indexes and foreign keys, a dedicated `background_r2` disk, and the signed upload, completion, read, and delete operations. Extend `SyncController` and `SyncService` with background metadata, the initial reconciliation marker, verified asset registration, and the existing response envelope. Add private ownership, R2 error, cap race, idempotency, and tombstone tests. Satisfies **AC-2**, **AC-3**, **AC-7**, **AC-9**, **AC-10**.
2. Implement the still image vertical slice in the web client. Add the separate persisted background store with `createPersistOptions()`, a migration handler, and a metadata only partialize rule; add the sync adapter, first account reconciliation, Theme settings section, upload progress service and app shell indicator, text and type cards, temporary page preview, Apply and Cancel, and one shared background layer in `AppShell`. Keep the store free of files and URLs, and test the signed in, signed out, sync, route, contrast, and failure states. Satisfies **AC-1**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-9**.
3. Add the background object cleanup command and account media purge service/job on the existing database queue. Make the job idempotent, batch object deletion within the system tick time limit, retry transient R2 failures, and leave the future account deletion endpoint as a follow up. Test abandoned staging files, unreferenced final files, and pending account cleanup. Satisfies **AC-3**, **AC-10**, **AC-11**.
4. Add MP4 and WebM support after the still image slice works. Implement browser duration and dimension checks, shared video playback, hidden tab pause, reduced motion behavior, and device specific fallback without adding transcoding. Test supported and unsupported codecs and ensure a failed device does not change the account selection. Satisfies **AC-2**, **AC-5**, **AC-6**.
5. Configure the dedicated private R2 bucket, scoped credentials, exact CORS origins, and Render environment values. Apply the PostgreSQL migration through the existing direct migration connection and verify the feature only after the hosted Auth API gate is cleared. Satisfies **AC-1**, **AC-8**, **AC-11**.

## Consequences

**Positive**:

* Signed in users get one private background collection and selection across web browsers.
* Large files bypass Laravel and the account sync JSON payload, while titles and preferences reuse the existing sync model.
* Guests, built in themes, and the native mobile app keep their current behavior.

**Negative / tradeoffs**:

* R2 credentials, CORS, signed URL handling, and cleanup add operational work. The separate bucket is not included in the existing database backup.
* If an R2 object is permanently missing, the user must reupload it. There is no second media copy or restore path.
* Ten maximum size videos can occupy 500 MiB per account. There is no aggregate quota in this release.
* The 60 second video limit is a browser check, not a server guarantee. A custom client can bypass it, although server MIME and byte size limits still apply.
* Browser video codec support varies. An unsupported device falls back to the built in theme and cannot preview that asset.
* The account purge service is ready for an account deletion flow, but this feature does not add or wire the missing endpoint.
* Production use remains blocked while hosted authentication and the Sanctum token migration are gated on backup and restore readiness.

**Neutral**:

* Asset tombstone rows remain in PostgreSQL for sync until account deletion, but their R2 file is permanently removed and they cannot be restored.
* `backgroundAssets` and `backgroundSettings` extend the existing sync feature registry; the sync transport and 60 request per minute per user limit do not change.
* Backgrounds are web only. No Expo screen or mobile file cache is added.

## Follow-up

* [ ] Add an account deletion endpoint in its own feature. It must revoke access, mark deletion pending, call the account media purge service, and hard delete the account only after R2 cleanup succeeds.
* [ ] Clear the hosted Auth API gate and Sanctum token migration prerequisite after the existing backup and restore readiness requirement is met; production release depends on it.
* [ ] Design any future theme store separately. Sellable theme bundles, descriptions, custom color palettes, adjustable blur, larger paid caps, and manual crop controls are not part of this feature.
* [ ] If the 60 second video duration becomes a hard security or storage limit, add server side media probing as a separate decision; this release checks duration in the browser only.