# Verify: Electron AppImage auto updates · spec 0003 · updated 2026-12-20

_Steps derived from spec 0003 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Manual verification report

- The user reported on 2026-12-21 that they manually verified AppImage auto updates and that they work perfectly. This session did not independently launch the AppImage.

## UI / manual

- [ ] Launch a development build, a packaged non AppImage build, and a packaged AppImage. Only the AppImage should request updates; verify startup and daily checks, and confirm a failed automatic request leaves the app usable and a later check can succeed. → AC-1
- [ ] For stable, beta, and alpha releases, confirm each installation requests only `latest-linux.yml`, `beta-linux.yml`, or `alpha-linux.yml` respectively. Check the manifest URL and SHA512 against that release's AppImage, and confirm a newer version from another channel is not offered. → AC-2
- [ ] Let an update download in the background. Choose `Restart now` and confirm only after the prompt; then test `Later`, continue working, and quit normally. Verify localStorage and IndexedDB survive the update. → AC-3
- [ ] Use `Help` > `Check for Updates` with no update, a failed request, and an available update. Confirm the up to date dialog, safe error dialog, and normal download and restart flow. → AC-4
- [ ] Make the AppImage file or containing folder unwritable. Confirm there is no feed request or elevation prompt, the app remains usable, and choosing the release action opens the public GitHub Releases page. → AC-5
- [ ] Publish a semantic release and confirm its AppImage is available before only its matching channel manifest changes on Pages. Confirm a push without a release leaves the feed unchanged, and a failed deployment is visible while the previous manifest remains available. → AC-6
- [ ] Manually install the first updater enabled build for stable, beta, and alpha, then update each from a later same channel release and confirm local data remains intact. → AC-7

### Value sourcing

- [ ] Check that `app.isPackaged` and `process.env.APPIMAGE` allow update checks only for a packaged AppImage. → AC-1
- [ ] Check that `app.getVersion()` selects `latest` for stable and the exact `beta` or `alpha` channel for prereleases, while unsupported prereleases do not contact the feed. → AC-2
- [ ] Check that the selected channel produces the matching manifest filename. → AC-2
- [ ] Check that the no update dialog displays the installed version from `app.getVersion()`. → AC-4
- [ ] Check that the downloaded update dialog displays `UpdateInfo.version`. → AC-3
- [ ] Cause a manual request failure and confirm the fixed user facing explanation does not expose internal error details. → AC-4
- [ ] Compare generated metadata to the versioned AppImage and confirm its absolute GitHub Release URL and SHA512. → AC-2
- [ ] Confirm the manual recovery action opens `https://github.com/elixer-prince/elixer-focus/releases`. → AC-5
- [ ] Confirm update requests use the configured HTTPS base `https://elixer-prince.github.io/elixer-focus/updates/`. → AC-2

## Commands

- [ ] `npm run build:main --workspace=@elixer-focus/desktop` → the desktop main process typechecks and compiles. → AC-1
- [ ] `npm run desktop:test` → the desktop unit tests pass. → AC-1 through AC-6

## Acceptance-criteria coverage

- AC-1 covered by the launch, check interval, error recovery, and packaging gate steps.
- AC-2 covered by the channel, manifest, asset URL, hash, and feed URL steps.
- AC-3 covered by the download, version prompt, restart, later, and profile preservation steps.
- AC-4 covered by the manual check result and error dialog steps.
- AC-5 covered by the unwritable AppImage and manual recovery steps.
- AC-6 covered by the semantic release, channel manifest, no release, and deployment failure steps.
- AC-7 covered by the manual first install and later same channel update steps.