# 0003. Electron AppImage auto updates

**Date**: 2026-12-20
**Status**: In Progress

## Summary

The Linux desktop app will check for updates, download them in the background, and ask before restarting. It will only receive updates from its installed release channel, with small channel manifests on GitHub Pages and AppImage downloads on GitHub Releases. The current AppImage will need one manual upgrade before it can update itself.

## Context

The desktop workspace packages the existing React app as a Linux AppImage. The release process creates versioned AppImages for the stable, alpha, and beta branches, but the Electron main process currently has no update checker or desktop menu. Users therefore need to download each new release themselves.

An AppImage can replace its own file only when the running copy is in a location writable by the current user. The existing release uses `electron-builder` 26.18.0, and currently published AppImages do not contain updater code. The app uses a separate Electron profile for local data, which must remain intact when its executable is replaced.

## Requirements

**User stories**:
- As a Linux desktop user, I want new releases to download automatically so that I can keep using the app without manually replacing every update.

**Acceptance criteria**:
- **AC-1**: A packaged AppImage checks for updates at startup and once every 24 hours while running. Development builds and non AppImage launches do not contact the update feed. Automatic check and download errors do not crash or block the app, and are retried on a later check without a warning dialog.
- **AC-2**: Update checks use a channel specific HTTPS manifest. Stable builds read `latest-linux.yml`, beta builds read `beta-linux.yml`, and alpha builds read `alpha-linux.yml`; a build never receives an update from another channel. Each manifest points to the exact AppImage asset on its matching GitHub Release and carries the SHA512 hash generated for that asset.
- **AC-3**: An available update downloads in the background. After download, a native dialog shows the available version and offers `Restart now` or `Later`. `Restart now` installs the downloaded update after the user's confirmation. `Later` keeps the current session running and installs the update when the user next quits normally. The updated app retains its existing Electron profile and local data.
- **AC-4**: A packaged app has a `Help` menu action named `Check for Updates`. A manual check with no update shows an up to date dialog; a manual check failure shows a clear error dialog. An available update follows the same download and restart flow as an automatic check.
- **AC-5**: Updates are attempted only for a user writable AppImage. If the image or its containing folder cannot be replaced, the app does not request administrator access, keeps the current app usable, and offers the public GitHub Releases page for a manual update.
- **AC-6**: After a semantic release has published its AppImage asset, the release workflow publishes or replaces only that release channel's manifest on GitHub Pages. A push that creates no release does not change the feed. A failed feed deployment is visible as a failed workflow and does not make the running app unusable.
- **AC-7**: The first updater enabled release on each channel is documented as a manual upgrade for users on earlier builds. Earlier AppImages, including `v1.9.0-alpha.17`, cannot update themselves because they have no updater code.

## Options considered

### Option 1: Electron updater with channel manifests on GitHub Pages

Use `electron-updater` in the Electron main process and a generic HTTPS feed on the repository's GitHub Pages site. Publish one current manifest per channel after the corresponding AppImage is attached to its GitHub Release.

**Pros**:
- Uses an established updater that supports Linux AppImages and automatic downloads.
- The separate channel manifests enforce the requested stable, beta, and alpha boundaries.
- AppImage binaries remain on the existing GitHub Releases, and the static manifest site has no separate service cost.
- No renderer bridge, backend endpoint, or user account is required.

**Cons**:
- GitHub Pages needs to be enabled and the release workflow needs a Pages deployment step.
- The feed can lag behind a release if its deployment fails, which requires a visible workflow failure and a later feed deployment.
- `electron-builder` 26.18.0 does not provide built in signed update manifests, so this first version relies on HTTPS and SHA512 verification.

### Option 2: Electron updater with GitHub Releases as its provider

Use the GitHub Releases provider directly for update checks and downloads, without a separate static feed.

**Pros**:
- The update source and AppImage are both on the current release service.
- The release workflow needs less hosting configuration.

**Cons**:
- The provider's prerelease behavior allows users to move forward from alpha or beta, which does not meet the selected strict channel policy.
- It still needs updater metadata attached to each release and does not solve the signing limitation in the current builder version.

### Option 3: Custom GitHub release selector

Write and maintain custom release selection that filters GitHub releases by exact channel before handing an update to the app.

**Pros**:
- Keeps release discovery on GitHub and can enforce exact channel matching without GitHub Pages.
- Allows the project to define the release selection behavior directly.

**Cons**:
- Adds custom release parsing and update selection code around a security sensitive binary replacement flow.
- Requires more ongoing testing and maintenance than publishing static manifests for the existing updater.

## Decision

**Chosen option**: Option 1: Electron updater with channel manifests on GitHub Pages

Use `electron-updater` from the Electron main process, with a generic HTTPS feed on the repository's GitHub Pages project site. Keep AppImage assets on GitHub Releases, and publish the exact channel manifest only after its release asset is available.

**Implementation skills**: `electron-development` (`Mindrally/skills`, `.agents/skills/electron-development/`) · `desktop-updates-electron-updater` (`agents-inc/skills`, `.agents/skills/desktop-updates-electron-updater/`)

