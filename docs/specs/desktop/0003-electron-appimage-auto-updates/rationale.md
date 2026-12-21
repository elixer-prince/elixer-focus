# Rationale: Electron AppImage auto updates

## Context

The desktop workspace packages the existing React app as a Linux AppImage. The release process creates versioned AppImages for the stable, alpha, and beta branches, but the Electron main process currently has no update checker or desktop menu. Users therefore need to download each new release themselves.

An AppImage can replace its own file only when the running copy is in a location writable by the current user. The existing release uses `electron-builder` 26.18.0, and currently published AppImages do not contain updater code. The app uses a separate Electron profile for local data, which must remain intact when its executable is replaced.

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

## Rationale

The existing release workflow already creates versioned AppImages on GitHub Releases, and the desktop app has no separate backend or renderer bridge for update work. A static GitHub Pages feed adds a small release artifact while leaving the binary distribution and the secure Electron boundary unchanged. Exact per channel manifests meet the requirement that an alpha installation stays on alpha, and the same mapping applies to beta and stable.

Using the direct GitHub provider is less setup, but its prerelease selection can offer a newer beta or stable build to an alpha user. A custom selector would avoid the Pages deployment, but it would add release parsing and update selection code that this app does not otherwise need. The project chose to defer signed manifests because the current stable builder is 26.18.0 and built in manifest signing is in the unreleased v27 line. HTTPS and SHA512 protect transport and file integrity for now, but do not protect against a compromised feed or release publishing account.