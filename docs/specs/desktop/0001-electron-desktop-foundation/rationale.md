# Decision record: Electron desktop foundation

## Context

Elixer Focus is an existing React 19 application built with Vite. Its browser router serves several route groups, Zustand state and auth tokens use `localStorage`, and Journal entries use IndexedDB. The renderer already calls a Laravel API through `VITE_BASE_API_URL`, and account data sync is part of the existing workflow.

The desktop feature needs to ship the existing workflow for Linux without introducing a second UI or changing the web and mobile applications. It also needs a stable origin for browser storage, working route reloads, and an API origin the backend can explicitly allow. The first release is a single AppImage, and automatic browser data migration and native desktop replacements are outside its scope.

## Options considered

### Bundle the Vite build through a custom protocol

Package the renderer with Electron and serve it from a stable, secure `app://` origin. The protocol handler serves static assets and returns the React entry point for history routes.

**Pros**:
- The renderer version is fixed with the desktop release and does not depend on the web deployment.
- The origin gives Electron its own persistent browser storage and can be named exactly in the backend CORS allowlist.
- Packaged files work without a local web server.

**Cons**:
- The protocol must be registered with the right security and fetch privileges, and route fallback must distinguish assets from history routes.
- CORS and storage behavior need explicit tests for the custom origin.

### Load the hosted web application

Open the deployed HTTPS web app inside Electron and reuse its deployment origin.

**Pros**:
- The renderer deployment and browser origin are reused with little packaging work.
- The web app can update independently of Electron.

**Cons**:
- The desktop package depends on network access and can change behavior without a package update.
- It does not provide a fixed, self contained renderer for the AppImage.

### Serve packaged files through a loopback HTTP server

Start a local HTTP server in Electron and load its loopback URL in the renderer.

**Pros**:
- The renderer gets a familiar HTTP origin and ordinary asset URL behavior.
- The Vite output can still be bundled with the desktop package.

**Cons**:
- The app must manage server startup, port selection, and shutdown.
- The loopback origin adds a local network service that is unnecessary for serving static files.

### Keep a separate desktop profile or add data transfer

The selected approach keeps Electron `localStorage` and IndexedDB separate from browser data. The alternative is to add a user initiated export and import for local only records.

**Pros**:
- A separate profile uses the existing persistence adapters and does not add a transfer format or import validation path.
- Account data remains available through the existing Laravel sync API.

**Cons**:
- Local only browser records do not appear in the desktop app.
- Users who want those records in both places need a future explicit transfer feature.

### Choose the Linux package and build workflow

The first artifact is an AppImage built with `electron-builder`. A Debian package or both AppImage and Debian package could cover a more specific installation flow, while Electron Forge could provide a broader integrated Electron packaging workflow.

**Pros**:
- AppImage is a portable single file and does not choose a package manager.
- `electron-builder` directly produces the one selected artifact, keeping the initial workflow focused.

**Cons**:
- AppImage does not provide the package manager integration of a Debian package.
- Choosing `electron-builder` for one format leaves the broader development and packaging workflow of Electron Forge unused.

## Rationale

The bundled protocol best fits the fixed AppImage release and existing browser based renderer. It keeps the UI version with the package, serves deep route reloads without a local server, and gives local storage a stable origin distinct from the website. The security and CORS requirements are real costs, but they are explicit and testable rather than reasons to relax Electron security.

The separate Electron profile avoids an unplanned export and import system, while the existing Laravel sync API remains the account data path. AppImage fits the Linux first release without committing to one package manager, and `electron-builder` directly produces that single artifact; Electron Forge would add a broader workflow the first release does not need. Browser timer throttling and notification behavior remain browser capabilities, so native replacements are deferred rather than promised by this foundation.