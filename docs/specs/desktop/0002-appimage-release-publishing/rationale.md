# Rationale: AppImage release publishing

## Context

The repository already creates web releases from pushes to `main`, `alpha`, and `beta`. The desktop workspace can package a Linux AppImage, but its package version is currently a placeholder and the release workflow does not prepare or publish it.

Without a shared policy, the desktop package could be built when no web release is due, carry a version that differs from the web release, or be absent from a release that users expect to include it.

## Options considered

### Option 1: Build before publishing

Resolve the semantic release version, build the AppImage, then publish the GitHub release with the artifact attached.

**Pros**:
- The release is published only when its required desktop asset is ready.
- The release and AppImage share one exact version and destination.

**Cons**:
- Linux packaging becomes a prerequisite for publishing a web release.

### Option 2: Build after publishing

Publish the web release first, then build the AppImage and attach it to the release with the matching version.

**Pros**:
- The existing web release can publish without waiting for desktop packaging.
- Packaging failures do not block the web release.

**Cons**:
- A packaging failure can leave a published release without its desktop download.
- The release may appear complete before its AppImage is available.

### Option 3: Maintain a separate desktop version

Keep the desktop package version independent and define a mapping from it to each web release.

**Pros**:
- Desktop packaging could use an independent version cadence.

**Cons**:
- Release tags and desktop package metadata could diverge, requiring extra coordination.

## Rationale

The existing release workflow is the source of truth for release branches and versions, while desktop packaging is currently a separate capability with a placeholder version. Building before publication makes packaging success a release condition and prevents a partial release from being presented as complete. Keeping the exact semantic version also preserves the branch's prerelease label without adding a separate version mapping.