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

Before distribution, add the exact origin `app://elixer-focus` to the Render `CORS_ALLOWED_ORIGINS` value. Preserve the existing approved origins and do not use a wildcard. The current Render value is managed outside this repository, and the live preflight has not yet returned `Access-Control-Allow-Origin` for the desktop origin.

## Browser capability limits

Electron uses the existing browser timer and notification behavior. Browser background throttling still means exact timer alerts while the app is inactive are not guaranteed. Notifications depend on the Web Notification API and its permission; this first release does not add native timer or notification replacements.

Local only data in the website browser does not appear in the desktop profile. No automatic import or export is included.

## Smoke tests

Run `npm run desktop:test` for main process and protocol tests. Build the AppImage first, then run `npm run desktop:test:e2e` to check startup, nested route reload, renderer isolation, and local storage and IndexedDB persistence across restart.
