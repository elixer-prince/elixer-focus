# Linux desktop app

The desktop app bundles the existing Vite renderer in Electron. It uses the stable origin `app://elixer-focus` and a separate Electron profile. Browser local data is not imported; signed in account data continues to sync through the Laravel API.

## Development

Run `npm run desktop:dev` from the repository root to start the web development server and Electron shell.

## Build the AppImage

The renderer build requires the deployed Laravel API origin. For the current API, run:

```bash
VITE_BASE_API_URL=https://elixer-focus-api.onrender.com npm run desktop:package:linux
```

The AppImage and unpacked app are written under `desktop/release/`. The packaged renderer uses the API origin at build time.

## Automatic updates

Updater enabled AppImages check for updates at launch and once every 24 hours. Updates stay on the installed stable, beta, or alpha channel, download in the background, and ask before restarting. Choosing `Later` installs the downloaded update on the next normal quit.

Install the first updater enabled AppImage for your channel manually. Older builds, including `v1.9.0-alpha.17`, do not contain updater code and cannot update themselves. Keep the AppImage and its containing folder writable by your user; otherwise, use `Help` > `Check for Updates` to open the public releases page and update manually. Replacing the AppImage preserves its existing Electron profile and local data.

AppImage assets remain on GitHub Releases. Channel manifests are published to the project GitHub Pages site after each release. GitHub Pages must be enabled for Actions deployment before the first updater enabled release.

Manifests are served over HTTPS, and their SHA512 hashes verify downloaded files. The manifests are not cryptographically signed, so a compromised repository publishing account could replace both the update feed and the AppImage.

The Render `CORS_ALLOWED_ORIGINS` value includes the exact origin `app://elixer-focus` alongside the existing approved origins, without a wildcard. A live preflight confirmed that this origin is allowed and an unlisted origin is rejected. The Render value is managed outside this repository.

## Browser capability limits

Electron uses the existing browser timer and notification behavior. Browser background throttling still means exact timer alerts while the app is inactive are not guaranteed. Notifications depend on the Web Notification API and its permission; this first release does not add native timer or notification replacements.

Local only data in the website browser does not appear in the desktop profile. No automatic import or export is included.

## Smoke tests

Run `npm run desktop:test` for main process and protocol tests. Build the AppImage first, then run `npm run desktop:test:e2e` to check startup, nested route reload, renderer isolation, and local storage and IndexedDB persistence across restart.
