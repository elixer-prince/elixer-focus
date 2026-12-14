# Custom Backgrounds

## Overview

Signed in users manage private image and video backgrounds from Theme settings. File transfer, synced metadata, and app wide rendering stay separate from the built in color themes.

## Key files

| File                                      | Owns                                                                |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `components/CustomBackgroundsSection.tsx` | Collection, title editing, preview, apply, and removal              |
| `components/BackgroundLayer.tsx`          | Shared signed in rendering, URL renewal, video motion, and fallback |
| `services/background-validation.ts`       | Browser file type, size, image dimension, and video duration checks |
| `services/background-api.ts`              | Laravel upload, completion, read URL, and delete requests           |
| `services/background-upload.ts`           | Direct file transfer with progress, retry, and cancellation         |
| `stores/background-store.ts`              | Persisted asset metadata, active selection, and initial sync marker |
| `stores/background-upload-store.ts`       | Transient upload draft and progress state                           |
| `../sync/services/sync-registry.ts`       | Background metadata and selection adapters                          |
| `../../app/layout/AppShell.tsx`           | Shared background layer placement                                   |

## Commands

Run focused tests from the repository root:

```bash
npm --prefix web run test -- --run src/features/backgrounds/__tests__
```

## Conventions

- Persist asset metadata and the active asset ID only. Keep browser `File` objects and signed URLs in transient state, and never sync object keys or file bytes.
- Request upload URLs from Laravel, then send the original file with `XMLHttpRequest` directly to private R2 storage. Do not attach the API bearer token to that transfer.
- Keep `uploadAttemptId` in the transient draft after transfer. On retry, call completion with that attempt before requesting a new upload URL; clear a missing attempt so the draft can transfer again.
- Use server verified metadata for saved assets. Keep ownership checks, stored content validation, and object key derivation in the backend.
- Keep the first account collection reconciliation complete before enabling background actions. Preserve wire timestamps through the sync adapter.
- Render the shared layer only for an authenticated account, renew read URLs as needed, and fall back to the built in theme when media is unavailable. Respect reduced motion and pause video while the document is hidden.
- Keep background selection separate from built in color theme state.

## Related spec

- [Custom page backgrounds](../../../../docs/specs/web/0020-custom-page-backgrounds/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
