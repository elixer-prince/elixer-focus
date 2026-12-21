# AGENTS.md

This workspace packages the existing React app as a Linux desktop app. Keep the web renderer as the only UI and preserve existing local storage and account sync adapters.

## Structure

- `src/main.ts` binds Electron APIs and starts the desktop shell.
- `src/electron-shell.ts` owns protocol registration, renderer loading, navigation policy, and external links.
- `src/electron-shell.test.ts` covers protocol security and window startup.
- `e2e/` contains Playwright checks against the packaged app.
- `test/fixtures/renderer/` contains static files for protocol handler tests.

## Commands

Run these from the repository root:

```bash
npm run desktop:dev
npm run desktop:build
npm run desktop:test
npm run desktop:package:linux
npm run desktop:test:e2e
```

Production build and packaging commands require `VITE_BASE_API_URL` to be set to the deployed HTTPS API origin, without an `/api` path. E2E tests should run after packaging; they use the AppImage when present and otherwise use the unpacked Linux app.

During a release, `semantic-release` runs `scripts/prepare-appimage-release.mjs` with its resolved version. The script updates the desktop version and builds a matching AppImage before the GitHub plugin attaches the artifact from `desktop/release/`.
The Linux packaging script passes `--publish never`; `semantic-release` is the only publisher of the release asset.
`desktop/electron-builder.yml` sets `linux.publish: null` to prevent electron-builder from resolving a publisher while building the AppImage.

## Architecture and security

- Bundle `web/dist`; do not create a second renderer UI.
- Production uses the stable `app://elixer-focus` origin. Register the scheme privileges before Electron is ready and keep its host, port, and credentials exact.
- Serve packaged renderer files only from the packaged renderer directory. Resolve React history routes to `index.html`, but return not found for missing assets.
- Keep `nodeIntegration` disabled, `contextIsolation` and `sandbox` enabled, and `webSecurity` enabled. Do not add a preload bridge until a real desktop capability requires one.
- Allow only the packaged app origin or the configured Vite development origin for in app navigation. Open only external `http` and `https` links in the system browser.
- Electron `localStorage` and IndexedDB belong to its own persistent profile. Do not import browser data or change the existing web persistence adapters.
- Existing account data continues through the Laravel bearer API. The exact `app://elixer-focus` origin must be in deployed `CORS_ALLOWED_ORIGINS`; preserve the approved web origins and do not use a wildcard.
- Background timer throttling and Web Notification API limits still apply. See `README.md` for the user facing limitations.
- The first package is Linux AppImage only.

## Agent skills

- [electron-development](../.agents/skills/electron-development/): `Mindrally/skills`, Electron app development conventions.
- `MCP servers: @yawlabs/electron-mcp (recommended; selected but not connected)`
- `MCP servers: ryota-murakami/electron-mcp-server (recommended; selected but not connected)`
- `Declined: electron-dev and electron-builder skills (Snyk flagged Critical and High risk); electron-release skill (Snyk flagged Critical risk)`

## Related guidance

- [Desktop foundation spec](../docs/specs/desktop/0001-electron-desktop-foundation/index.md)
- [AppImage release publishing spec](../docs/specs/desktop/0002-appimage-release-publishing/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