## Rationale

The existing release workflow already creates versioned AppImages on GitHub Releases, and the desktop app has no separate backend or renderer bridge for update work. A static GitHub Pages feed adds a small release artifact while leaving the binary distribution and the secure Electron boundary unchanged. Exact per channel manifests meet the requirement that an alpha installation stays on alpha, and the same mapping applies to beta and stable.

Using the direct GitHub provider is less setup, but its prerelease selection can offer a newer beta or stable build to an alpha user. A custom selector would avoid the Pages deployment, but it would add release parsing and update selection code that this app does not otherwise need. The project chose to defer signed manifests because the current stable builder is 26.18.0 and built in manifest signing is in the unreleased v27 line. HTTPS and SHA512 protect transport and file integrity for now, but do not protect against a compromised feed or release publishing account.

## Feature design

**Data model sketch**:
- No application database, user preference, or account record is added.
- `electron-updater` owns its downloaded update cache and temporary install state.
- The user's app data remains in the existing Electron profile under the stable `app://elixer-focus` origin.

**State transitions**:
- `idle` to `checking` on packaged AppImage startup, the daily timer, or the manual menu action.
- `checking` to `idle` when no update is available, or to `downloading` when the selected channel has a newer release.
- `downloading` to `downloaded` when the manifest's SHA512 matches the asset, then to `restart prompt`.
- `restart prompt` to `installing` when the user chooses `Restart now`; choosing `Later` returns to the running app with an update pending for normal quit.
- Any check or download error returns to `idle`. Automatic errors stay quiet; manual check errors show a dialog.

**API surface**:
| Surface | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| Update check | `autoUpdater.checkForUpdates()` | Startup, daily timer, or menu action | Update lifecycle events and manifest version | None | Network, missing manifest, malformed manifest, invalid hash |
| Manual check | `Help > Check for Updates` | User menu selection | Native up to date or error dialog, or the normal download flow | Local desktop user | Feed unavailable, invalid manifest |
| Channel feed | HTTPS `GET` from `https://elixer-prince.github.io/elixer-focus/updates/` | Channel derived from packaged version | Channel manifest with version, AppImage URL, and SHA512 | Public | HTTP error, invalid manifest, failed hash verification |
| AppImage asset | HTTPS download from the matching GitHub Release | Manifest asset URL | AppImage bytes verified against manifest SHA512 | Public | Network, hash mismatch, file cannot be replaced |

**Value sourcing**:
| Action | Value produced or displayed | Source |
|---|---|---|
| Check whether updates may run | Packaged status and AppImage path | `app.isPackaged` and `process.env.APPIMAGE` |
| Select update channel | `latest`, `beta`, or `alpha` | `app.getVersion()` and its semantic version prerelease identifier; no prerelease identifier maps to stable `latest` |
| Request a manifest | Channel specific filename | Selected channel: `latest-linux.yml`, `beta-linux.yml`, or `alpha-linux.yml` |
| Display current version | Installed version | `app.getVersion()` |
| Display available version | New version | `UpdateInfo.version` from `electron-updater` |
| Display a manual check error | Safe user facing explanation | Fixed updater dialog copy; the failure is received from the handled `autoUpdater` error event |
| Download an AppImage | Release URL and SHA512 | Generated electron-builder metadata, semantic release version, and the matching AppImage in `desktop/release/`; the URL uses `https://github.com/elixer-prince/elixer-focus/releases/download/v<version>/<AppImageName>` |
| Offer a manual download | Public releases page | `https://github.com/elixer-prince/elixer-focus/releases` |
| Request a channel manifest | GitHub Pages feed base URL | `https://elixer-prince.github.io/elixer-focus/updates/` |

**Key invariants**:
- Update checks run only in a packaged AppImage, never in development.
- The 24 hour check interval is a named constant, and the updater `error` event is always handled in the main process.
- The channel for an installation is derived from its packaged semantic version and never changes during an update check.
- Stable, beta, and alpha manifests are separate files. The feed does not use a broader prerelease fallback.
- The update feed and AppImage URLs use HTTPS. The updater validates the downloaded AppImage against the manifest SHA512 before installation.
- The AppImage is never replaced through an administrator prompt. An unwritable image location results in a manual update message.
- Update handling stays in the Electron main process. It does not expose updater APIs to the renderer or add a preload bridge.
- The stable app origin, Electron profile, local data, account sync, and current renderer security settings remain unchanged.

**Security model**:
- The public GitHub Pages feed contains only release metadata. The public GitHub Release contains the AppImage asset.
- The Electron main process checks and installs updates. Renderer code receives no Node access, updater methods, or update credentials.
- HTTPS protects network transport, and the manifest SHA512 is checked against the downloaded AppImage. This version does not cryptographically sign the manifest; compromise of the repository's Pages or release publishing permissions could change both the manifest and asset.
- Existing `GITHUB_TOKEN` permissions are used by the release workflow. No GitHub token or signing key is embedded in the application.

