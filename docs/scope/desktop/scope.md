# Scope: Elixer Focus System (desktop)

An Electron desktop companion for the existing focus app. Start by packaging the current focus workflow for Linux, before adding desktop specific features.

**Build approach:** Skateboard (MVP first; ship the thinnest usable whole, then grow).
**Workflow:** Alpha (after /develop, run /check verify). The first desktop package needs a real launch and workflow check without adding a full review chain.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use /develop and skip /architect. You decide when a feature is done._

## At a glance

| # | Feature | Phase | Status |
|---|---------|-------|--------|
| 1 | Electron desktop foundation | Foundation | done |
| 2 | AppImage release publishing | Release | done |
| 3 | Electron AppImage auto updates | Updates | done |
| 4 | Signed update manifests | Updates | planned |

## Foundations

### 1. Electron desktop foundation · done

Package the existing focus workflow as a Linux desktop app. Keep the first slice focused on launching the current experience; identify the browser limitations that need a later desktop specific solution in the design spec.

**Done when:** the existing focus workflow launches in the Electron desktop app on Linux, and the desktop build and data boundaries are defined before adding platform specific capabilities.

- [x] Design it (spec): `/architect electron desktop foundation`
- **Spec**: [0001](../../specs/desktop/0001-electron-desktop-foundation/index.md)
- **Code**: [desktop](../../desktop/)
- [x] Build it: `/develop electron desktop foundation`
  - [x] Secure Electron workspace and shell, satisfies AC-1 and AC-5
  - [x] Packaged renderer, API, CORS, and isolated profile, satisfies AC-2, AC-3, and AC-4
  - [x] Linux AppImage, smoke tests, and browser capability notes, satisfies AC-1 through AC-6
- [x] Verify it: `/check verify electron desktop foundation`

## Release publishing

### 2. AppImage release publishing · done

Publish the Linux AppImage on the same GitHub release as the web release, using the exact semantic release version.

**Done when:** releases from `main`, `alpha`, and `beta` build and attach the matching AppImage before publication; pushes without a release skip packaging, and a packaging failure blocks publication.

- [x] Design it (spec): `/architect AppImage release publishing`
- **Spec**: [0002](../../specs/desktop/0002-appimage-release-publishing/index.md)
- **Code**: [desktop](../../../desktop/) and [release workflow](../../../.github/workflows/release.yaml)
- [x] Build it: `/develop AppImage release publishing`
  - [x] Add the version handoff, API URL configuration, AppImage build, and asset attachment to the semantic-release flow, satisfies **AC-1**, **AC-2**, **AC-3**, and **AC-5**.
  - [x] Verify stable and prerelease releases, no release builds, and packaging failure blocking publication, satisfies **AC-1**, **AC-2**, **AC-3**, and **AC-4**.
- [x] Verify it: `/check verify AppImage release publishing`

## Automatic updates

### 3. Electron AppImage auto updates · done

Enable automatic updates for user writable Linux AppImages while preserving the existing Electron profile and release channels.

**Done when:** a packaged AppImage checks, downloads, and installs updates from only its own channel, provides a manual check and deferred restart, and retains local data; the first updater enabled release is documented as a manual upgrade.

- [x] Design it (spec): `/architect electron AppImage auto updates`
- **Spec**: [0003](../../specs/desktop/0003-electron-appimage-auto-updates/index.md)
- **Code**: [desktop](../../../desktop/) and [release workflow](../../../.github/workflows/release.yaml)
- [x] Build it: `/develop electron AppImage auto updates`
  - [x] Add the main process updater and channel selection, satisfies **AC-1** and **AC-2**.
  - [x] Publish channel manifests through GitHub Pages after release assets are available, satisfies **AC-2** and **AC-6**.
  - [x] Add the native menu, dialogs, deferred installation, and failure handling, satisfies **AC-3**, **AC-4**, and **AC-5**.
  - [x] Verify the first manual upgrade and a later same channel update preserve local data, satisfies **AC-3** and **AC-7**.
- [x] Verify it: `/check verify electron AppImage auto updates`

### 4. Signed update manifests · planned · from spec 0003 follow-up · needs a decision

Revisit signed update manifests once electron-builder 27 is stable. Define signing key handling and the client transition before enabling signature checks for AppImage updates.

**Done when:** update manifests and assets are authenticated with a documented key transition, and existing release channels can verify and install them safely.

- [ ] Design it (spec): `/architect signed update manifests`