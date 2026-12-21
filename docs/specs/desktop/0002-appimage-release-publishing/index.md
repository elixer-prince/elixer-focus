# 0002 · AppImage release publishing

**Date**: 2026-12-20
**Status**: Accepted

## Summary

This decision defines when the Linux AppImage is built and where it is published. The build runs only when the release tool determines that a release is due on `main`, `alpha`, or `beta`. The AppImage uses the exact release version and is attached to that same GitHub release.

## Requirements

**User stories**:
- As a Linux user, I want the desktop AppImage on the matching GitHub release so that I can download the desktop app at the same version as the web release.

**Acceptance criteria**:
- **AC-1**: An AppImage build runs only when `semantic-release` resolves a release on `main`, `alpha`, or `beta`.
- **AC-2**: The AppImage version exactly matches the version resolved by `semantic-release`, including `alpha` and `beta` prerelease labels.
- **AC-3**: The AppImage is successfully built before the GitHub release is published, and is attached to that same release.
- **AC-4**: If no release is due, no AppImage is built or published. If AppImage packaging fails, the GitHub release is not published.
- **AC-5**: The release build receives `VITE_BASE_API_URL` as a valid deployed HTTPS origin without a path, query, or fragment, preserving the existing desktop renderer build requirement.

## Decision

**Chosen option**: Build before publishing

Build the Linux AppImage only for a release resolved by `semantic-release` on `main`, `alpha`, or `beta`. Use the exact resolved version, complete packaging before publishing, and attach the AppImage to that release.

## Release integration outline

- `.github/workflows/release.yaml` remains the release entry point for pushes to `main`, `alpha`, and `beta`. Its `semantic-release` run prepares the AppImage only after a release version has been resolved.
- Add `@semantic-release/exec` as a development dependency in the `web` workspace and configure it in `web/package.json`. Its `prepareCmd` receives `nextRelease.version`, changes to the repository root, updates the desktop workspace version with `npm version <version> --workspace=@elixer-focus/desktop --no-git-tag-version`, then runs `npm run desktop:package:linux`. The preparation script confirms that the expected AppImage exists under `desktop/release/`; it updates package metadata only in the workflow checkout and does not create a commit or tag. Its `successCmd` generates the matching channel manifest after release publication. The release workflow uploads that manifest and deploys it to GitHub Pages in a separate job, as defined in [spec 0003](../0003-electron-appimage-auto-updates/index.md).
- The release job provides `VITE_BASE_API_URL` from the GitHub Actions repository variable of the same name. The variable contains the deployed API HTTPS origin without an `/api` path, query, or fragment. The existing desktop build guard rejects a missing or invalid value.
- Configure the existing `@semantic-release/github` plugin in `web/package.json` to publish `../desktop/release/*.AppImage`. The pattern is relative to the `web` working directory. The plugin attaches the generated file to the release it publishes after all `prepare` hooks succeed.
- `desktop/package.json` remains the source of the package version used by `electron-builder`; `desktop/electron-builder.yml` continues writing the AppImage under `desktop/release/`.
- Existing Electron build and security constraints remain as defined in the [desktop foundation spec](../0001-electron-desktop-foundation/index.md); this decision covers release preparation and AppImage publishing, while channel feed deployment follows [spec 0003](../0003-electron-appimage-auto-updates/index.md).

Since `semantic-release` runs its `prepare` hooks only after it has resolved a release, a push without a release does not package an AppImage. A failed prepare hook stops the release before the GitHub publish hook can create or publish it.

## Build plan

1. [x] Add the `semantic-release` prepare integration that passes the resolved version to the desktop workspace, supplies the API origin, builds the AppImage, checks that the artifact exists, and makes it available to the matching GitHub release. This delivers the successful release path and satisfies **AC-1**, **AC-2**, **AC-3**, and **AC-5**.
2. [x] Verify stable and prerelease versions, the matching release tag and asset, a push with no release, and a packaging failure that blocks publication. This confirms the version and release controls and satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, and **AC-5**.

## Rationale

See [rationale.md](rationale.md) for the decision context and rationale.

## Consequences

**Positive**:
- Linux users can find the AppImage on the GitHub release for the matching web version.
- A failed package build cannot leave a release published without its AppImage.

**Negative / tradeoffs**:
- A Linux packaging failure blocks publication of the web release as well.
- Release automation must pass the resolved version into desktop packaging and make the generated file available to the release publisher.

**Neutral**:
- Windows and macOS packages remain out of scope. Automatic AppImage updates are defined in [spec 0003](../0003-electron-appimage-auto-updates/index.md).

## Follow-up

The user reported the manual release scenarios in [verify.md](verify.md) complete on 2026-12-20.