**Configuration required**:
- Enable the repository's GitHub Pages site for GitHub Actions deployment. The feed is served under the repository project site at `/updates/`.
- Grant the release workflow `pages: write` and `id-token: write` permissions for deployment, in addition to the existing release permissions.
- Configure the generic updater feed URL as `https://elixer-prince.github.io/elixer-focus/updates/`. The AppImage links in published manifests must be absolute URLs to their matching GitHub Release assets.
- Keep `GITHUB_TOKEN` and `VITE_BASE_API_URL` as currently configured. No new application secret is required.

**Critical test scenarios**:
- In development and packaged non AppImage runs, confirm no update request is made; in a packaged AppImage, confirm startup and daily checks run and an updater error does not crash the app. Verifies **AC-1**.
- Verify stable, beta, and alpha versions request only their matching manifest, and each manifest points to the matching release asset with the correct SHA512. Verify a different channel's newer release is not offered. Verifies **AC-2**.
- Simulate an available update, verify background download and the native restart prompt, then test both `Restart now` and `Later` followed by a normal quit. Verify local storage and IndexedDB survive an update. Verifies **AC-3**.
- Use the menu action with no update and with a failed request, then with an available update. Verify the expected native feedback and update flow. Verifies **AC-4**.
- Simulate an AppImage or containing folder that cannot be replaced. Verify no elevation prompt appears, the app remains usable, and the manual releases page can be opened. Verifies **AC-5**.
- Verify a release updates only its channel manifest after the corresponding AppImage asset is published; a no release push leaves all manifests unchanged. Simulate a Pages deployment failure and verify the workflow fails without preventing the current app from running. Verifies **AC-6**.
- Install the first updater enabled AppImage manually, then verify a later same channel release updates it. Verifies **AC-7**.

## Build plan

1. Build the first usable alpha update path end to end. Add `electron-updater` as a desktop runtime dependency, connect the packaged main process to the alpha feed, and publish its generated manifest after the matching AppImage release asset exists. Verify a later alpha build downloads and reaches the user confirmed restart flow without changing the renderer or its storage. This establishes **AC-1**, **AC-2**, **AC-3**, and **AC-6**.
2. Extend the static feed and updater configuration to stable and beta, keeping each channel isolated. Ensure a push without a semantic release does not change any feed and that only the matching channel manifest is updated. This satisfies **AC-2** and **AC-6**.
3. Complete the daily check, `Help` menu action, manual result dialogs, normal quit installation, quiet automatic errors, and unwritable image recovery. Test the main process lifecycle and profile persistence. This satisfies **AC-1**, **AC-3**, **AC-4**, and **AC-5**.
4. Manually install the first updater enabled AppImage for each channel and verify a later same channel release updates it without clearing local data. Document the one time upgrade, writable location requirement, and current manifest signing limitation. This satisfies **AC-3** and **AC-7**.

## Consequences

**Positive**:
- Users who install an updater enabled AppImage no longer need to replace every future release manually.
- The selected channel remains stable, beta, or alpha through update checks.
- The app keeps its current renderer and local profile, and update work does not weaken the renderer security boundary.

**Negative / tradeoffs**:
- GitHub Pages adds a release deployment step and a second URL whose failure can delay automatic updates.
- The current builder version supports HTTPS and SHA512 integrity checks but not signed manifests. A compromised publishing account could replace both the feed and AppImage.
- Users on an older AppImage must manually install one updater enabled release, and protected or unwritable install locations continue to require manual updating.

**Neutral**:
- Automatic updates apply only to Linux AppImages. Other desktop package types are not introduced.
- No application data migration or backend change is required.
- Fedora still needs the AppImage runtime dependency required by the existing package; auto updating does not install system libraries.

## Migration plan

**Strategy**: Strangler. Existing AppImages remain manually updated until users install a release that contains the updater.

**Phases**:
1. Enable GitHub Pages and publish the first updater enabled AppImage for each release channel. Users on older builds manually download and replace their AppImage; keeping the existing app ID and `app://elixer-focus` origin preserves their Electron profile.
2. For each later release, publish its AppImage to GitHub Releases first, then deploy only its matching channel manifest to GitHub Pages. Newer updater enabled installs then follow that feed automatically.

**Rollback**: If feed deployment fails, keep the previous channel manifest and report the failed workflow. If a published app is faulty, publish a newer fixed release and point the feed to it. Users who already installed a faulty version may need to download a known good AppImage manually because automatic downgrade is not enabled.

**Risks**: Older AppImages cannot self update. A delayed or failed Pages deployment leaves automatic updates on the previous release. Until signed manifests are supported by the stable builder, compromise of repository publishing permissions can change both feed metadata and release assets.

## Follow-up

- [ ] Enable GitHub Pages for the repository and permit GitHub Actions deployment before publishing the first updater enabled AppImage.
- [ ] Revisit Ed25519 signed update manifests when electron-builder 27 is stable, then plan the key and client transition before enabling them.
- [ ] During `/sync`, add the installed `desktop-updates-electron-updater` skill to `desktop/AGENTS.md` and record the skipped YawLabs Electron MCP so later work does not offer it again.