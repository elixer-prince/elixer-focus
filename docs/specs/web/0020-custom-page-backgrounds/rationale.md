# 0020 · Custom page backgrounds rationale

## Context

The Theme settings page currently offers built in color themes, but no user supplied media. Users want to add, preview, switch, and remove still or live backgrounds across the web app, while keeping the app readable. The selected background is one account preference, not a separate choice for each page, and the existing color theme remains independent.

The web app already has a shared route shell, persisted Zustand stores, and an account sync coordinator with client UUIDs, client timestamps, and a feature adapter registry. The Laravel API already uses Sanctum and an S3 compatible R2 client for database backups. The backup bucket is private and backup specific, and the database backup does not copy user media. Hosted authentication remains gated by the existing backup and restore readiness requirement.

The upload limits allow up to ten saved assets, each as large as 50 MiB, so file bytes must not travel through PostgreSQL or the JSON sync payload. Backgrounds are ordinary private personal media, not regulated data. When this decision was made, the backend had no account deletion endpoint, so this feature provided a reusable media purge service. Account deletion has since been implemented separately, and its finalizer invokes the object purge before hard deletion, as defined in [backend spec 0003](../../backend/0003-account-deletion/index.md).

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

## Rationale

The confirmed need for private files across signed in browsers rules out browser only storage. The existing sync service is designed for small structured records, while the largest upload is 50 MiB, so database blobs would couple media traffic to account sync and database backups. A dedicated R2 bucket reuses infrastructure the backend already operates and keeps binary transfer separate from JSON sync.

Signed URLs keep the bucket private without sending the Sanctum bearer token to R2. Separate credentials and a separate bucket prevent user files from sharing the backup access boundary. The tradeoff is operational cleanup and dependence on R2 as the only media copy; if a file is missing, the app falls back to the built in theme and the user reuploads it.

Keep original bytes and generate no stored thumbnails or transcoded variants. The selected size and count limits bound storage, while title and type cards avoid fetching the whole collection. Client resizing could reduce transfer size, but it would change user media and add another processing path without a stated need.