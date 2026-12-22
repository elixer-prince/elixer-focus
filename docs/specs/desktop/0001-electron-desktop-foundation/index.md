# 0001 · Electron desktop foundation

**Date**: 2026-12-17
**Status**: Accepted

## Summary

Package the current Elixer Focus experience as a Linux desktop app. Electron will display the existing React app from a bundled Vite build, while the Laravel API continues to provide account sync. The desktop app keeps its local browser storage in a separate persistent profile.

## Requirements

**User stories**:
- As a Linux user, I want to run the existing focus experience as a desktop app so that I can use its current workflow outside a browser.

**Acceptance criteria**:
- **AC-1**: A Linux AppImage launches the existing React experience and its current route groups.
- **AC-2**: React Router routes continue to work after navigation and reload when served from the packaged app.
- **AC-3**: The desktop renderer calls the existing Laravel API through its configured API URL, with its app origin explicitly allowed by CORS.
- **AC-4**: Desktop `localStorage` and IndexedDB data persist in the Electron profile and remain separate from browser data.
- **AC-5**: Electron runs with renderer Node access disabled and web security enabled.
- **AC-6**: The design records browser limitations and follow up needs for later desktop specific work.

## Decision

**Chosen option**: Bundle the existing Vite build in Electron, serve it through a secure custom protocol, and package the Linux app as an AppImage with `electron-builder`.

The production origin is `app://elixer-focus`. The Electron window uses a persistent profile, loads the Vite development server during development, and loads packaged renderer files in production. It disables renderer Node access, enables context isolation and sandboxing, keeps web security enabled, and exposes no preload bridge. External web links open in the system browser.

## Feature design

**Data model sketch**:
- No new application entities or backend schema are needed.
- Existing Zustand state and auth tokens continue to use `localStorage`; Journal entries continue to use IndexedDB. Electron persists these in its own profile under the stable app origin.
- Desktop local data is not imported from the browser. Signed in account data continues to use the existing Laravel sync API.

**State transitions**:
- No new domain state machine. Electron creates the main window on startup and closes it through the normal application lifecycle.

**API surface**:
| Surface | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| Existing Laravel API | Existing `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` routes under `/api/*` | Existing request bodies and query parameters | Existing API response envelope | Existing bearer token from auth storage | Existing `401`, validation, server, and network error handling |
| Account sync | `POST /api/sync` | Existing client records and timestamps | Existing sync response envelope | Existing bearer token | Existing authentication, validation, server, and network errors |
| Renderer build configuration | Build time | `VITE_BASE_API_URL` set to the deployed API origin | Axios base URL under `/api` | Not applicable | The production build fails if the API URL is missing |

No new API endpoint is introduced. Production requests use the configured Laravel API origin directly. The backend CORS allowlist includes the exact renderer origin `app://elixer-focus`; unlisted origins remain rejected.

**Value sourcing**:
| Action | Value produced or displayed | Source |
|---|---|---|
| Load packaged renderer | HTML and asset contents | Vite output in packaged `web/dist` |
| Resolve a route reload | React application entry point | Existing route definitions in `web/src/app/router.tsx`; the protocol handler serves `index.html` for history routes |
| Call the API | API origin and `/api` base path | Production `VITE_BASE_API_URL` and existing Axios configuration in `web/src/config/axios.ts` |
| Persist local data | Zustand, auth, and Journal state | Existing `localStorage` and IndexedDB adapters, stored in the Electron profile for `app://elixer-focus` |
| Authorize account requests | Bearer token | Existing auth storage and Axios request interceptor |
| Allow API requests | Browser origin | Exact `app://elixer-focus` value in backend `CORS_ALLOWED_ORIGINS` |

**Key invariants**:
- Production renderer files are served from the packaged Vite output. A missing asset is not substituted with the application entry point; history routes are.
- Packaged asset requests resolve only inside the renderer directory. Requests that escape that directory are rejected.
- The protocol is registered before Electron becomes ready with the privileges needed for a secure, standard origin, renderer fetches, and CORS.
- The production origin remains `app://elixer-focus` so local storage identity and the backend allowlist stay stable.
- The renderer cannot access Node APIs directly. `nodeIntegration` is disabled, `contextIsolation` and `sandbox` are enabled, `webSecurity` remains enabled, and no preload bridge is exposed.
- In app navigation stays on `app://elixer-focus` in production and on the configured Vite development server origin in development. Other navigation is blocked; external `http` and `https` links open in the system browser, and other schemes are not opened.
- Existing persistence and sync adapters remain unchanged, and browser data is not imported.

