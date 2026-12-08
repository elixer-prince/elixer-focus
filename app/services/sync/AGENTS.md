# Account data sync (mobile)

## Overview

Mobile mirror of the web sync architecture for signed in users: the same `POST /api/sync` contract, the same adapter diff and outbox model, persisted to AsyncStorage instead of localStorage. There is no BroadcastChannel or Web Lock; the coordinator always leads. Pulls happen on app foreground and a five minute interval, and a 401 triggers a credential based token refresh before the sync fails. Spec [0006](../../../docs/specs/_root/0006-account-data-sync/index.md).

## Key files

| File                  | Owns                                                         |
| --------------------- | ------------------------------------------------------------ |
| `sync-store.ts`       | Persisted outbox and sync status via AsyncStorage            |
| `sync-api.ts`         | `postSync` request and `SyncApiError` subtype classification |
| `axios-client.ts`     | Axios instance with bearer token from SecureStore            |
| `sync-coordinator.ts` | Diff caches, outbox flush, migration retry, refresh on 401   |
| `sync-registry.ts`    | Adapters for tasks, subtasks, and timer settings             |
| `token-refresh.ts`    | SecureStore credentials and re-login for a fresh token       |
| `auth.ts`             | `signOut`: clear tokens, clear credentials, wipe synced data |
| `useSync.ts`          | Coordinator lifecycle on AppState foreground, wipe on guest  |
| `index.ts`            | Public barrel for the sync service                           |

## Conventions

- Mirror the web coordinator and keep entity wire shapes identical so one backend FEATURES map serves both clients.
- Apply merged entities atomically with wire `createdAt` and `updatedAt` intact; the same last write wins rule as web applies.
- Tokens and credentials live in `expo-secure-store`; the outbox lives in AsyncStorage. Never store tokens in AsyncStorage.
- On sign out or an unauthorized response, run `wipeSyncedData` before continuing as a guest.

## Gotchas

- Session status is module state set through `setSessionStatus`; `useSync` reads it once at mount.
- Mobile currently syncs tasks, subtasks, and timer settings only. New adapters must match the web `extract`/`apply` contract and the backend FEATURES map.

## Agent skills

- [mobile-local-storage](../../../.agents/skills/mobile-local-storage/): `TMHSDigital/Mobile-App-Developer-Tools`, mobile persistence with AsyncStorage and Expo SecureStore
- [mobile-offline-sync](../../../.agents/skills/mobile-offline-sync/): `TMHSDigital/Mobile-App-Developer-Tools`, offline first sync patterns for mobile apps
- [persistence-and-migrations](../../../.agents/skills/persistence-and-migrations/): `zakariaf/ReactNative-Skills`, React Native data persistence and migrations

## Related specs

- [0006 account data sync](../../../docs/specs/_root/0006-account-data-sync/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
