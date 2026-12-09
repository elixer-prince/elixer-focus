# Expo app

## Overview

This workspace is the Expo and React Native mobile application. It uses Expo Router for file based navigation, with route files under `app/`.

## Key files

| File               | Owns                                                           |
| ------------------ | -------------------------------------------------------------- |
| `package.json`     | Expo dependencies and workspace commands                       |
| `app.json`         | Expo app identity, platform settings, plugins, and experiments |
| `app/_layout.tsx`  | Root Expo Router stack                                         |
| `app/index.tsx`    | Root route screen                                              |
| `tsconfig.json`    | Strict TypeScript settings and `@/*` alias                     |
| `eslint.config.js` | Expo ESLint flat configuration                                 |
| `services/sync/`   | Account data sync services, adapters, and token refresh        |

## Commands

Run these from `app/`:

```bash
npm run start
npm run android
npm run ios
npm run web
npm run lint
npm run test
```

## Conventions

- Add screens and layouts as files under `app/`, following Expo Router file based routing.
- Build native interfaces with React Native components rather than browser DOM elements.
- Keep TypeScript strict and use the `@/*` alias for imports rooted at this workspace.
- Declare mobile specific dependencies in this workspace's `package.json`.
- Initialize the shared task, Subtask, and timer settings stores from `services/shared-stores.ts` in the root layout. Keep these shared stores memory only and supply UUIDs with `expo-crypto`.

## Related specs

- [Shared code package](../docs/specs/_root/0002-shared-code-package.md)

## Agent skills

- [vercel-react-native-skills](../.agents/skills/vercel-react-native-skills/): `boostbrothers/agent-skills-fe`, React Native and Expo best practices
- [expo-data-fetching](../.agents/skills/expo-data-fetching/): `expo/skills`, authenticated requests, caching, retries, and offline patterns
- [auth-and-secure-storage](../.agents/skills/auth-and-secure-storage/): `zakariaf/ReactNative-Skills`, tokens in expo-secure-store and auth session patterns
- [add-expo-secure-store](../.agents/skills/add-expo-secure-store/): `khadinakbarlabs/expo-mobile-app-builder`, expo-secure-store usage for tokens and secrets
- [rn-state-and-storage](../.agents/skills/rn-state-and-storage/): `AratKruglik/claude-sdlc`, RN storage choice (AsyncStorage, MMKV, SecureStore) and Zustand persistence
- [mobile-local-storage](../.agents/skills/mobile-local-storage/): `TMHSDigital/Mobile-App-Developer-Tools`, AsyncStorage, expo-sqlite, SecureStore, and MMKV for on device data
- [mobile-offline-sync](../.agents/skills/mobile-offline-sync/): `TMHSDigital/Mobile-App-Developer-Tools`, offline first data, sync queues, and conflict resolution
- [persistence-and-migrations](../.agents/skills/persistence-and-migrations/): `zakariaf/ReactNative-Skills`, expo-sqlite tables, repositories, and forward only migrations

Declined: expo-crypto

MCP servers: `react-native-mcp` (recommended)
MCP servers: `react-native-mcp-kit` (recommended)
MCP servers: `mcp-rn-devtools` (recommended)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
