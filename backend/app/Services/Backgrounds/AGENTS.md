# Background Media Storage

## Overview

Laravel owns private background asset metadata and Cloudflare R2 objects. The API derives ownership from the signed in user and verifies stored file contents before registering an asset.

## Key files

| File                                                     | Owns                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------- |
| `app/Services/Backgrounds/BackgroundAssetService.php`    | Owner scoped asset lifecycle, validation, cleanup, and account purge    |
| `app/Services/Backgrounds/BackgroundObjectStore.php`     | Private R2 keys, signed URLs, content inspection, and object operations |
| `app/Http/Controllers/Api/BackgroundAssetController.php` | Authenticated upload, completion, read URL, and delete endpoints        |
| `app/Console/Commands/CleanupBackgroundObjects.php`      | Bounded cleanup sweep entry point                                       |
| `app/Jobs/Backgrounds/PurgeBackgroundAccountMedia.php`   | Queued account media purge with retry backoff                           |
| `config/filesystems.php`                                 | Dedicated `background_r2` disk                                          |
| `tests/Feature/BackgroundAssetsApiTest.php`              | API ownership and asset lifecycle coverage                              |
| `tests/Feature/BackgroundAssetCleanupTest.php`           | Cleanup and purge coverage                                              |
| `tests/Feature/BackgroundSyncTest.php`                   | Background sync integration coverage                                    |

## Commands

Run focused tests from the backend workspace:

```bash
php artisan test tests/Feature/BackgroundAssetsApiTest.php tests/Feature/BackgroundAssetCleanupTest.php tests/Feature/BackgroundSyncTest.php
```

Run the full backend suite with `composer test`.

## Conventions

- Derive the account ID from the authenticated request. Build object keys from that ID and server controlled asset and upload attempt IDs, never from request supplied ownership fields.
- Keep the background bucket private and separate from `BACKUP_R2_BUCKET`. Configure the `BACKGROUND_R2_*` values and exact CORS origins in the hosting environment; do not commit secrets.
- Verify stored bytes, detected media type, size, and image dimensions before registering asset metadata.
- Keep signed URLs and file contents out of logs, database metadata, and sync payloads.
- Delete the R2 object before committing a user initiated tombstone. Treat a missing object as already deleted, and leave the asset visible if storage deletion fails.
- Keep cleanup paginated and bounded. The hourly `backgrounds:cleanup` sweep handles abandoned and unreferenced objects; the purge job retries failures. The account deletion endpoint is a separate feature and is not implemented here.
- After account media purge, verify both pending and final object prefixes are empty before deleting metadata; retain metadata and retry if R2 still lists any object.

## Related spec

- [Custom page backgrounds](../../../../docs/specs/web/0020-custom-page-backgrounds/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