**Security model**:
- The Electron main process owns protocol registration, renderer loading, navigation policy, and external link handling.
- The renderer is sandboxed and isolated from Node. API requests use existing bearer authentication without cookies or credentialed CORS.
- The backend allows only explicitly configured origins, including the exact desktop origin. No wildcard origin or disabled web security is permitted.

**Configuration required**:
- `VITE_BASE_API_URL`: deployed Laravel API origin baked into the production renderer build.
- `CORS_ALLOWED_ORIGINS`: backend deployment setting containing the exact `app://elixer-focus` origin in addition to its existing approved origins. This setting already exists and must not use a wildcard.

**Critical test scenarios**:
- Launch the Linux AppImage and confirm the existing home experience and route groups render, verifies **AC-1**.
- Navigate to a nested React Router route, reload it, and confirm the same route renders without missing assets, verifies **AC-2**.
- Confirm API requests use the configured API origin, CORS preflight accepts `app://elixer-focus`, and an unlisted origin is not allowed, verifies **AC-3**.
- Save local state, restart the Electron app, and confirm it persists; confirm the browser profile does not share it, verifies **AC-4**.
- Confirm renderer JavaScript cannot access `require` or Electron APIs, security preferences are enabled, unexpected navigation is blocked, and external web links open outside the app, verifies **AC-5**.
- Record background timer and notification capability limits and the follow up work they may require, verifies **AC-6**.

## Build plan

1. Add the `desktop` npm workspace, Electron and `electron-builder` dependencies, root development and build scripts, AppImage output under `desktop/release/`, and a separate Electron smoke test setup. Create the secure Electron shell, load the Vite server in development, support packaged renderer loading, restrict navigation, open external web links outside the app, and test protocol path confinement and window security. This establishes the shell and security boundary for **AC-1** and **AC-5**.
2. Configure the Vite production output and protocol handler for packaged assets and history route fallback. Set the production API URL, allow the exact desktop origin in backend CORS configuration and tests, and confirm storage remains in the separate Electron profile without changing existing adapters. This satisfies **AC-2**, **AC-3**, and **AC-4**.
3. Build and launch the Linux AppImage. Add Electron Playwright coverage for startup, route reload, Node isolation, navigation policy, and persistence across restart. Record browser capability limits and later desktop needs. This verifies **AC-1** through **AC-6**.

## Consequences

**Positive**:
- The desktop app uses the current React routes, providers, focus workflow, and account sync rather than maintaining a second interface.
- The app has a stable local origin and a separate persistent profile, so browser storage stays isolated without changing existing adapters.
- A single AppImage provides the first Linux delivery target without choosing a distribution package manager.

**Negative / tradeoffs**:
- Local only browser data is not visible in Electron, and local desktop data is not visible in the browser.
- The custom protocol, deep route fallback, and exact backend CORS origin require dedicated configuration and regression tests.
- Electron adds a desktop runtime and packaging workflow that must be maintained alongside the existing web build.

**Neutral**:
- The first release is Linux only. Windows and macOS packages and new native timer or notification features are out of scope. AppImage release publishing is defined in [spec 0002](../0002-appimage-release-publishing/index.md), and automatic updates are defined in [spec 0003](../0003-electron-appimage-auto-updates/index.md).

## Follow-up

- [x] Configure the deployed backend `CORS_ALLOWED_ORIGINS` value to include `app://elixer-focus` before distributing the AppImage; live preflight confirmed the desktop origin is allowed and unlisted origins are rejected.
- [x] Document that local only browser data is not migrated into the desktop profile; documented in the [desktop README](../../../../desktop/README.md).
- [ ] Revisit native desktop timer and notification behavior only if browser background throttling or notification limits are unacceptable after the first release.

## Rationale

Decision history and alternatives: see [`rationale.md`](rationale.md).