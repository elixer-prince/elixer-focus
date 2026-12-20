# Verify: Electron desktop foundation · spec 0001 · updated 2026-12-20
_Steps derived from spec 0001 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [x] Launch the Linux AppImage and confirm the existing home experience, route groups, and packaged renderer assets load. → AC-1
- [x] Navigate to a nested route and reload it; confirm the same route renders without missing assets. → AC-2
- [x] Build with `VITE_BASE_API_URL` set and confirm renderer requests use that origin under `/api`. → AC-3
- [x] Sign in and confirm account requests use the stored bearer token without cookie credentials. → AC-3
- [x] Confirm an `app://elixer-focus` CORS preflight is allowed and an unlisted origin is rejected. → AC-3
- [x] Save local storage and IndexedDB data, restart the app, and confirm the data persists in the Electron profile and is not shared with the browser profile. → AC-4
- [x] Confirm renderer Node access is unavailable, security preferences are enabled, unexpected navigation is blocked, and external web links open in the system browser. → AC-5
- [x] Review the desktop capability notes for background timer and notification limits. → AC-6

## Commands
- [x] `npm run desktop:test` → shell and protocol tests pass → AC-2, AC-5
- [x] `VITE_BASE_API_URL=https://elixer-focus-api.onrender.com npm run desktop:build` → desktop main process and configured renderer build → AC-1, AC-3
- [x] `backend/vendor/bin/phpunit -c backend/phpunit.xml backend/tests/Feature/ApiFoundationTest.php` → configured CORS origin is accepted and unlisted origins are rejected → AC-3
- [x] After packaging, `npm run desktop:test:e2e` → startup, route reload, profile persistence, and renderer isolation checks pass → AC-1, AC-2, AC-4, AC-5

## Acceptance-criteria coverage
- AC-1 covered by launching the Linux AppImage and confirming the packaged renderer loads.
- AC-2 covered by navigating to a nested route and reloading it.
- AC-3 covered by checking the configured API origin, bearer token, and CORS preflight behavior.
- AC-4 covered by checking local storage and IndexedDB persistence in the Electron profile.
- AC-5 covered by checking renderer isolation, security preferences, and navigation policy.
- AC-6 covered by reviewing the desktop capability notes.